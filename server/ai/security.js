// One place for authorisation, audit and privacy. Routes ask this module a question
// ("may this identity do X?") instead of testing roles inline, so the policy can be
// read and tested without following every handler.
import { mutate, read } from "./store.js";

const ROLES = ["student", "teacher", "admin"];

const CAPABILITIES = {
  "ai.chat": ROLES,
  "ai.profile.read": ROLES,
  "ai.profile.write": ROLES,
  "ai.documents.read": ROLES,
  "ai.documents.write": ROLES,
  "ai.documents.college": ["teacher", "admin"],
  "ai.quiz": ROLES,
  "ai.verify": ROLES,
  "ai.diagram": ROLES,
  "ai.voice": ROLES,
  "ai.teacher.tools": ["teacher", "admin"],
  "ai.teacher.grade": ["teacher", "admin"],
  "ai.reports.class": ["teacher", "admin"],
  "ai.audit.read": ["admin"],
  "ai.privacy.export": ROLES,
  "ai.privacy.delete": ROLES,
  "ai.access.read": ROLES,
  "ai.access.write": ROLES,
  "ai.admin.providers": ["admin"],
  "ai.admin.allocations": ["admin"],
};

export function capabilitiesFor(role) {
  const normalized = String(role || "").toLowerCase();
  return Object.entries(CAPABILITIES)
    .filter(([, roles]) => roles.includes(normalized))
    .map(([capability]) => capability);
}

export function can(identity, capability) {
  const role = String(identity?.role || "").toLowerCase();
  const allowed = CAPABILITIES[capability];
  return Boolean(allowed) && allowed.includes(role);
}

export function requireCapability(identity, capability) {
  if (can(identity, capability)) return;
  const error = new Error(capability.startsWith("ai.admin")
    ? "Only an administrator can change this."
    : capability.startsWith("ai.teacher") || capability === "ai.reports.class"
      ? "Only teachers can use this tool."
      : capability === "ai.audit.read"
        ? "Only administrators can read the audit log."
        : "You do not have permission to do that.");
  error.statusCode = 403;
  throw error;
}

// Audit details are redacted before they are stored: an email or phone number in a
// message must not end up in a log that administrators can read.
export function redact(text) {
  return String(text ?? "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\b\d{10,}\b/g, "[number]")
    .replace(/\b(?:\+?\d{1,3}[\s-])?\d{5}[\s-]\d{5}\b/g, "[phone]")
    .slice(0, 400);
}

export async function recordAudit(identity, action, detail = "", meta = {}) {
  const entry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    collegeId: identity?.collegeId || "unknown",
    userId: identity?.userId || "unknown",
    role: String(identity?.role || "").toLowerCase(),
    action,
    detail: redact(detail),
    meta: Object.fromEntries(Object.entries(meta).map(([key, value]) => [key, redact(value)])),
  };
  await mutate((data) => {
    if (!Array.isArray(data.audit)) data.audit = [];
    data.audit.unshift(entry);
    if (data.audit.length > 5000) data.audit.length = 5000;
  });
  return entry;
}

export async function listAudit(identity, { limit = 100 } = {}) {
  requireCapability(identity, "ai.audit.read");
  return read((data) => (data.audit || [])
    .filter((entry) => entry.collegeId === identity.collegeId)
    .slice(0, Math.max(1, Math.min(Number(limit) || 100, 500))));
}

function ownEntries(data, identity, collection) {
  return (data[collection] || []).filter((entry) => entry.collegeId === identity.collegeId && entry.userId === identity.userId);
}

export async function exportUserData(identity) {
  requireCapability(identity, "ai.privacy.export");
  const data = await read((snapshot) => ({
    profile: snapshot.profiles?.[`${identity.collegeId}:${identity.userId}`] || null,
    conversations: ownEntries(snapshot, identity, "conversations"),
    documents: ownEntries(snapshot, identity, "documents").map((document) => ({
      id: document.id,
      title: document.title,
      kind: document.kind,
      createdAt: document.createdAt,
      pages: document.pages,
      chunks: document.chunks?.length || 0,
    })),
    progress: ownEntries(snapshot, identity, "progress"),
    quizzes: ownEntries(snapshot, identity, "quizzes"),
    audit: (snapshot.audit || []).filter((entry) => entry.collegeId === identity.collegeId && entry.userId === identity.userId),
  }));
  await recordAudit(identity, "privacy_export", "User exported their own AI data");
  return { exportedAt: new Date().toISOString(), ...data };
}

export async function deleteUserData(identity, confirmation) {
  requireCapability(identity, "ai.privacy.delete");
  if (String(confirmation || "").trim().toUpperCase() !== "DELETE") {
    const error = new Error('Type DELETE to confirm removing your AI data.');
    error.statusCode = 400;
    throw error;
  }
  const removed = await mutate((data) => {
    const key = `${identity.collegeId}:${identity.userId}`;
    const counts = {
      conversations: 0,
      documents: 0,
      progress: 0,
      quizzes: 0,
      profile: 0,
    };
    const keep = (collection) => (data[collection] || []).filter((entry) => {
      const mine = entry.collegeId === identity.collegeId && entry.userId === identity.userId;
      if (mine) counts[collection] += 1;
      return !mine;
    });
    data.conversations = keep("conversations");
    data.documents = keep("documents");
    data.progress = keep("progress");
    data.quizzes = keep("quizzes");
    if (data.profiles?.[key]) {
      delete data.profiles[key];
      counts.profile = 1;
    }
    return counts;
  });
  await recordAudit(identity, "privacy_delete", `Removed own AI data: ${JSON.stringify(removed)}`);
  return { deletedAt: new Date().toISOString(), removed };
}

// Fixed-window per-user quota. The global limiter protects the server; this one
// protects a class from one student exhausting the shared model budget.
export function createUserLimiter({ limit = 240, windowMs = 60 * 60 * 1000, now = () => Date.now() } = {}) {
  const buckets = new Map();
  return {
    check(identity) {
      const key = `${identity?.collegeId || "?"}:${identity?.userId || "?"}`;
      const timestamp = now();
      const bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= timestamp) {
        buckets.set(key, { count: 1, resetAt: timestamp + windowMs });
        if (buckets.size > 5000) {
          for (const [entryKey, entry] of buckets) {
            if (entry.resetAt <= timestamp) buckets.delete(entryKey);
          }
        }
        return { allowed: true, remaining: limit - 1, resetAt: timestamp + windowMs };
      }
      if (bucket.count >= limit) {
        return { allowed: false, remaining: 0, resetAt: bucket.resetAt };
      }
      bucket.count += 1;
      return { allowed: true, remaining: limit - bucket.count, resetAt: bucket.resetAt };
    },
    reset() {
      buckets.clear();
    },
  };
}

export const SECURITY_MATRIX = Object.fromEntries(
  Object.entries(CAPABILITIES).map(([capability, roles]) => [capability, [...roles]]),
);
