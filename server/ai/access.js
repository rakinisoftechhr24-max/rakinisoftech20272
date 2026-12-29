// Who may be taught what.
//
// Two access modes exist because two kinds of student exist. A college-managed
// student's subjects are a decision the college makes, so they are stored per
// student and only an administrator can change them. An independent student picks
// their own subjects and teachers, and the choice is saved in their profile.
//
// This module is the server-side authority: the browser filters the menus, but
// every chat request is checked here again before a token is generated.
import { AGENTS, AGENTS_BY_ID, agentsForSubject } from "./agents.js";
import { SUBJECTS } from "./taxonomy.js";
import { mutate, read } from "./store.js";

export const INDEPENDENT_COLLEGE = "independent";
export const DEFAULT_INDEPENDENT_SUBJECTS = ["mathematics", "physics"];

// A seeded allocation keeps the demo college usable on a fresh workspace: one
// student is college-managed, everybody else starts independent.
const DEMO_ALLOCATIONS = {
  "riverdale-academy": {
    RK20240081: {
      subjects: ["mathematics", "physics", "computer-science"],
      teachers: [],
      assignedBy: "admin-priya",
      assignedAt: "2025-01-06T09:00:00.000Z",
      note: "Grade 10 A core subjects",
    },
  },
};

const SUBJECT_BY_ID = new Map(SUBJECTS.map((subject) => [subject.id, subject]));

export function subjectName(id) {
  return SUBJECT_BY_ID.get(id)?.name || id;
}

export function teacherSummary(agent) {
  if (!agent) return null;
  return {
    id: agent.id,
    name: agent.name,
    tagline: agent.tagline,
    subjects: agent.subjects,
    tools: agent.tools,
    icon: agent.icon,
  };
}

// Everything the teacher-selection screen needs: each subject with the teachers who
// cover it, so the menu can be built from one response.
export function subjectCatalog() {
  return SUBJECTS.map((subject) => ({
    id: subject.id,
    name: subject.name,
    topics: subject.topics.map(({ id, name }) => ({ id, name })),
    teachers: agentsForSubject(subject.id).map(teacherSummary),
  }));
}

export function allTeachers() {
  return AGENTS.map(teacherSummary);
}

function seedIfEmpty(data) {
  if (data.allocations) return false;
  data.allocations = structuredClone(DEMO_ALLOCATIONS);
  return true;
}

export async function allocationFor(identity) {
  if (!identity?.collegeId || !identity?.userId) return null;
  return read((data) => {
    const record = data.allocations?.[identity.collegeId]?.[identity.userId];
    return record ? structuredClone(record) : null;
  });
}

function uniqueFrom(list, allowed) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((item) => typeof item === "string" && allowed.has(item)))];
}

export async function setAllocation({ collegeId, userId, subjects, teachers, assignedBy = "", note = "" }) {
  const subjectIds = new Set(SUBJECTS.map((subject) => subject.id));
  const teacherIds = new Set(AGENTS.map((agent) => agent.id));
  const nextSubjects = uniqueFrom(subjects, subjectIds);
  const nextTeachers = uniqueFrom(teachers, teacherIds).filter((id) => {
    const agent = AGENTS_BY_ID.get(id);
    return agent && agent.subjects.some((subject) => nextSubjects.includes(subject));
  });
  return mutate((data) => {
    seedIfEmpty(data);
    if (!data.allocations) data.allocations = {};
    if (!data.allocations[collegeId]) data.allocations[collegeId] = {};
    const record = {
      subjects: nextSubjects,
      teachers: nextTeachers,
      assignedBy,
      assignedAt: new Date().toISOString(),
      note: String(note || "").slice(0, 200),
    };
    data.allocations[collegeId][userId] = record;
    return record;
  });
}

export async function clearAllocation({ collegeId, userId }) {
  return mutate((data) => {
    if (!data.allocations?.[collegeId]?.[userId]) return { removed: false };
    delete data.allocations[collegeId][userId];
    return { removed: true };
  });
}

export async function listAllocations(collegeId) {
  return read((data) => {
    const college = data.allocations?.[collegeId] || {};
    return Object.entries(college).map(([userId, record]) => ({ userId, ...structuredClone(record) }));
  });
}

// The single question every other module asks: what is this person allowed to
// study, and may they change it themselves?
export async function accessFor(identity, profile = null) {
  const role = String(identity?.role || "").toLowerCase();
  const everySubject = SUBJECTS.map((subject) => subject.id);

  if (role === "teacher" || role === "admin") {
    return {
      mode: "staff",
      role,
      collegeId: identity?.collegeId || "",
      subjects: everySubject,
      teachers: AGENTS.map((agent) => agent.id),
      assignedTeachers: [],
      editable: false,
      source: "staff",
      label: role === "admin" ? "Administrator: every subject" : "Teacher: every subject",
    };
  }

  if (!role) {
    return { mode: "unknown", role: "", subjects: [], teachers: [], assignedTeachers: [], editable: false, source: "none", label: "No identity" };
  }

  const allocation = await allocationFor(identity);
  if (allocation && allocation.subjects.length) {
    const subjects = allocation.subjects;
    const teachersForSubjects = AGENTS
      .filter((agent) => agent.subjects.some((subject) => subjects.includes(subject)))
      .map((agent) => agent.id);
    const restricted = allocation.teachers?.length ? allocation.teachers : teachersForSubjects;
    return {
      mode: "college",
      role,
      collegeId: identity.collegeId,
      subjects,
      teachers: restricted,
      assignedTeachers: allocation.teachers || [],
      editable: false,
      source: "college",
      assignedBy: allocation.assignedBy || "",
      assignedAt: allocation.assignedAt || "",
      label: "Subjects assigned by your college",
    };
  }

  const chosen = (profile?.subjects || []).filter((subject) => SUBJECT_BY_ID.has(subject));
  const subjects = chosen.length ? chosen : DEFAULT_INDEPENDENT_SUBJECTS;
  const chosenTeachers = (profile?.teachers || []).filter((id) => {
    const agent = AGENTS_BY_ID.get(id);
    return agent && agent.subjects.some((subject) => subjects.includes(subject));
  });
  const teachers = chosenTeachers.length
    ? chosenTeachers
    : AGENTS.filter((agent) => agent.subjects.some((subject) => subjects.includes(subject))).map((agent) => agent.id);
  return {
    mode: "independent",
    role,
    collegeId: identity.collegeId || INDEPENDENT_COLLEGE,
    subjects,
    teachers,
    assignedTeachers: [],
    editable: true,
    source: "profile",
    label: "You chose these subjects",
    defaults: !chosen.length,
  };
}

export async function saveIndependentChoices(identity, { subjects, teachers } = {}) {
  const access = await accessFor(identity, null);
  if (access.mode === "college") {
    const error = new Error("Your college assigns your subjects. Ask your administrator to change them.");
    error.statusCode = 403;
    throw error;
  }
  if (access.mode === "staff") {
    const error = new Error("Teachers and administrators already have access to every subject.");
    error.statusCode = 400;
    throw error;
  }
  const subjectIds = new Set(SUBJECTS.map((subject) => subject.id));
  const nextSubjects = uniqueFrom(subjects, subjectIds);
  if (!nextSubjects.length) {
    const error = new Error("Choose at least one subject before saving.");
    error.statusCode = 400;
    throw error;
  }
  const nextTeachers = Array.isArray(teachers)
    ? uniqueFrom(teachers, new Set(AGENTS.map((agent) => agent.id))).filter((id) => {
      const agent = AGENTS_BY_ID.get(id);
      return agent && agent.subjects.some((subject) => nextSubjects.includes(subject));
    })
    : [];
  return { subjects: nextSubjects, teachers: nextTeachers };
}

export function assertSubjectAllowed(access, subjectId) {
  if (!subjectId) return;
  if (access.subjects.includes(subjectId)) return;
  const error = new Error(access.mode === "college"
    ? `${subjectName(subjectId)} is not allocated to you by your college.`
    : `You have not added ${subjectName(subjectId)} to your subjects yet.`);
  error.statusCode = 403;
  error.code = "subject_not_allowed";
  error.details = { subject: subjectId, mode: access.mode, allowed: access.subjects };
  throw error;
}

export function assertTeacherAllowed(access, agentId) {
  if (!agentId) return null;
  const agent = AGENTS_BY_ID.get(String(agentId));
  if (!agent) {
    const error = new Error(`There is no teacher called "${agentId}".`);
    error.statusCode = 404;
    throw error;
  }
  if (access.teachers.includes(agent.id)) return agent;
  const subject = agent.subjects[0];
  const error = new Error(`${agent.name} is not available to you. ${access.mode === "college"
    ? `Your college has allocated ${access.subjects.map(subjectName).join(", ") || "no subjects"}.`
    : "Add that subject to your profile first."}`);
  error.statusCode = 403;
  error.code = "teacher_not_allowed";
  error.details = { teacher: agent.id, subject, mode: access.mode };
  throw error;
}

// Menus are filtered on the server too, so a student never sees a teacher the
// chat endpoint would refuse.
export function visibleCatalog(access) {
  return subjectCatalog()
    .filter((subject) => access.subjects.includes(subject.id))
    .map((subject) => ({
      ...subject,
      teachers: subject.teachers.filter((teacher) => access.teachers.includes(teacher.id)),
    }));
}

export { seedIfEmpty };
