// Approval state for AI-generated institutional reports. A report leaves this system
// as a draft until an authorised person (principal or super admin) approves the exact
// data it contains. The approval stores a fingerprint of the rows, so a later export
// of changed data is reported as stale instead of carrying an old approval.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { recordAudit } from "../security.js";

const STORE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "data");
const STORE_FILE = path.join(STORE_DIR, "report-approvals.json");

let store = null;
let writeQueue = Promise.resolve();

async function ensureStore() {
  if (store) return store;
  try {
    const raw = await readFile(STORE_FILE, "utf8");
    store = JSON.parse(raw);
  } catch {
    store = { approvals: [] };
  }
  if (!Array.isArray(store.approvals)) store.approvals = [];
  return store;
}

function persist() {
  writeQueue = writeQueue
    .then(async () => {
      await mkdir(STORE_DIR, { recursive: true });
      await writeFile(STORE_FILE, JSON.stringify(store, null, 2));
    })
    .catch((error) => console.error("Could not save report approvals.", error));
  return writeQueue;
}

export function fingerprintReport(report) {
  const payload = JSON.stringify({ columns: report.columns?.map((column) => column.key), rows: report.rows, totals: report.totals });
  return createHash("sha256").update(payload).digest("hex").slice(0, 32);
}

function key(collegeId, reportId) {
  return `${collegeId}:${reportId}`;
}

export async function getApproval(collegeId, reportId) {
  await ensureStore();
  const record = store.approvals.find((entry) => entry.key === key(collegeId, reportId));
  if (!record) return { reportId, status: "draft", approvedBy: null, approvedAt: null, note: "" };
  return { ...record, key: undefined };
}

// `fingerprint` is the fingerprint of the data being exported. A mismatch means the
// approval belongs to an older snapshot, which is reported rather than hidden.
export async function approvalStatus(collegeId, reportId, fingerprint) {
  const approval = await getApproval(collegeId, reportId);
  if (approval.status !== "approved") return { ...approval, fingerprint, stale: false };
  const stale = Boolean(fingerprint) && approval.fingerprint !== fingerprint;
  return { ...approval, fingerprint, stale };
}

export async function approveReport(identity, reportId, { fingerprint, note = "" } = {}) {
  await ensureStore();
  const record = {
    key: key(identity.collegeId, reportId),
    reportId,
    collegeId: identity.collegeId,
    status: "approved",
    approvedBy: identity.userId,
    approvedByName: identity.name || identity.userId,
    approvedRole: identity.institutionalRole || identity.role,
    approvedAt: new Date().toISOString(),
    note: String(note || "").slice(0, 240),
    fingerprint: String(fingerprint || ""),
  };
  store.approvals = store.approvals.filter((entry) => entry.key !== record.key).concat(record);
  await persist();
  await recordAudit(identity, "report_approved", `${reportId} (${record.fingerprint || "no fingerprint"})`);
  const { key: _omit, ...view } = record;
  return view;
}

export async function revokeApproval(identity, reportId, { note = "" } = {}) {
  await ensureStore();
  const existing = store.approvals.find((entry) => entry.key === key(identity.collegeId, reportId));
  if (!existing) {
    const error = new Error("That report has no approval to withdraw.");
    error.statusCode = 404;
    throw error;
  }
  store.approvals = store.approvals.filter((entry) => entry.key !== existing.key);
  await persist();
  await recordAudit(identity, "report_approval_revoked", `${reportId}${note ? `: ${note}` : ""}`);
  return { reportId, status: "draft", approvedBy: null, approvedAt: null, note: String(note || "").slice(0, 240) };
}

export async function listApprovals(identity) {
  await ensureStore();
  return store.approvals
    .filter((entry) => entry.collegeId === identity.collegeId)
    .map(({ key: _omit, ...rest }) => rest);
}
