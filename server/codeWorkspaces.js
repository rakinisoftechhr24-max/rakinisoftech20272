import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createProject, notifyUsers } from "./codeProjects.js";

const STORE_DIR = path.join(process.cwd(), "server", "data");
const STORE_FILE = path.join(STORE_DIR, "code-workspaces.json");
const EMPTY_STORE = { projects: [], reviews: [] };
const MAX_CODE_BYTES = 200 * 1024;

let store = null;
let writeChain = Promise.resolve();

export class WorkspaceError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function readStore() {
  if (store) return store;
  try {
    const parsed = JSON.parse(await readFile(STORE_FILE, "utf8"));
    store = {
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
    };
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Could not read the workspace project store.", error);
    store = structuredClone(EMPTY_STORE);
  }
  return store;
}

function persist() {
  writeChain = writeChain
    .then(async () => {
      await mkdir(STORE_DIR, { recursive: true });
      const temporary = `${STORE_FILE}.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify(store, null, 2));
      await rename(temporary, STORE_FILE);
    })
    .catch((error) => console.error("Could not save the workspace project store.", error));
  return writeChain;
}

function text(value, { max = 4000, required = false, field = "field" } = {}) {
  const cleaned = typeof value === "string" ? value.trim() : "";
  if (required && !cleaned) throw new WorkspaceError(`${field} is required.`);
  if (cleaned.length > max) throw new WorkspaceError(`${field} must be ${max} characters or fewer.`);
  return cleaned;
}

function code(value) {
  if (typeof value !== "string") return "";
  if (Buffer.byteLength(value, "utf8") > MAX_CODE_BYTES) {
    throw new WorkspaceError("That file is larger than 200 KB.", 413);
  }
  return value;
}

function publicOutput(output) {
  if (!output || typeof output !== "object") return null;
  return {
    ok: Boolean(output.ok),
    stdout: typeof output.stdout === "string" ? output.stdout.slice(0, 200_000) : "",
    stderr: typeof output.stderr === "string" ? output.stderr.slice(0, 200_000) : "",
    buildOutput: typeof output.buildOutput === "string" ? output.buildOutput.slice(0, 200_000) : "",
    exitCode: Number.isFinite(output.exitCode) ? output.exitCode : null,
    durationMs: Number.isFinite(output.durationMs) ? output.durationMs : null,
    ranAt: typeof output.ranAt === "string" ? output.ranAt : null,
  };
}

function summary(project) {
  return {
    id: project.id,
    title: project.title,
    description: project.description,
    language: project.language,
    ownerRole: project.ownerRole,
    updatedAt: project.updatedAt,
    createdAt: project.createdAt,
    codeSize: project.code.length,
    hasOutput: Boolean(project.output),
    lastReview: project.lastReview || null,
    sharedAt: project.sharedAt || null,
  };
}

function requireProject(data, identity, projectId) {
  const project = data.projects.find((entry) => entry.id === projectId && entry.collegeId === identity.collegeId);
  if (!project) throw new WorkspaceError("That project does not exist in this college.", 404);
  if (project.ownerId !== identity.userId) throw new WorkspaceError("That project belongs to someone else.", 403);
  return project;
}

export async function listWorkspaceProjects(identity) {
  const data = await readStore();
  return data.projects
    .filter((project) => project.collegeId === identity.collegeId && project.ownerId === identity.userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(summary);
}

export async function createWorkspaceProject(identity, payload) {
  if (!["teacher", "student"].includes(identity.role)) {
    throw new WorkspaceError("Open the Code Lab from a teacher or student workspace.", 403);
  }
  const data = await readStore();
  const now = new Date().toISOString();
  const project = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    ownerId: identity.userId,
    ownerName: identity.name,
    ownerRole: identity.role,
    title: text(payload.title, { max: 120, required: true, field: "Project name" }),
    description: text(payload.description, { max: 2000, field: "Description" }),
    language: text(payload.language, { max: 30, required: true, field: "Language" }),
    code: code(payload.code),
    output: null,
    createdAt: now,
    updatedAt: now,
    lastReview: null,
    sharedAt: null,
  };
  data.projects.push(project);
  await persist();
  return { ...summary(project), code: project.code };
}

export async function getWorkspaceProject(identity, projectId) {
  const data = await readStore();
  const project = requireProject(data, identity, projectId);
  const reviews = data.reviews
    .filter((review) => review.projectId === project.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((review) => ({
      id: review.id,
      status: review.status,
      teacherName: review.teacherName,
      marks: review.marks,
      grade: review.grade,
      feedback: review.feedback,
      decision: review.decision,
      notes: review.notes,
      createdAt: review.createdAt,
      reviewedAt: review.reviewedAt,
    }));
  return { ...summary(project), code: project.code, output: project.output || null, reviews };
}

export async function updateWorkspaceProject(identity, projectId, payload) {
  const data = await readStore();
  const project = requireProject(data, identity, projectId);

  if (payload.title !== undefined) project.title = text(payload.title, { max: 120, required: true, field: "Project name" });
  if (payload.description !== undefined) project.description = text(payload.description, { max: 2000, field: "Description" });
  if (payload.language !== undefined) project.language = text(payload.language, { max: 30, required: true, field: "Language" });
  if (payload.code !== undefined) project.code = code(payload.code);
  if (payload.output !== undefined) project.output = publicOutput(payload.output);

  project.updatedAt = new Date().toISOString();
  await persist();
  return { ...summary(project), code: project.code, output: project.output };
}

export async function deleteWorkspaceProject(identity, projectId) {
  const data = await readStore();
  const project = requireProject(data, identity, projectId);
  data.projects = data.projects.filter((entry) => entry.id !== project.id);
  data.reviews = data.reviews.filter((review) => review.projectId !== project.id);
  await persist();
  return { deleted: project.id };
}

export async function submitWorkspaceProject(identity, projectId, payload) {
  if (identity.role !== "student") throw new WorkspaceError("Only students submit their projects for review.", 403);
  const data = await readStore();
  const project = requireProject(data, identity, projectId);
  if (!project.code.trim()) throw new WorkspaceError("Write some code before submitting.");

  const teacherId = text(payload.teacherId, { max: 80, required: true, field: "Teacher" });
  const now = new Date().toISOString();
  const review = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    projectId: project.id,
    title: project.title,
    description: project.description,
    language: project.language,
    code: project.code,
    output: project.output || null,
    teacherId,
    teacherName: text(payload.teacherName, { max: 120, field: "Teacher name" }) || teacherId,
    studentId: identity.userId,
    studentName: identity.name,
    notes: text(payload.notes, { max: 2000, field: "Notes" }),
    status: "pending",
    marks: null,
    grade: "",
    feedback: "",
    decision: "",
    createdAt: now,
    reviewedAt: null,
    reviewedBy: null,
  };
  data.reviews.push(review);

  project.lastReview = { id: review.id, status: "pending", teacherName: review.teacherName, createdAt: now };
  project.updatedAt = now;
  await persist();

  await notifyUsers({
    collegeId: identity.collegeId,
    userIds: [teacherId],
    role: "teacher",
    type: "workspace_submitted",
    title: `${identity.name} shared ${project.title}`,
    body: "A student submitted an independent project for review.",
    projectId: project.id,
    actorName: identity.name,
  });

  return { id: review.id, status: review.status, createdAt: review.createdAt };
}

export async function listReviews(identity) {
  const data = await readStore();
  const reviews = identity.role === "teacher"
    ? data.reviews.filter((review) => review.collegeId === identity.collegeId && review.teacherId === identity.userId)
    : data.reviews.filter((review) => review.collegeId === identity.collegeId && review.studentId === identity.userId);
  return reviews
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((review) => ({
      id: review.id,
      projectId: review.projectId,
      title: review.title,
      description: review.description,
      language: review.language,
      studentId: review.studentId,
      studentName: review.studentName,
      teacherId: review.teacherId,
      teacherName: review.teacherName,
      notes: review.notes,
      status: review.status,
      marks: review.marks,
      grade: review.grade,
      feedback: review.feedback,
      decision: review.decision,
      createdAt: review.createdAt,
      reviewedAt: review.reviewedAt,
      reviewedBy: review.reviewedBy,
    }));
}

export async function getReview(identity, reviewId) {
  const data = await readStore();
  const review = data.reviews.find((entry) => entry.id === reviewId && entry.collegeId === identity.collegeId);
  if (!review) throw new WorkspaceError("That review does not exist.", 404);
  const allowed = identity.role === "teacher" ? review.teacherId === identity.userId : review.studentId === identity.userId;
  if (!allowed) throw new WorkspaceError("That review is not yours.", 403);
  return { ...review };
}

export async function reviewWorkspaceProject(identity, reviewId, payload) {
  if (identity.role !== "teacher") throw new WorkspaceError("Only teachers review projects.", 403);
  const data = await readStore();
  const review = data.reviews.find((entry) => entry.id === reviewId && entry.collegeId === identity.collegeId);
  if (!review) throw new WorkspaceError("That review does not exist.", 404);
  if (review.teacherId !== identity.userId) throw new WorkspaceError("That review was sent to another teacher.", 403);

  const marks = Number(payload.marks);
  if (!Number.isFinite(marks) || marks < 0 || marks > 100) throw new WorkspaceError("Marks must be between 0 and 100.");
  const decision = payload.decision === "changes" ? "changes" : "approved";

  review.marks = Math.round(marks);
  review.grade = text(payload.grade, { max: 20, field: "Grade" });
  review.feedback = text(payload.feedback, { max: 4000, field: "Feedback" });
  review.decision = decision;
  review.status = "reviewed";
  review.reviewedAt = new Date().toISOString();
  review.reviewedBy = identity.name;

  const project = data.projects.find((entry) => entry.id === review.projectId);
  if (project) {
    project.lastReview = {
      id: review.id,
      status: "reviewed",
      marks: review.marks,
      grade: review.grade,
      feedback: review.feedback,
      decision,
      teacherName: identity.name,
      reviewedAt: review.reviewedAt,
    };
  }
  await persist();

  await notifyUsers({
    collegeId: identity.collegeId,
    userIds: [review.studentId],
    role: "student",
    type: "workspace_reviewed",
    title: `${review.title}: ${decision === "changes" ? "changes requested" : "reviewed"}`,
    body: decision === "changes"
      ? `${identity.name} asked for a revision. ${review.feedback}`.trim()
      : `${identity.name} scored ${review.marks}/100. ${review.feedback}`.trim(),
    projectId: review.projectId,
    actorName: identity.name,
  });

  return { id: review.id, status: review.status, marks: review.marks, grade: review.grade };
}

export async function shareWorkspaceProject(identity, projectId, payload) {
  if (identity.role !== "teacher") throw new WorkspaceError("Only teachers share projects with students.", 403);
  const data = await readStore();
  const project = requireProject(data, identity, projectId);

  const students = Array.isArray(payload.assignees?.students) ? payload.assignees.students : [];
  const classes = Array.isArray(payload.assignees?.classes) ? payload.assignees.classes : [];
  const everyone = Boolean(payload.assignees?.everyone);
  if (!students.length && !classes.length && !everyone) {
    throw new WorkspaceError("Choose at least one student, class, or the whole batch.");
  }

  const assigned = await createProject(identity, {
    title: payload.title || project.title,
    theme: payload.theme || "Shared project",
    description: payload.description || project.description || project.title,
    objectives: payload.objectives || "",
    requirements: payload.requirements || "",
    instructions: payload.instructions || "Open the starter code, run it, then extend it for your own submission.",
    language: project.language,
    deadline: payload.deadline,
    assignees: { everyone, students, classes },
    starterCode: project.code,
  });

  project.sharedAt = new Date().toISOString();
  project.updatedAt = project.sharedAt;
  await persist();
  return { project: assigned, sharedAt: project.sharedAt };
}
