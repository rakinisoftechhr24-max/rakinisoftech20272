const COLLEGE_ID = "riverdale-academy";
const DRAFT_PREFIX = "rakini.code.draft.";
const QUEUE_KEY = "rakini.code.queue";
const CACHE_PREFIX = "rakini.code.cache.";

export function classIdOf(className = "") {
  return className.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function identityHeaders({ role, teacher, student }) {
  const headers = { "Content-Type": "application/json" };
  if (role === "Teacher" && teacher) {
    return {
      ...headers,
      "x-rakini-role": "teacher",
      "x-rakini-user": teacher.id,
      "x-rakini-name": encodeURIComponent(teacher.name),
      "x-rakini-college": COLLEGE_ID,
      "x-rakini-classes": JSON.stringify((teacher.classNames || []).map(classIdOf)),
    };
  }
  if (role === "Student" && student) {
    return {
      ...headers,
      "x-rakini-role": "student",
      "x-rakini-user": student.id,
      "x-rakini-name": encodeURIComponent(student.name),
      "x-rakini-college": COLLEGE_ID,
      "x-rakini-classes": JSON.stringify([classIdOf(student.className)]),
    };
  }
  return headers;
}

export function createProjectsApi({ role, teacher, student, auth }) {
  const headers = () => (auth?.session?.access_token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${auth.session.access_token}` }
    : identityHeaders({ role, teacher, student }));

  async function request(path, options = {}) {
    const response = await fetch(`/api/code${path}`, { headers: headers(), ...options });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "The project request failed.");
    return payload;
  }

  return {
    list: () => request("/projects"),
    get: (id) => request(`/projects/${id}`),
    create: (body) => request("/projects", { method: "POST", body: JSON.stringify(body) }),
    update: (id, body) => request(`/projects/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    saveDraft: (id, body) => request(`/projects/${id}/workspace`, { method: "PUT", body: JSON.stringify(body) }),
    submit: (id, body) => request(`/projects/${id}/submit`, { method: "POST", body: JSON.stringify(body) }),
    review: (id, submissionId, body) => request(
      `/projects/${id}/submissions/${submissionId}/review`,
      { method: "POST", body: JSON.stringify(body) },
    ),
    notifications: () => request("/notifications"),
    markRead: (ids) => request("/notifications/read", { method: "POST", body: JSON.stringify({ ids }) }),
    workspace: {
      list: () => request("/workspace/projects"),
      get: (id) => request(`/workspace/projects/${id}`),
      create: (body) => request("/workspace/projects", { method: "POST", body: JSON.stringify(body) }),
      update: (id, body) => request(`/workspace/projects/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
      remove: (id) => request(`/workspace/projects/${id}`, { method: "DELETE" }),
      submit: (id, body) => request(`/workspace/projects/${id}/submit`, { method: "POST", body: JSON.stringify(body) }),
      share: (id, body) => request(`/workspace/projects/${id}/share`, { method: "POST", body: JSON.stringify(body) }),
      reviews: () => request("/workspace/reviews"),
      reviewDetail: (id) => request(`/workspace/reviews/${id}`),
      review: (id, body) => request(`/workspace/reviews/${id}/review`, { method: "POST", body: JSON.stringify(body) }),
    },
  };
}

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the in-memory copy still works for this session.
  }
}

export const projectDrafts = {
  save(projectId, code, language) {
    writeJson(`${DRAFT_PREFIX}${projectId}`, { code, language, savedAt: new Date().toISOString() });
  },
  load(projectId) {
    return readJson(`${DRAFT_PREFIX}${projectId}`, null);
  },
  clear(projectId) {
    try {
      window.localStorage.removeItem(`${DRAFT_PREFIX}${projectId}`);
    } catch {
      // ignore
    }
  },
};

export const offlineQueue = {
  all() {
    return readJson(QUEUE_KEY, []);
  },
  add(entry) {
    const items = offlineQueue.all();
    items.push({ ...entry, queuedAt: new Date().toISOString() });
    writeJson(QUEUE_KEY, items);
    return items;
  },
  replace(items) {
    writeJson(QUEUE_KEY, items);
  },
};

export function cacheProjects(role, userId, projects) {
  writeJson(`${CACHE_PREFIX}${role}.${userId}`, { projects, savedAt: new Date().toISOString() });
}

export function cachedProjects(role, userId) {
  return readJson(`${CACHE_PREFIX}${role}.${userId}`, null);
}

export function cacheNotifications(role, userId, notifications) {
  writeJson(`${CACHE_PREFIX}notes.${role}.${userId}`, { notifications, savedAt: new Date().toISOString() });
}

export function cachedNotifications(role, userId) {
  return readJson(`${CACHE_PREFIX}notes.${role}.${userId}`, null);
}

export function formatWhen(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function deadlineState(deadline) {
  const time = Date.parse(deadline);
  if (Number.isNaN(time)) return { label: "No deadline", tone: "neutral" };
  const diff = time - Date.now();
  if (diff < 0) return { label: `Overdue · ${formatWhen(deadline)}`, tone: "late" };
  if (diff < 36 * 60 * 60 * 1000) return { label: `Due ${formatWhen(deadline)}`, tone: "soon" };
  return { label: `Due ${formatWhen(deadline)}`, tone: "open" };
}

export const STATUS_LABELS = {
  not_started: "Not started",
  in_progress: "In progress",
  submitted: "Submitted",
  graded: "Graded",
};
