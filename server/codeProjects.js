import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const STORE_DIR = path.join(process.cwd(), "server", "data");
const STORE_FILE = path.join(STORE_DIR, "code-projects.json");
const EMPTY_STORE = { projects: [], workspaces: [], submissions: [], notifications: [] };

let store = null;
let writeChain = Promise.resolve();

export class ProjectError extends Error {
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
      workspaces: Array.isArray(parsed.workspaces) ? parsed.workspaces : [],
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    };
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Could not read the Code Lab project store.", error);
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
    .catch((error) => console.error("Could not save the Code Lab project store.", error));
  return writeChain;
}

function text(value, { max = 4000, required = false, field = "field" } = {}) {
  const cleaned = typeof value === "string" ? value.trim() : "";
  if (required && !cleaned) throw new ProjectError(`${field} is required.`);
  if (cleaned.length > max) throw new ProjectError(`${field} must be ${max} characters or fewer.`);
  return cleaned;
}

function stringList(value, limit = 400) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item) => typeof item === "string" && item.trim()).map((item) => item.trim()))].slice(0, limit);
}

function isAssigned(project, identity) {
  const assignees = project.assignees || {};
  if (assignees.everyone) return true;
  if ((assignees.students || []).includes(identity.userId)) return true;
  return (assignees.classes || []).some((classId) => identity.classIds.includes(classId));
}

function requireProject(projectList, identity, projectId) {
  const project = projectList.find((entry) => entry.id === projectId && entry.collegeId === identity.collegeId);
  if (!project) throw new ProjectError("That project does not exist in this college.", 404);
  if (identity.role === "student" && !isAssigned(project, identity)) {
    throw new ProjectError("That project is not assigned to you.", 403);
  }
  return project;
}

function requireOwner(project, identity) {
  if (identity.role !== "teacher") throw new ProjectError("Only teachers can change projects.", 403);
  if (project.teacherId !== identity.userId) throw new ProjectError("Only the teacher who assigned this project can change it.", 403);
}

function latestSubmission(submissions, projectId, studentId) {
  return submissions
    .filter((entry) => entry.projectId === projectId && entry.studentId === studentId)
    .sort((a, b) => b.version - a.version)[0] || null;
}

function workspaceFor(workspaces, projectId, studentId) {
  return workspaces.find((entry) => entry.projectId === projectId && entry.studentId === studentId) || null;
}

export function participantStatus(project, submissions, workspaces, studentId) {
  const submission = latestSubmission(submissions, project.id, studentId);
  if (submission?.status === "graded") return "graded";
  if (submission?.status === "submitted") return "submitted";
  if (workspaceFor(workspaces, project.id, studentId)) return "in_progress";
  return "not_started";
}

function notify(store_, identity, payload) {
  const notification = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    type: payload.type,
    title: payload.title,
    body: payload.body,
    projectId: payload.projectId || null,
    submissionId: payload.submissionId || null,
    actorName: payload.actorName || identity.name,
    read: false,
    createdAt: new Date().toISOString(),
  };
  for (const userId of new Set(payload.userIds.filter(Boolean))) {
    store_.notifications.unshift({ ...notification, id: randomUUID(), userId, role: payload.role });
  }
}

export async function notifyUsers({
  collegeId,
  userIds = [],
  role,
  type,
  title,
  body,
  projectId = null,
  submissionId = null,
  actorName = "",
}) {
  const data = await readStore();
  const createdAt = new Date().toISOString();
  for (const userId of new Set(userIds.filter(Boolean))) {
    data.notifications.unshift({
      id: randomUUID(),
      collegeId,
      userId,
      role,
      type,
      title,
      body,
      projectId,
      submissionId,
      actorName,
      read: false,
      createdAt,
    });
  }
  await persist();
}

function publicProject(project) {
  return {
    id: project.id,
    title: project.title,
    theme: project.theme,
    description: project.description,
    objectives: project.objectives,
    requirements: project.requirements,
    instructions: project.instructions,
    language: project.language,
    starterCode: project.starterCode || "",
    deadline: project.deadline,
    assignees: project.assignees,
    teacherId: project.teacherId,
    teacherName: project.teacherName,
    status: project.status,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

function publicSubmission(submission) {
  return {
    id: submission.id,
    projectId: submission.projectId,
    studentId: submission.studentId,
    studentName: submission.studentName,
    version: submission.version,
    language: submission.language,
    code: submission.code,
    notes: submission.notes,
    status: submission.status,
    marks: submission.marks,
    grade: submission.grade,
    feedback: submission.feedback,
    suggestions: submission.suggestions,
    submittedAt: submission.submittedAt,
    reviewedAt: submission.reviewedAt,
    reviewedBy: submission.reviewedBy,
  };
}

export async function listProjects(identity) {
  const data = await readStore();
  const projects = data.projects
    .filter((project) => project.collegeId === identity.collegeId)
    .filter((project) => identity.role === "teacher" || isAssigned(project, identity))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return projects.map((project) => {
    const mine = latestSubmission(data.submissions, project.id, identity.userId);
    const workspace = workspaceFor(data.workspaces, project.id, identity.userId);
    return {
      ...publicProject(project),
      myStatus: identity.role === "student"
        ? participantStatus(project, data.submissions, data.workspaces, identity.userId)
        : undefined,
      mySubmission: identity.role === "student" && mine ? publicSubmission(mine) : undefined,
      myDraftSavedAt: identity.role === "student" ? workspace?.updatedAt || null : undefined,
    };
  });
}

export async function createProject(identity, payload) {
  if (identity.role !== "teacher") throw new ProjectError("Only teachers can assign projects.", 403);
  const data = await readStore();

  const deadline = text(payload.deadline, { max: 40, required: true, field: "Deadline" });
  if (Number.isNaN(Date.parse(deadline))) throw new ProjectError("Deadline must be a valid date.");

  const students = stringList(payload.assignees?.students);
  const classes = stringList(payload.assignees?.classes);
  const everyone = Boolean(payload.assignees?.everyone);
  if (!students.length && !classes.length && !everyone) {
    throw new ProjectError("Choose at least one student, class, or the whole batch.");
  }

  const now = new Date().toISOString();
  const project = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    title: text(payload.title, { max: 120, required: true, field: "Project title" }),
    theme: text(payload.theme, { max: 80, field: "Theme" }),
    description: text(payload.description, { max: 4000, required: true, field: "Description" }),
    objectives: text(payload.objectives, { max: 4000, field: "Objectives" }),
    requirements: text(payload.requirements, { max: 4000, field: "Requirements" }),
    instructions: text(payload.instructions, { max: 4000, field: "Instructions" }),
    language: text(payload.language, { max: 30, required: true, field: "Programming language" }),
    starterCode: text(payload.starterCode, { max: 200_000, field: "Starter code" }),
    deadline,
    assignees: { everyone, students, classes },
    teacherId: identity.userId,
    teacherName: identity.name,
    status: "open",
    createdAt: now,
    updatedAt: now,
  };

  data.projects.push(project);
  notify(data, identity, {
    type: "project_assigned",
    title: `New project: ${project.title}`,
    body: `${identity.name} assigned a ${project.language} project. Deadline ${new Date(deadline).toLocaleString()}.`,
    projectId: project.id,
    role: "student",
    userIds: students,
  });
  await persist();
  return publicProject(project);
}

export async function getProject(identity, projectId) {
  const data = await readStore();
  const project = requireProject(data.projects, identity, projectId);
  const mine = latestSubmission(data.submissions, project.id, identity.userId);
  const workspace = workspaceFor(data.workspaces, project.id, identity.userId);

  const response = {
    ...publicProject(project),
    mySubmission: mine ? publicSubmission(mine) : null,
    myDraft: workspace ? { code: workspace.code, language: workspace.language, updatedAt: workspace.updatedAt } : null,
  };

  if (identity.role === "teacher") {
    const studentIds = project.assignees.students || [];
    response.participants = studentIds.map((studentId) => {
      const submission = latestSubmission(data.submissions, project.id, studentId);
      const draft = workspaceFor(data.workspaces, project.id, studentId);
      return {
        studentId,
        studentName: submission?.studentName || draft?.studentName || "",
        status: participantStatus(project, data.submissions, data.workspaces, studentId),
        draftSavedAt: draft?.updatedAt || null,
        submission: submission ? publicSubmission(submission) : null,
      };
    });
    response.submissions = data.submissions
      .filter((entry) => entry.projectId === project.id)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .map(publicSubmission);
  }

  return response;
}

export async function updateProject(identity, projectId, payload) {
  const data = await readStore();
  const project = requireProject(data.projects, identity, projectId);
  requireOwner(project, identity);

  if (payload.status && ["open", "closed"].includes(payload.status)) project.status = payload.status;
  if (payload.deadline !== undefined) {
    const deadline = text(payload.deadline, { max: 40, required: true, field: "Deadline" });
    if (Number.isNaN(Date.parse(deadline))) throw new ProjectError("Deadline must be a valid date.");
    project.deadline = deadline;
  }
  for (const field of ["title", "theme", "description", "objectives", "requirements", "instructions"]) {
    if (payload[field] !== undefined) {
      project[field] = text(payload[field], { max: field === "title" ? 120 : field === "theme" ? 80 : 4000, field });
    }
  }
  project.updatedAt = new Date().toISOString();
  await persist();
  return publicProject(project);
}

export async function saveWorkspace(identity, projectId, payload) {
  if (identity.role !== "student") throw new ProjectError("Only students save project drafts.", 403);
  const data = await readStore();
  const project = requireProject(data.projects, identity, projectId);
  if (project.status === "closed") throw new ProjectError("This project is closed for new work.", 409);

  const code = typeof payload.code === "string" ? payload.code : "";
  if (code.length > 200_000) throw new ProjectError("Project code is too large to save.", 413);

  const now = new Date().toISOString();
  const existing = workspaceFor(data.workspaces, project.id, identity.userId);
  if (existing) {
    existing.code = code;
    existing.language = text(payload.language, { max: 30, field: "Language" }) || existing.language;
    existing.updatedAt = now;
  } else {
    data.workspaces.push({
      projectId: project.id,
      collegeId: identity.collegeId,
      studentId: identity.userId,
      studentName: identity.name,
      code,
      language: text(payload.language, { max: 30, field: "Language" }) || project.language,
      createdAt: now,
      updatedAt: now,
    });
  }
  await persist();
  return { savedAt: now };
}

export async function submitProject(identity, projectId, payload) {
  if (identity.role !== "student") throw new ProjectError("Only students submit projects.", 403);
  const data = await readStore();
  const project = requireProject(data.projects, identity, projectId);
  if (project.status === "closed") throw new ProjectError("This project is closed for submissions.", 409);

  const code = typeof payload.code === "string" ? payload.code.trim() : "";
  if (!code) throw new ProjectError("Write some code before submitting.");
  if (code.length > 200_000) throw new ProjectError("Project code is too large to submit.", 413);

  const previous = data.submissions.filter((entry) => entry.projectId === project.id && entry.studentId === identity.userId);
  const now = new Date().toISOString();
  const submission = {
    id: randomUUID(),
    projectId: project.id,
    collegeId: identity.collegeId,
    studentId: identity.userId,
    studentName: identity.name,
    version: previous.length + 1,
    language: text(payload.language, { max: 30, field: "Language" }) || project.language,
    code,
    notes: text(payload.notes, { max: 2000, field: "Notes" }),
    status: "submitted",
    marks: null,
    grade: "",
    feedback: "",
    suggestions: "",
    submittedAt: now,
    reviewedAt: null,
    reviewedBy: null,
  };
  data.submissions.push(submission);

  const workspace = workspaceFor(data.workspaces, project.id, identity.userId);
  if (workspace) workspace.updatedAt = now;

  notify(data, identity, {
    type: "project_submitted",
    title: `${identity.name} submitted ${project.title}`,
    body: `Submission ${submission.version} is ready for review.`,
    projectId: project.id,
    submissionId: submission.id,
    role: "teacher",
    userIds: [project.teacherId],
  });
  await persist();
  return publicSubmission(submission);
}

export async function reviewSubmission(identity, projectId, submissionId, payload) {
  const data = await readStore();
  const project = requireProject(data.projects, identity, projectId);
  requireOwner(project, identity);

  const submission = data.submissions.find((entry) => entry.id === submissionId && entry.projectId === project.id);
  if (!submission) throw new ProjectError("That submission does not exist.", 404);

  const marks = Number(payload.marks);
  if (!Number.isFinite(marks) || marks < 0 || marks > 100) throw new ProjectError("Marks must be between 0 and 100.");
  const decision = payload.decision === "changes" ? "changes" : "approved";

  submission.marks = Math.round(marks);
  submission.grade = text(payload.grade, { max: 20, field: "Grade" });
  submission.feedback = text(payload.feedback, { max: 4000, field: "Feedback" });
  submission.suggestions = text(payload.suggestions, { max: 4000, field: "Suggestions" });
  submission.status = "graded";
  submission.decision = decision;
  submission.reviewedAt = new Date().toISOString();
  submission.reviewedBy = identity.name;

  notify(data, identity, {
    type: decision === "changes" ? "project_changes_requested" : "project_graded",
    title: decision === "changes" ? `${project.title}: changes requested` : `${project.title}: graded`,
    body: decision === "changes"
      ? `${identity.name} asked for another revision. ${submission.feedback || ""}`.trim()
      : `${identity.name} scored ${submission.marks}/100. ${submission.feedback || ""}`.trim(),
    projectId: project.id,
    submissionId: submission.id,
    role: "student",
    userIds: [submission.studentId],
  });
  await persist();
  return publicSubmission(submission);
}

export async function listNotifications(identity) {
  const data = await readStore();
  return data.notifications
    .filter((entry) => entry.collegeId === identity.collegeId && entry.userId === identity.userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 60);
}

export async function markNotifications(identity, ids) {
  const data = await readStore();
  const wanted = Array.isArray(ids) && ids.length ? new Set(ids) : null;
  let changed = 0;
  for (const entry of data.notifications) {
    if (entry.collegeId !== identity.collegeId || entry.userId !== identity.userId) continue;
    if (wanted && !wanted.has(entry.id)) continue;
    if (!entry.read) {
      entry.read = true;
      changed += 1;
    }
  }
  if (changed) await persist();
  return { updated: changed };
}
