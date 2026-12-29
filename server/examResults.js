import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const STORE_DIR = path.join(process.cwd(), "server", "data");
const STORE_FILE = path.join(STORE_DIR, "exam-results.json");
const DAY_MS = 24 * 60 * 60 * 1000;
export const RESULT_WINDOW_DAYS = 15;

const EMPTY_STORE = {
  configs: [],
  classes: [],
  students: [],
  teachers: [],
  exams: [],
  marks: [],
  results: [],
  analysis: [],
  corrections: [],
  audit: [],
  holidays: [],
  forms: [],
  applications: [],
  hallTickets: [],
  notifications: [],
  timetables: [],
  counters: [],
  templates: [],
};

const STAGES = [
  ["exam_completed", "Examination completed"],
  ["marks_entry", "Marks entry"],
  ["verification", "Admin verification"],
  ["finalization", "Marks finalized"],
  ["results", "Student results generated"],
  ["ledger", "Class marks ledger"],
  ["class_analysis", "Class result analysis"],
  ["subject_analysis", "Subject-wise analysis"],
  ["teacher_distribution", "Teacher reports distributed"],
  ["publication", "Results published"],
];

export const STAGE_KEYS = STAGES;

export const DEFAULT_GRADING = {
  passPercent: 35,
  distinctionPercent: 75,
  firstClassPercent: 60,
  secondClassPercent: 50,
  thirdClassPercent: 40,
  requireTheoryPass: true,
  maxBacklogsForPass: 0,
  gradeScale: [
    { min: 90, grade: "O", label: "Outstanding" },
    { min: 80, grade: "A+", label: "Excellent" },
    { min: 70, grade: "A", label: "Very good" },
    { min: 60, grade: "B+", label: "Good" },
    { min: 50, grade: "B", label: "Above average" },
    { min: 40, grade: "C", label: "Average" },
    { min: 35, grade: "P", label: "Pass" },
    { min: 0, grade: "F", label: "Fail" },
  ],
};

let store = null;
let writeChain = Promise.resolve();

export class ResultError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function readStore() {
  if (store) return store;
  try {
    const parsed = JSON.parse(await readFile(STORE_FILE, "utf8"));
    store = { ...structuredClone(EMPTY_STORE) };
    for (const key of Object.keys(EMPTY_STORE)) {
      if (Array.isArray(parsed[key])) store[key] = parsed[key];
    }
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Could not read the result store.", error);
    store = structuredClone(EMPTY_STORE);
  }
  return store;
}

async function ensureStore() {
  await readStore();
}

function persist() {
  writeChain = writeChain
    .then(async () => {
      await mkdir(STORE_DIR, { recursive: true });
      const temporary = `${STORE_FILE}.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify(store, null, 2));
      await rename(temporary, STORE_FILE);
    })
    .catch((error) => console.error("Could not save the result store.", error));
  return writeChain;
}

function text(value, { max = 300, required = false, field = "field" } = {}) {
  const cleaned = typeof value === "string" ? value.trim() : "";
  if (required && !cleaned) throw new ResultError(`${field} is required.`);
  if (cleaned.length > max) throw new ResultError(`${field} must be ${max} characters or fewer.`);
  return cleaned;
}

function slug(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function numberIn(value, max, field) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new ResultError(`${field} must be a number.`);
  if (parsed < 0) throw new ResultError(`${field} cannot be negative.`);
  if (parsed > max) throw new ResultError(`${field} cannot be more than ${max}.`);
  return Math.round(parsed * 100) / 100;
}

function round(value, places = 2) {
  const factor = 10 ** places;
  return Math.round((Number(value) || 0) * factor) / factor;
}

function now() {
  return new Date().toISOString();
}

function audit(collegeId, identity, action, detail, examId = null) {
  store.audit.unshift({
    id: randomUUID(),
    collegeId,
    examId,
    at: now(),
    actorId: identity?.userId || "system",
    actorName: identity?.name || "System",
    actorRole: identity?.role || "system",
    action,
    detail: detail || "",
  });
  if (store.audit.length > 5000) store.audit.length = 5000;
}

/* ------------------------------------------------------------------ */
/* Config and registry                                                 */
/* ------------------------------------------------------------------ */

function configFor(collegeId) {
  let config = store.configs.find((entry) => entry.collegeId === collegeId);
  if (!config) {
    config = {
      collegeId,
      institution: { name: "Rakini Smart Education", address: "", logoDataUrl: "", academicYear: "" },
      grading: structuredClone(DEFAULT_GRADING),
      template: null,
      updatedAt: now(),
    };
    store.configs.push(config);
  }
  return config;
}

export async function getConfig(identity) {
  await ensureStore();
  const config = configFor(identity.collegeId);
  return {
    institution: config.institution,
    grading: config.grading,
    template: config.template
      ? {
        fileName: config.template.fileName,
        dataUrl: config.template.dataUrl,
        pageWidth: config.template.pageWidth,
        pageHeight: config.template.pageHeight,
        fields: config.template.fields,
        updatedAt: config.template.updatedAt,
      }
      : null,
  };
}

export async function updateConfig(identity, body = {}) {
  await ensureStore();
  requireAdmin(identity);
  const config = configFor(identity.collegeId);
  if (body.institution) {
    config.institution = {
      name: text(body.institution.name ?? config.institution.name, { max: 160, field: "Institution name" }),
      address: text(body.institution.address ?? config.institution.address, { max: 240, field: "Institution address" }),
      logoDataUrl: typeof body.institution.logoDataUrl === "string" ? body.institution.logoDataUrl.slice(0, 400_000) : config.institution.logoDataUrl,
      academicYear: text(body.institution.academicYear ?? config.institution.academicYear, { max: 40, field: "Academic year" }),
    };
  }
  if (body.grading) {
    const grading = body.grading;
    const next = { ...config.grading };
    for (const key of ["passPercent", "distinctionPercent", "firstClassPercent", "secondClassPercent", "thirdClassPercent"]) {
      if (grading[key] === undefined) continue;
      const value = Number(grading[key]);
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        throw new ResultError(`${key} must be between 0 and 100.`);
      }
      next[key] = value;
    }
    if (next.thirdClassPercent > next.secondClassPercent
      || next.secondClassPercent > next.firstClassPercent
      || next.firstClassPercent > next.distinctionPercent) {
      throw new ResultError("Class boundaries must increase: third < second < first < distinction.");
    }
    if (grading.requireTheoryPass !== undefined) next.requireTheoryPass = Boolean(grading.requireTheoryPass);
    if (grading.maxBacklogsForPass !== undefined) {
      const value = Number(grading.maxBacklogsForPass);
      if (!Number.isInteger(value) || value < 0 || value > 10) throw new ResultError("Allowed backlogs must be between 0 and 10.");
      next.maxBacklogsForPass = value;
    }
    if (Array.isArray(grading.gradeScale) && grading.gradeScale.length) {
      next.gradeScale = grading.gradeScale
        .map((entry) => ({
          min: Math.max(0, Math.min(100, Number(entry.min) || 0)),
          grade: text(entry.grade, { max: 8, required: true, field: "Grade" }),
          label: text(entry.label, { max: 60, field: "Grade label" }),
        }))
        .sort((a, b) => b.min - a.min);
    }
    config.grading = next;
  }
  config.updatedAt = now();
  audit(identity.collegeId, identity, "config_updated", "Grading or institution settings updated");
  await persist();
  return getConfig(identity);
}

export async function saveTemplate(identity, body = {}) {
  await ensureStore();
  requireAdmin(identity);
  const config = configFor(identity.collegeId);
  if (!body.dataUrl) {
    config.template = null;
    audit(identity.collegeId, identity, "template_removed", "Official result template removed");
    await persist();
    return { template: null };
  }
  if (!/^data:application\/pdf;base64,/.test(body.dataUrl)) {
    throw new ResultError("Upload the official result template as a PDF file.");
  }
  if (body.dataUrl.length > 6_000_000) throw new ResultError("The template PDF must be smaller than 4 MB.");
  const fields = Array.isArray(body.fields) ? body.fields : [];
  config.template = {
    fileName: text(body.fileName || "result-template.pdf", { max: 120, field: "File name" }),
    dataUrl: body.dataUrl,
    pageWidth: Number(body.pageWidth) || 595.28,
    pageHeight: Number(body.pageHeight) || 841.89,
    fields: fields
      .filter((field) => typeof field.key === "string" && field.key)
      .map((field) => ({
        key: field.key,
        label: text(field.label || field.key, { max: 60, field: "Field label" }),
        x: Number(field.x) || 0,
        y: Number(field.y) || 0,
        size: Math.min(48, Math.max(5, Number(field.size) || 10)),
        align: ["left", "center", "right"].includes(field.align) ? field.align : "left",
        bold: Boolean(field.bold),
      })),
    updatedAt: now(),
  };
  audit(identity.collegeId, identity, "template_uploaded", `Template ${config.template.fileName} with ${config.template.fields.length} mapped fields`);
  await persist();
  return { template: config.template };
}

export async function syncRegistry(identity, body = {}) {
  await ensureStore();
  requireAdmin(identity);
  const collegeId = identity.collegeId;
  const classes = Array.isArray(body.classes) ? body.classes : [];
  const students = Array.isArray(body.students) ? body.students : [];
  const teachers = Array.isArray(body.teachers) ? body.teachers : [];

  const teacherIds = new Set(teachers.map((teacher) => String(teacher.id)));
  const classRecords = classes.map((entry) => {
    const name = text(entry.name, { max: 80, required: true, field: "Class name" });
    const id = slug(entry.id || name);
    const existing = store.classes.find((record) => record.collegeId === collegeId && record.id === id);
    const incomingSubjects = Array.isArray(entry.subjects) ? entry.subjects : existing?.subjects || [];
    return {
      id,
      collegeId,
      name,
      academicYear: text(entry.academicYear || existing?.academicYear || "", { max: 40, field: "Academic year" }),
      subjects: incomingSubjects
        .map((subject) => normalizeSubject(subject, teacherIds))
        .filter(Boolean),
      updatedAt: now(),
    };
  });

  store.classes = store.classes.filter((record) => record.collegeId !== collegeId).concat(classRecords);
  const classIds = new Set(classRecords.map((record) => record.id));

  store.students = store.students.filter((record) => record.collegeId !== collegeId).concat(
    students
      .map((entry) => {
        const id = text(entry.id, { max: 60, required: true, field: "Student id" });
        const classId = slug(entry.classId || entry.className || "");
        if (!classIds.has(classId)) return null;
        return {
          id,
          collegeId,
          classId,
          name: text(entry.name, { max: 120, required: true, field: "Student name" }),
          enrollmentNo: text(entry.enrollmentNo || id, { max: 60, field: "Enrollment number" }),
          hallTicket: text(entry.hallTicket || `HT-${id}`, { max: 60, field: "Hall ticket number" }),
          updatedAt: now(),
        };
      })
      .filter(Boolean),
  );

  store.teachers = store.teachers.filter((record) => record.collegeId !== collegeId).concat(
    teachers.map((entry) => ({
      id: text(entry.id, { max: 60, required: true, field: "Teacher id" }),
      collegeId,
      name: text(entry.name, { max: 120, required: true, field: "Teacher name" }),
      classIds: (Array.isArray(entry.classIds) ? entry.classIds : []).map((classId) => slug(classId)),
      updatedAt: now(),
    })),
  );

  audit(collegeId, identity, "registry_synced", `${classRecords.length} classes, ${store.students.length} students, ${store.teachers.length} teachers`);
  await persist();
  return getRegistry(identity);
}

function normalizeSubject(subject, teacherIds) {
  const name = text(subject?.name, { max: 80, field: "Subject name" });
  if (!name) return null;
  const teacherId = subject.teacherId && teacherIds.has(String(subject.teacherId)) ? String(subject.teacherId) : "";
  const hasPractical = Boolean(subject.hasPractical);
  const cap = (value, fallback) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= 500 ? parsed : fallback;
  };
  return {
    id: slug(subject.id || name),
    name,
    code: text(subject.code || "", { max: 20, field: "Subject code" }),
    teacherId,
    theoryInternalMax: cap(subject.theoryInternalMax, 25),
    theoryExternalMax: cap(subject.theoryExternalMax, 75),
    practicalInternalMax: hasPractical ? cap(subject.practicalInternalMax, 25) : 0,
    practicalExternalMax: hasPractical ? cap(subject.practicalExternalMax, 25) : 0,
    hasPractical,
  };
}

export async function getRegistry(identity) {
  await ensureStore();
  const collegeId = identity.collegeId;
  const classes = store.classes.filter((record) => record.collegeId === collegeId);
  const students = store.students.filter((record) => record.collegeId === collegeId);
  const teachers = store.teachers.filter((record) => record.collegeId === collegeId);

  if (identity.role === "admin") {
    return { classes, students, teachers, visibleClassIds: classes.map((record) => record.id) };
  }
  if (identity.role === "teacher") {
    const visible = new Set();
    for (const klass of classes) {
      for (const subject of klass.subjects) {
        if (subject.teacherId === identity.userId) visible.add(klass.id);
      }
    }
    const visibleClassIds = [...visible];
    return {
      classes: classes
        .filter((klass) => visible.has(klass.id))
        .map((klass) => ({ ...klass, subjects: klass.subjects.filter((subject) => subject.teacherId === identity.userId) })),
      students: students.filter((student) => visible.has(student.classId)),
      teachers: teachers.filter((teacher) => teacher.id === identity.userId),
      visibleClassIds,
    };
  }
  const own = students.find((student) => student.id === identity.userId) || null;
  const classId = own?.classId || slug(identity.classIds?.[0] || "");
  return {
    classes: classes.filter((klass) => klass.id === classId),
    students: students.filter((student) => student.id === identity.userId),
    teachers: [],
    visibleClassIds: classId ? [classId] : [],
  };
}

export async function updateClassSubjects(identity, classId, body = {}) {
  await ensureStore();
  requireAdmin(identity);
  const klass = store.classes.find((record) => record.collegeId === identity.collegeId && record.id === slug(classId));
  if (!klass) throw new ResultError("That class does not exist.", 404);
  const teacherIds = new Set(store.teachers.filter((record) => record.collegeId === identity.collegeId).map((record) => record.id));
  const subjects = (Array.isArray(body.subjects) ? body.subjects : []).map((subject) => normalizeSubject(subject, teacherIds)).filter(Boolean);
  if (!subjects.length) throw new ResultError("Add at least one subject to the class.");
  const ids = new Set();
  for (const subject of subjects) {
    if (ids.has(subject.id)) throw new ResultError(`Two subjects share the id "${subject.id}". Use different subject names.`);
    ids.add(subject.id);
  }
  klass.subjects = subjects;
  klass.academicYear = text(body.academicYear ?? klass.academicYear, { max: 40, field: "Academic year" });
  klass.updatedAt = now();
  audit(identity.collegeId, identity, "class_subjects_updated", `${klass.name}: ${subjects.length} subjects`, null);
  await persist();
  return klass;
}

export async function updateStudentRecord(identity, studentId, body = {}) {
  await ensureStore();
  requireAdmin(identity);
  const student = store.students.find((record) => record.collegeId === identity.collegeId && record.id === studentId);
  if (!student) throw new ResultError("That student does not exist.", 404);
  if (body.enrollmentNo !== undefined) student.enrollmentNo = text(body.enrollmentNo, { max: 60, field: "Enrollment number" });
  if (body.hallTicket !== undefined) student.hallTicket = text(body.hallTicket, { max: 60, field: "Hall ticket number" });
  if (body.name !== undefined) student.name = text(body.name, { max: 120, required: true, field: "Student name" });
  student.updatedAt = now();
  audit(identity.collegeId, identity, "student_record_updated", `${student.name} (${student.enrollmentNo})`);
  await persist();
  return student;
}

/* ------------------------------------------------------------------ */
/* Exams                                                               */
/* ------------------------------------------------------------------ */

function requireAdmin(identity) {
  if (identity.role !== "admin") throw new ResultError("Only an administrator can do that.", 403);
}

function classRecord(collegeId, classId) {
  return store.classes.find((record) => record.collegeId === collegeId && record.id === slug(classId)) || null;
}

function examRecord(identity, examId) {
  const exam = store.exams.find((record) => record.collegeId === identity.collegeId && record.id === examId);
  if (!exam) throw new ResultError("That examination does not exist.", 404);
  return exam;
}

function examSubject(exam, subjectId) {
  return exam.subjects.find((subject) => subject.id === subjectId) || null;
}

function canReadExam(identity, exam) {
  if (identity.role === "admin") return true;
  if (identity.role === "teacher") return exam.subjects.some((subject) => subject.teacherId === identity.userId);
  const student = store.students.find((record) => record.collegeId === identity.collegeId && record.id === identity.userId);
  return Boolean(student && student.classId === exam.classId);
}

function canEnterMarks(identity, exam, subject) {
  if (identity.role === "admin") return true;
  if (identity.role === "teacher") return subject.teacherId === identity.userId;
  return false;
}

function stageEntry(exam, key) {
  if (!exam.stages) exam.stages = {};
  if (!exam.stages[key]) exam.stages[key] = { status: "pending", at: null };
  return exam.stages[key];
}

function markStage(exam, key, status = "done") {
  const stage = stageEntry(exam, key);
  stage.status = status;
  stage.at = now();
}

export function examSummary(exam) {
  const total = exam.subjects.reduce((sum, subject) => (
    sum + subject.theoryInternalMax + subject.theoryExternalMax + (subject.hasPractical ? subject.practicalInternalMax + subject.practicalExternalMax : 0)
  ), 0);
  const deadline = exam.completedAt ? new Date(new Date(exam.completedAt).getTime() + RESULT_WINDOW_DAYS * DAY_MS).toISOString() : null;
  const stages = STAGES.map(([key, label]) => ({
    key,
    label,
    status: exam.stages?.[key]?.status || "pending",
    at: exam.stages?.[key]?.at || null,
  }));
  const done = stages.filter((stage) => stage.status === "done").length;
  return {
    ...exam,
    subjectCount: exam.subjects.length,
    maxMarks: total,
    deadline,
    daysLeft: deadline ? Math.ceil((new Date(deadline).getTime() - Date.now()) / DAY_MS) : null,
    stages,
    progress: Math.round((done / stages.length) * 100),
  };
}

export async function listExams(identity) {
  await ensureStore();
  const exams = store.exams
    .filter((exam) => exam.collegeId === identity.collegeId && canReadExam(identity, exam))
    .map((exam) => {
      const summary = examSummary(exam);
      if (identity.role === "teacher") {
        summary.subjects = summary.subjects.filter((subject) => subject.teacherId === identity.userId);
      }
      if (identity.role === "student") {
        summary.subjects = [];
        summary.published = exam.status === "published";
      }
      return summary;
    })
    .sort((a, b) => (b.examDate || "").localeCompare(a.examDate || ""));
  return { exams };
}

export async function createExam(identity, body = {}) {
  await ensureStore();
  requireAdmin(identity);
  const classIds = Array.isArray(body.classIds) && body.classIds.length
    ? body.classIds.map((classId) => slug(classId))
    : [slug(body.classId || "")];
  const name = text(body.name, { max: 120, required: true, field: "Examination name" });
  const academicYear = text(body.academicYear || configFor(identity.collegeId).institution.academicYear, { max: 40, field: "Academic year" });
  const examDate = text(body.examDate || "", { max: 40, field: "Exam date" });
  const completedAt = body.completedAt ? new Date(body.completedAt).toISOString() : null;

  const created = [];
  for (const classId of classIds) {
    const klass = classRecord(identity.collegeId, classId);
    if (!klass) throw new ResultError(`Class "${classId}" is not in the register.`, 404);
    if (!klass.subjects.length) throw new ResultError(`${klass.name} has no subjects configured yet.`);
    const exam = {
      id: randomUUID(),
      collegeId: identity.collegeId,
      classId: klass.id,
      className: klass.name,
      name,
      academicYear,
      examDate,
      completedAt,
      status: "draft",
      subjects: structuredClone(klass.subjects),
      stages: {},
      createdAt: now(),
      updatedAt: now(),
      createdBy: identity.userId,
      verifiedAt: null,
      finalizedAt: null,
      generatedAt: null,
      publishedAt: null,
    };
    if (completedAt) markStage(exam, "exam_completed");
    store.exams.push(exam);
    audit(identity.collegeId, identity, "exam_created", `${name} · ${klass.name}`, exam.id);
    created.push(exam);
  }
  await persist();
  return { exams: created.map(examSummary) };
}

export async function updateExam(identity, examId, body = {}) {
  await ensureStore();
  requireAdmin(identity);
  const exam = examRecord(identity, examId);
  if (["finalized", "generated", "published"].includes(exam.status)) {
    throw new ResultError("Marks are locked. Request a correction before changing this examination.", 409);
  }
  if (body.name !== undefined) exam.name = text(body.name, { max: 120, required: true, field: "Examination name" });
  if (body.academicYear !== undefined) exam.academicYear = text(body.academicYear, { max: 40, field: "Academic year" });
  if (body.examDate !== undefined) exam.examDate = text(body.examDate, { max: 40, field: "Exam date" });
  if (body.completedAt !== undefined) {
    exam.completedAt = body.completedAt ? new Date(body.completedAt).toISOString() : null;
    if (exam.completedAt) markStage(exam, "exam_completed");
    else exam.stages.exam_completed = { status: "pending", at: null };
  }
  if (body.subjects !== undefined && identity.role === "admin") {
    const teacherIds = new Set(store.teachers.filter((record) => record.collegeId === identity.collegeId).map((record) => record.id));
    const subjects = (Array.isArray(body.subjects) ? body.subjects : []).map((subject) => normalizeSubject(subject, teacherIds)).filter(Boolean);
    if (!subjects.length) throw new ResultError("An examination needs at least one subject.");
    const used = new Set(store.marks.filter((mark) => mark.examId === exam.id).map((mark) => mark.subjectId));
    for (const subjectId of used) {
      if (!subjects.some((subject) => subject.id === subjectId)) {
        throw new ResultError("Marks already exist for a subject you are removing.", 409);
      }
    }
    exam.subjects = subjects;
  }
  exam.updatedAt = now();
  audit(identity.collegeId, identity, "exam_updated", `${exam.name} · ${exam.className}`, exam.id);
  await persist();
  return examSummary(exam);
}

export async function deleteExam(identity, examId) {
  await ensureStore();
  requireAdmin(identity);
  const exam = examRecord(identity, examId);
  if (!["draft", "marks_entry"].includes(exam.status)) {
    throw new ResultError("Only examinations without finalized marks can be deleted.", 409);
  }
  store.exams = store.exams.filter((record) => record.id !== exam.id);
  store.marks = store.marks.filter((record) => record.examId !== exam.id);
  audit(identity.collegeId, identity, "exam_deleted", `${exam.name} · ${exam.className}`);
  await persist();
  return { ok: true };
}

export async function getExam(identity, examId) {
  await ensureStore();
  const exam = examRecord(identity, examId);
  if (!canReadExam(identity, exam)) throw new ResultError("That examination is not assigned to you.", 403);
  const students = store.students.filter((record) => record.collegeId === identity.collegeId && record.classId === exam.classId);
  const marks = store.marks.filter((record) => record.examId === exam.id);
  const readiness = readinessFor(exam, students, marks);
  const subjects = identity.role === "teacher"
    ? exam.subjects.filter((subject) => subject.teacherId === identity.userId)
    : exam.subjects;
  return {
    exam: { ...examSummary(exam), subjects },
    students: identity.role === "admin" || identity.role === "teacher" ? students : [],
    readiness,
    corrections: store.corrections.filter((record) => record.examId === exam.id && record.collegeId === identity.collegeId),
    audit: identity.role === "admin"
      ? store.audit.filter((record) => record.examId === exam.id).slice(0, 80)
      : [],
  };
}

function readinessFor(exam, students, marks) {
  const missing = [];
  let filled = 0;
  const total = students.length * exam.subjects.length;
  for (const student of students) {
    for (const subject of exam.subjects) {
      const mark = marks.find((record) => record.studentId === student.id && record.subjectId === subject.id);
      if (!mark || (!mark.absent && mark.internal === null && mark.external === null
        && mark.practicalInternal === null && mark.practicalExternal === null)) {
        missing.push({ studentId: student.id, studentName: student.name, subjectId: subject.id, subjectName: subject.name });
      } else {
        filled += 1;
      }
    }
  }
  return {
    total,
    filled,
    missing,
    complete: total > 0 && missing.length === 0,
    percent: total ? Math.round((filled / total) * 100) : 0,
    students: students.length,
  };
}

/* ------------------------------------------------------------------ */
/* Marks                                                               */
/* ------------------------------------------------------------------ */

export async function getMarks(identity, examId) {
  await ensureStore();
  const exam = examRecord(identity, examId);
  if (!canReadExam(identity, exam)) throw new ResultError("That examination is not assigned to you.", 403);
  const students = store.students.filter((record) => record.collegeId === identity.collegeId && record.classId === exam.classId);
  const subjects = identity.role === "teacher"
    ? exam.subjects.filter((subject) => subject.teacherId === identity.userId)
    : exam.subjects;
  const marks = store.marks
    .filter((record) => record.examId === exam.id && subjects.some((subject) => subject.id === record.subjectId))
    .map((record) => ({ ...record }));
  return {
    exam: { ...examSummary(exam), subjects },
    students,
    marks,
    editable: canEditMarks(identity, exam),
  };
}

function canEditMarks(identity, exam) {
  if (identity.role === "admin") return ["draft", "marks_entry", "verified"].includes(exam.status);
  if (identity.role === "teacher") {
    if (!["draft", "marks_entry", "verified"].includes(exam.status)) return false;
    return exam.subjects.some((subject) => subject.teacherId === identity.userId);
  }
  return false;
}

export async function saveMarks(identity, examId, body = {}) {
  await ensureStore();
  const exam = examRecord(identity, examId);
  if (["finalized", "generated", "published"].includes(exam.status)) {
    throw new ResultError("Marks are finalized and locked. Ask the administrator for a correction.", 409);
  }
  const entries = Array.isArray(body.marks) ? body.marks : [];
  if (!entries.length) throw new ResultError("No marks were sent.");

  const students = store.students.filter((record) => record.collegeId === identity.collegeId && record.classId === exam.classId);
  const saved = [];
  for (const entry of entries) {
    const subject = examSubject(exam, entry.subjectId);
    if (!subject) throw new ResultError("Unknown subject in this examination.", 400);
    if (!canEnterMarks(identity, exam, subject)) {
      throw new ResultError(`You are not assigned to ${subject.name}.`, 403);
    }
    const student = students.find((record) => record.id === entry.studentId);
    if (!student) throw new ResultError("That student is not in this class.", 400);

    const absent = Boolean(entry.absent);
    const internal = absent ? 0 : numberIn(entry.internal, subject.theoryInternalMax, `${subject.name} internal marks`);
    const external = absent ? 0 : numberIn(entry.external, subject.theoryExternalMax, `${subject.name} external marks`);
    const practicalInternal = absent || !subject.hasPractical ? 0 : numberIn(entry.practicalInternal, subject.practicalInternalMax, `${subject.name} practical internal marks`);
    const practicalExternal = absent || !subject.hasPractical ? 0 : numberIn(entry.practicalExternal, subject.practicalExternalMax, `${subject.name} practical external marks`);

    let mark = store.marks.find((record) => record.examId === exam.id && record.subjectId === subject.id && record.studentId === student.id);
    if (!mark) {
      mark = {
        id: randomUUID(),
        collegeId: identity.collegeId,
        examId: exam.id,
        classId: exam.classId,
        subjectId: subject.id,
        studentId: student.id,
        createdAt: now(),
      };
      store.marks.push(mark);
    }
    mark.internal = internal;
    mark.external = external;
    mark.practicalInternal = practicalInternal;
    mark.practicalExternal = practicalExternal;
    mark.absent = absent;
    mark.updatedAt = now();
    mark.updatedBy = identity.userId;
    mark.updatedByName = identity.name;
    saved.push(mark);
  }

  if (exam.status === "draft") exam.status = "marks_entry";
  exam.updatedAt = now();
  const bySubject = [...new Set(saved.map((mark) => mark.subjectId))]
    .map((subjectId) => examSubject(exam, subjectId)?.name || subjectId)
    .join(", ");
  audit(identity.collegeId, identity, "marks_saved", `${saved.length} marks · ${bySubject}`, exam.id);
  await persist();
  return { saved: saved.length, exam: examSummary(exam) };
}

export async function verifyExam(identity, examId) {
  await ensureStore();
  requireAdmin(identity);
  const exam = examRecord(identity, examId);
  if (!["marks_entry", "verified"].includes(exam.status)) {
    throw new ResultError("Marks must be entered before verification.", 409);
  }
  const students = store.students.filter((record) => record.collegeId === identity.collegeId && record.classId === exam.classId);
  const marks = store.marks.filter((record) => record.examId === exam.id);
  const readiness = readinessFor(exam, students, marks);
  if (!readiness.complete) {
    throw new ResultError(`${readiness.missing.length} mark entries are still missing.`);
  }
  exam.status = "verified";
  exam.verifiedAt = now();
  exam.verifiedBy = identity.userId;
  exam.verifiedByName = identity.name;
  markStage(exam, "marks_entry");
  markStage(exam, "verification");
  exam.updatedAt = now();
  audit(identity.collegeId, identity, "marks_verified", `${readiness.total} marks verified for ${exam.className}`, exam.id);
  await persist();
  return examSummary(exam);
}

export async function finalizeExam(identity, examId) {
  await ensureStore();
  requireAdmin(identity);
  const exam = examRecord(identity, examId);
  if (exam.status !== "verified") throw new ResultError("Verify the marks before finalizing.", 409);
  exam.status = "finalized";
  exam.finalizedAt = now();
  exam.finalizedBy = identity.userId;
  exam.finalizedByName = identity.name;
  markStage(exam, "finalization");
  exam.updatedAt = now();
  audit(identity.collegeId, identity, "marks_finalized", `Marks locked for ${exam.className}`, exam.id);
  await persist();
  return examSummary(exam);
}

/* ------------------------------------------------------------------ */
/* Results, ledger and analysis                                        */
/* ------------------------------------------------------------------ */

function subjectScore(subject, mark, grading) {
  const absent = Boolean(mark?.absent);
  const internal = absent ? 0 : Number(mark?.internal ?? 0);
  const external = absent ? 0 : Number(mark?.external ?? 0);
  const practicalInternal = absent || !subject.hasPractical ? 0 : Number(mark?.practicalInternal ?? 0);
  const practicalExternal = absent || !subject.hasPractical ? 0 : Number(mark?.practicalExternal ?? 0);
  const theoryMax = subject.theoryInternalMax + subject.theoryExternalMax;
  const practicalMax = subject.hasPractical ? subject.practicalInternalMax + subject.practicalExternalMax : 0;
  const theoryTotal = internal + external;
  const practicalTotal = practicalInternal + practicalExternal;
  const total = theoryTotal + practicalTotal;
  const max = theoryMax + practicalMax;
  const percent = max ? (total / max) * 100 : 0;
  const passLine = (max * grading.passPercent) / 100;
  const theoryLine = (theoryMax * grading.passPercent) / 100;
  const passed = !absent && total >= passLine && (!grading.requireTheoryPass || theoryTotal >= theoryLine);
  return {
    subjectId: subject.id,
    name: subject.name,
    code: subject.code,
    teacherId: subject.teacherId,
    hasPractical: subject.hasPractical,
    internal,
    external,
    practicalInternal,
    practicalExternal,
    theoryTotal: round(theoryTotal),
    practicalTotal: round(practicalTotal),
    total: round(total),
    max: round(max),
    theoryMax: round(theoryMax),
    practicalMax: round(practicalMax),
    percent: round(percent),
    absent,
    passed,
    distinction: !absent && percent >= grading.distinctionPercent,
  };
}

function divisionFor(percentage, failed, grading) {
  if (failed) return "Fail";
  if (percentage >= grading.distinctionPercent) return "Distinction";
  if (percentage >= grading.firstClassPercent) return "First Class";
  if (percentage >= grading.secondClassPercent) return "Second Class";
  if (percentage >= grading.thirdClassPercent) return "Third Class";
  return "Pass";
}

function gradeFor(percentage, failed, grading) {
  if (failed) return { grade: "F", label: "Fail" };
  const scale = [...grading.gradeScale].sort((a, b) => b.min - a.min);
  return scale.find((entry) => percentage >= entry.min) || scale[scale.length - 1];
}

function buildStudentResults(exam, students, marks, grading, config) {
  return students
    .map((student) => {
      const subjects = exam.subjects.map((subject) => (
        subjectScore(subject, marks.find((mark) => mark.studentId === student.id && mark.subjectId === subject.id), grading)
      ));
      const total = round(subjects.reduce((sum, subject) => sum + subject.total, 0));
      const maxTotal = round(subjects.reduce((sum, subject) => sum + subject.max, 0));
      const percentage = maxTotal ? round((total / maxTotal) * 100) : 0;
      const appeared = subjects.some((subject) => !subject.absent);
      const backlogs = subjects.filter((subject) => !subject.passed && !subject.absent).map((subject) => subject.subjectId);
      const absentSubjects = subjects.filter((subject) => subject.absent).map((subject) => subject.subjectId);
      const failed = appeared && (backlogs.length > grading.maxBacklogsForPass || absentSubjects.length > 0);
      const division = appeared ? divisionFor(percentage, failed, grading) : "Absent";
      const { grade, label } = gradeFor(percentage, failed, grading);
      return {
        collegeId: exam.collegeId,
        examId: exam.id,
        classId: exam.classId,
        className: exam.className,
        studentId: student.id,
        studentName: student.name,
        enrollmentNo: student.enrollmentNo,
        hallTicket: student.hallTicket,
        academicYear: exam.academicYear || config?.institution?.academicYear || "",
        examName: exam.name,
        institution: config?.institution || {},
        subjects,
        total,
        maxTotal,
        percentage,
        resultStatus: appeared ? (failed ? "FAIL" : "PASS") : "ABSENT",
        division,
        grade,
        gradeLabel: label,
        backlogs,
        backlogSubjects: subjects.filter((subject) => backlogs.includes(subject.subjectId)).map((subject) => subject.name),
        absentSubjects,
        appeared,
        generatedAt: now(),
      };
    })
    .sort((a, b) => a.studentName.localeCompare(b.studentName));
}

function buildAnalysis(results, exam, grading) {
  const appeared = results.filter((result) => result.appeared);
  const passed = appeared.filter((result) => result.resultStatus === "PASS");
  const failed = appeared.filter((result) => result.resultStatus === "FAIL");
  const divisionCount = (name) => results.filter((result) => result.division === name).length;
  const overall = {
    totalStudents: results.length,
    appeared: appeared.length,
    passed: passed.length,
    failed: failed.length,
    absent: results.length - appeared.length,
    distinction: divisionCount("Distinction"),
    firstClass: divisionCount("First Class"),
    secondClass: divisionCount("Second Class"),
    thirdClass: divisionCount("Third Class"),
    withBacklogs: results.filter((result) => result.backlogs.length > 0).length,
    passPercentage: appeared.length ? round((passed.length / appeared.length) * 100) : 0,
    resultPercentage: results.length ? round((passed.length / results.length) * 100) : 0,
    highestPercentage: appeared.length ? round(Math.max(...appeared.map((result) => result.percentage))) : 0,
    lowestPercentage: appeared.length ? round(Math.min(...appeared.map((result) => result.percentage))) : 0,
    averagePercentage: appeared.length ? round(appeared.reduce((sum, result) => sum + result.percentage, 0) / appeared.length) : 0,
    totalMaxMarks: exam.subjects.reduce((sum, subject) => (
      sum + subject.theoryInternalMax + subject.theoryExternalMax + (subject.hasPractical ? subject.practicalInternalMax + subject.practicalExternalMax : 0)
    ), 0),
  };

  const subjects = exam.subjects.map((subject) => {
    const rows = results
      .map((result) => ({ result, score: result.subjects.find((entry) => entry.subjectId === subject.id) }))
      .filter((row) => row.score && !row.score.absent);
    const totals = rows.map((row) => row.score.total);
    const passedRows = rows.filter((row) => row.score.passed);
    return {
      subjectId: subject.id,
      name: subject.name,
      code: subject.code,
      teacherId: subject.teacherId,
      teacherName: store.teachers.find((teacher) => teacher.collegeId === exam.collegeId && teacher.id === subject.teacherId)?.name || "Unassigned",
      max: subject.theoryInternalMax + subject.theoryExternalMax + (subject.hasPractical ? subject.practicalInternalMax + subject.practicalExternalMax : 0),
      appeared: rows.length,
      passed: passedRows.length,
      failed: rows.length - passedRows.length,
      absent: results.length - rows.length,
      highest: totals.length ? round(Math.max(...totals)) : 0,
      lowest: totals.length ? round(Math.min(...totals)) : 0,
      average: totals.length ? round(totals.reduce((sum, value) => sum + value, 0) / totals.length) : 0,
      passPercentage: rows.length ? round((passedRows.length / rows.length) * 100) : 0,
      distinctionCount: rows.filter((row) => row.score.distinction).length,
      distinctionPercent: grading.distinctionPercent,
      toppers: rows
        .slice()
        .sort((a, b) => b.score.total - a.score.total)
        .slice(0, 3)
        .map((row) => ({ studentId: row.result.studentId, studentName: row.result.studentName, total: row.score.total })),
    };
  });

  return { overall, subjects, generatedAt: now() };
}

export async function generateResults(identity, examId) {
  await ensureStore();
  requireAdmin(identity);
  const exam = examRecord(identity, examId);
  if (exam.status !== "finalized") {
    throw new ResultError("Finalize the marks before generating results.", 409);
  }
  const config = configFor(identity.collegeId);
  const students = store.students.filter((record) => record.collegeId === identity.collegeId && record.classId === exam.classId);
  if (!students.length) throw new ResultError("This class has no students in the register.");
  const marks = store.marks.filter((record) => record.examId === exam.id);

  const results = buildStudentResults(exam, students, marks, config.grading, config);
  const analysis = buildAnalysis(results, exam, config.grading);

  store.results = store.results.filter((record) => record.examId !== exam.id).concat(results);
  store.analysis = store.analysis.filter((record) => record.examId !== exam.id).concat([{
    id: randomUUID(),
    collegeId: identity.collegeId,
    examId: exam.id,
    classId: exam.classId,
    className: exam.className,
    ...analysis,
  }]);

  exam.status = "generated";
  exam.generatedAt = now();
  markStage(exam, "results");
  markStage(exam, "ledger");
  markStage(exam, "class_analysis");
  markStage(exam, "subject_analysis");
  markStage(exam, "teacher_distribution");
  exam.updatedAt = now();
  audit(identity.collegeId, identity, "results_generated", `${results.length} student results, ledger and analysis for ${exam.className}`, exam.id);
  await persist();
  return { exam: examSummary(exam), results, analysis: { ...analysis, className: exam.className } };
}

export async function publishResults(identity, examId) {
  await ensureStore();
  requireAdmin(identity);
  const exam = examRecord(identity, examId);
  if (exam.status !== "generated") throw new ResultError("Generate the results before publishing.", 409);
  exam.status = "published";
  exam.publishedAt = now();
  exam.publishedBy = identity.name;
  markStage(exam, "publication");
  exam.updatedAt = now();
  audit(identity.collegeId, identity, "results_published", `Results published for ${exam.className}`, exam.id);
  await persist();
  return examSummary(exam);
}

function resultsFor(exam) {
  return store.results.filter((record) => record.examId === exam.id);
}

function analysisFor(exam) {
  return store.analysis.find((record) => record.examId === exam.id) || null;
}

export async function getResults(identity, examId) {
  await ensureStore();
  const exam = examRecord(identity, examId);
  if (!canReadExam(identity, exam)) throw new ResultError("That examination is not assigned to you.", 403);
  if (exam.status !== "published" && exam.status !== "generated") {
    throw new ResultError("Results are not generated yet.", 409);
  }
  const results = resultsFor(exam);
  if (identity.role === "student") {
    if (exam.status !== "published") throw new ResultError("Results are not published yet.", 403);
    const own = results.filter((result) => result.studentId === identity.userId);
    return { results: own, exam: examSummary(exam), analysis: null };
  }
  if (identity.role === "teacher") {
    const ownSubjectIds = exam.subjects.filter((subject) => subject.teacherId === identity.userId).map((subject) => subject.id);
    return {
      exam: examSummary(exam),
      results: results.map((result) => ({
        ...result,
        subjects: result.subjects.filter((subject) => ownSubjectIds.includes(subject.subjectId)),
      })),
      analysis: null,
    };
  }
  return { exam: examSummary(exam), results, analysis: analysisFor(exam) };
}

export async function getLedger(identity, examId) {
  await ensureStore();
  const exam = examRecord(identity, examId);
  if (!canReadExam(identity, exam)) throw new ResultError("That examination is not assigned to you.", 403);
  if (!["generated", "published"].includes(exam.status)) throw new ResultError("Generate the results first.", 409);
  const results = resultsFor(exam);
  const ownSubjectIds = identity.role === "teacher"
    ? exam.subjects.filter((subject) => subject.teacherId === identity.userId).map((subject) => subject.id)
    : null;
  const subjects = ownSubjectIds
    ? exam.subjects.filter((subject) => ownSubjectIds.includes(subject.id))
    : exam.subjects;
  const rows = results.map((result, index) => {
    const scores = result.subjects.filter((subject) => subjects.some((entry) => entry.id === subject.subjectId));
    const total = round(scores.reduce((sum, subject) => sum + subject.total, 0));
    const max = round(scores.reduce((sum, subject) => sum + subject.max, 0));
    return {
      serial: index + 1,
      studentId: result.studentId,
      studentName: result.studentName,
      enrollmentNo: result.enrollmentNo,
      hallTicket: result.hallTicket,
      subjects: scores,
      total,
      max,
      percentage: max ? round((total / max) * 100) : 0,
      resultStatus: ownSubjectIds
        ? (scores.some((subject) => !subject.passed) ? "FAIL" : "PASS")
        : result.resultStatus,
      division: result.division,
      grade: result.grade,
      backlogs: ownSubjectIds
        ? scores.filter((subject) => !subject.passed).map((subject) => subject.name)
        : result.backlogSubjects,
    };
  });
  return {
    exam: { ...examSummary(exam), subjects },
    rows,
    scopedToSubject: Boolean(ownSubjectIds),
  };
}

export async function getAnalysis(identity, examId) {
  await ensureStore();
  const exam = examRecord(identity, examId);
  if (!canReadExam(identity, exam)) throw new ResultError("That examination is not assigned to you.", 403);
  const analysis = analysisFor(exam);
  if (!analysis) throw new ResultError("Generate the results to see the analysis.", 409);
  if (identity.role === "teacher") {
    const own = exam.subjects.filter((subject) => subject.teacherId === identity.userId).map((subject) => subject.id);
    return { analysis: { ...analysis, subjects: analysis.subjects.filter((subject) => own.includes(subject.subjectId)) }, exam: examSummary(exam) };
  }
  return { analysis, exam: examSummary(exam) };
}

export async function getTeacherReports(identity) {
  await ensureStore();
  if (identity.role !== "teacher") throw new ResultError("Teacher reports are only available to teachers.", 403);
  const reports = [];
  for (const exam of store.exams) {
    if (exam.collegeId !== identity.collegeId) continue;
    if (!["generated", "published"].includes(exam.status)) continue;
    const analysis = analysisFor(exam);
    if (!analysis) continue;
    const subjects = exam.subjects.filter((subject) => subject.teacherId === identity.userId);
    if (!subjects.length) continue;
    const results = resultsFor(exam);
    for (const subject of subjects) {
      const subjectAnalysis = analysis.subjects.find((entry) => entry.subjectId === subject.id);
      if (!subjectAnalysis) continue;
      reports.push({
        examId: exam.id,
        examName: exam.name,
        examDate: exam.examDate,
        academicYear: exam.academicYear,
        classId: exam.classId,
        className: exam.className,
        published: exam.status === "published",
        subject: { id: subject.id, name: subject.name, code: subject.code },
        analysis: subjectAnalysis,
        students: results.map((result) => {
          const score = result.subjects.find((entry) => entry.subjectId === subject.id);
          return {
            studentId: result.studentId,
            studentName: result.studentName,
            enrollmentNo: result.enrollmentNo,
            hallTicket: result.hallTicket,
            ...score,
          };
        }).sort((a, b) => b.total - a.total),
      });
    }
  }
  return { reports };
}

export async function getStudentResults(identity) {
  await ensureStore();
  if (identity.role !== "student") throw new ResultError("Student results are only available to students.", 403);
  const results = store.results
    .filter((record) => record.collegeId === identity.collegeId && record.studentId === identity.userId)
    .map((record) => {
      const exam = store.exams.find((entry) => entry.id === record.examId);
      return { ...record, published: exam?.status === "published", publishedAt: exam?.publishedAt || null };
    })
    .filter((record) => record.published)
    .sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
  return { results };
}

/* ------------------------------------------------------------------ */
/* Corrections and audit                                               */
/* ------------------------------------------------------------------ */

export async function requestCorrection(identity, examId, body = {}) {
  await ensureStore();
  const exam = examRecord(identity, examId);
  if (!canReadExam(identity, exam)) throw new ResultError("That examination is not assigned to you.", 403);
  const subject = examSubject(exam, slug(body.subjectId));
  if (!subject) throw new ResultError("Choose the subject that needs a correction.");
  if (identity.role === "teacher" && subject.teacherId !== identity.userId) {
    throw new ResultError("You can only request corrections for your own subject.", 403);
  }
  const reason = text(body.reason, { max: 600, required: true, field: "Reason" });
  const correction = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    examId: exam.id,
    classId: exam.classId,
    subjectId: subject.id,
    subjectName: subject.name,
    reason,
    status: "pending",
    requestedBy: identity.userId,
    requestedByName: identity.name,
    requestedByRole: identity.role,
    createdAt: now(),
    decidedBy: null,
    decidedAt: null,
    decisionNote: "",
  };
  store.corrections.unshift(correction);
  audit(identity.collegeId, identity, "correction_requested", `${subject.name}: ${reason}`, exam.id);
  await persist();
  return correction;
}

export async function decideCorrection(identity, examId, correctionId, body = {}) {
  await ensureStore();
  requireAdmin(identity);
  const exam = examRecord(identity, examId);
  const correction = store.corrections.find((record) => record.id === correctionId && record.examId === exam.id);
  if (!correction) throw new ResultError("That correction request does not exist.", 404);
  if (correction.status !== "pending") throw new ResultError("This request has already been decided.", 409);
  const decision = body.decision === "approve" ? "approved" : "rejected";
  correction.status = decision;
  correction.decidedBy = identity.userId;
  correction.decidedByName = identity.name;
  correction.decidedAt = now();
  correction.decisionNote = text(body.note || "", { max: 400, field: "Decision note" });

  if (decision === "approved") {
    if (["finalized", "generated", "published"].includes(exam.status)) {
      exam.status = "verified";
      exam.unlockedSubjects = [...new Set([...(exam.unlockedSubjects || []), correction.subjectId])];
      exam.finalizedAt = null;
      exam.generatedAt = null;
      exam.publishedAt = null;
      exam.stages.results = { status: "pending", at: null };
      exam.stages.ledger = { status: "pending", at: null };
      exam.stages.class_analysis = { status: "pending", at: null };
      exam.stages.subject_analysis = { status: "pending", at: null };
      exam.stages.teacher_distribution = { status: "pending", at: null };
      exam.stages.publication = { status: "pending", at: null };
      store.results = store.results.filter((record) => record.examId !== exam.id);
      store.analysis = store.analysis.filter((record) => record.examId !== exam.id);
      exam.updatedAt = now();
    }
  }
  audit(identity.collegeId, identity, `correction_${decision}`, `${correction.subjectName}: ${correction.reason}`, exam.id);
  await persist();
  return { correction, exam: examSummary(exam) };
}

export async function getAudit(identity, examId = "") {
  await ensureStore();
  if (identity.role !== "admin") throw new ResultError("The audit trail is only available to administrators.", 403);
  const entries = store.audit
    .filter((record) => record.collegeId === identity.collegeId && (!examId || record.examId === examId))
    .slice(0, 300);
  return { audit: entries };
}

export async function getOverview(identity) {
  await ensureStore();
  if (identity.role === "teacher") {
    const { reports } = await getTeacherReports(identity);
    const classes = [...new Set(reports.map((report) => report.className))];
    return { role: "teacher", reports: reports.length, classes, subjects: reports.length };
  }
  if (identity.role === "student") {
    const { results } = await getStudentResults(identity);
    return { role: "student", published: results.length };
  }
  const exams = store.exams.filter((exam) => exam.collegeId === identity.collegeId);
  const classes = store.classes.filter((record) => record.collegeId === identity.collegeId);
  return {
    role: "admin",
    classes: classes.length,
    students: store.students.filter((record) => record.collegeId === identity.collegeId).length,
    teachers: store.teachers.filter((record) => record.collegeId === identity.collegeId).length,
    exams: exams.length,
    pendingVerification: exams.filter((exam) => ["marks_entry", "verified"].includes(exam.status)).length,
    published: exams.filter((exam) => exam.status === "published").length,
    overdue: exams.filter((exam) => {
      const summary = examSummary(exam);
      return summary.daysLeft !== null && summary.daysLeft < 0 && exam.status !== "published";
    }).length,
  };
}

// Integration surface for the examination office module. It shares this store
// instead of keeping a second copy of classes, exams, and students.
export async function storeHandle() {
  await ensureStore();
  return store;
}

export function persistStore() {
  return persist();
}

export function recordAudit(collegeId, identity, action, detail, examId = null) {
  audit(collegeId, identity, action, detail, examId);
}

export function classSlug(name) {
  return slug(name);
}

export function examFor(identity, examId) {
  return examRecord(identity, examId);
}

export function classFor(collegeId, classId) {
  return classRecord(collegeId, classId);
}

export function canRead(identity, exam) {
  return canReadExam(identity, exam);
}

export function subjectSummary(subject) {
  return {
    id: subject.id,
    name: subject.name,
    code: subject.code || "",
    teacherId: subject.teacherId || "",
    teacherName: subject.teacherName || "",
    hasPractical: Boolean(subject.hasPractical),
    theoryInternalMax: subject.theoryInternalMax,
    theoryExternalMax: subject.theoryExternalMax,
    practicalInternalMax: subject.practicalInternalMax,
    practicalExternalMax: subject.practicalExternalMax,
  };
}
