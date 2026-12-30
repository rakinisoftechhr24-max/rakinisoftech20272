import { randomUUID } from "node:crypto";
import {
  ResultError,
  canRead,
  classFor,
  classSlug,
  createExam,
  deleteExam,
  examFor,
  getConfig,
  persistStore,
  recordAudit,
  storeHandle,
} from "./examResults.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const HALL_TICKET_DELAY_DAYS = 10;
const MIN_THEORY_GAP_DAYS = 10;
const PREFERRED_THEORY_GAP_DAYS = 15;
const EXAM_TYPES = ["theory", "practical", "both"];

const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);

function dateOnly(value) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS);
}

function weekday(date) {
  return new Date(`${date}T00:00:00.000Z`).getUTCDay();
}

function money(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw new ResultError("The examination fee must be zero or more.", 400);
  return Math.round(parsed * 100) / 100;
}

function clock(value, fallback) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || "").trim());
  return match ? match[0] : fallback;
}

function minutes(value) {
  const [hour, minute] = String(value || "00:00").split(":").map(Number);
  return hour * 60 + minute;
}

function requireAdmin(identity) {
  if (identity.role !== "admin") throw new ResultError("Only an administrator can do that.", 403);
}

function requireStudent(identity) {
  if (identity.role !== "student") throw new ResultError("Only a student can submit an examination form.", 403);
}

function classNameOf(store, collegeId, classId) {
  return classFor(collegeId, classId)?.name || classId;
}

function currentStudent(store, identity) {
  const student = store.students.find((record) => record.collegeId === identity.collegeId && record.id === identity.userId);
  if (!student) throw new ResultError("Your student record is not registered for examinations yet.", 403);
  return { ...student, className: classNameOf(store, identity.collegeId, student.classId) };
}

function formRecord(store, identity, formId) {
  const form = store.forms.find((record) => record.collegeId === identity.collegeId && record.id === formId);
  if (!form) throw new ResultError("That examination form does not exist.", 404);
  return form;
}

function formForExam(store, examId) {
  return store.forms.find((form) => Object.values(form.examIds || {}).includes(examId)) || null;
}

function formState(form, reference = today()) {
  if (form.status === "draft") return "draft";
  if (!form.opensAt || !form.closesAt) return "scheduled";
  if (reference < form.opensAt) return "scheduled";
  if (reference > form.closesAt) return "closed";
  return "open";
}

function hallTicketDueDate(form) {
  return form.closesAt ? addDays(form.closesAt, HALL_TICKET_DELAY_DAYS) : "";
}

function classCode(className) {
  const compact = String(className || "CLASS").toUpperCase().replace(/[^A-Z0-9]+/g, "");
  return compact.slice(0, 10) || "CLASS";
}

function examSubjects(exam) {
  return exam.subjects.map((subject) => ({
    id: subject.id,
    name: subject.name,
    code: subject.code || "",
    hasPractical: Boolean(subject.hasPractical),
    theoryInternalMax: subject.theoryInternalMax,
    theoryExternalMax: subject.theoryExternalMax,
    practicalInternalMax: subject.practicalInternalMax,
    practicalExternalMax: subject.practicalExternalMax,
  }));
}

function examStudents(store, identity, exam) {
  return store.students.filter((record) => record.collegeId === identity.collegeId && record.classId === exam.classId);
}

function applicationsFor(store, collegeId, formId) {
  return store.applications.filter((record) => record.collegeId === collegeId && record.formId === formId);
}

function holidaysFor(store, collegeId) {
  return store.holidays
    .filter((record) => record.collegeId === collegeId)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function isBlockedDate(store, collegeId, date, skipSundays) {
  if (store.holidays.some((record) => record.collegeId === collegeId && record.date === date)) return true;
  return Boolean(skipSundays) && weekday(date) === 0;
}

function nextFreeDate(store, collegeId, startDate, skipSundays, from = startDate) {
  let cursor = from;
  for (let guard = 0; guard < 400; guard += 1) {
    if (!isBlockedDate(store, collegeId, cursor, skipSundays)) return cursor;
    cursor = addDays(cursor, 1);
  }
  throw new ResultError("No free examination date was found in the next year. Check the configured holidays.", 400);
}

function counterFor(store, collegeId, key) {
  let counter = store.counters.find((record) => record.collegeId === collegeId && record.key === key);
  if (!counter) {
    counter = { id: randomUUID(), collegeId, key, value: 0 };
    store.counters.push(counter);
  }
  return counter;
}

function nextHallTicketNumber(store, collegeId, exam) {
  const klass = classFor(collegeId, exam.classId);
  const counter = counterFor(store, collegeId, `hall:${exam.classId}`);
  if (!counter.value) {
    counter.value = store.hallTickets
      .filter((ticket) => ticket.collegeId === collegeId && ticket.classId === exam.classId)
      .reduce((max, ticket) => Math.max(max, Number(String(ticket.number).split("-").pop()) || 0), 0);
  }
  counter.value += 1;
  return `HT-${classCode(klass?.name || exam.className)}-${String(counter.value).padStart(3, "0")}`;
}

function notificationFor(store, form, student) {
  return store.notifications.find((record) => (
    record.collegeId === form.collegeId && record.formId === form.id && record.studentId === student.id
  )) || null;
}

function ensureNotifications(store, form) {
  let created = 0;
  for (const classId of form.classIds) {
    const students = store.students.filter((record) => record.collegeId === form.collegeId && record.classId === classId);
    for (const student of students) {
      if (notificationFor(store, form, student)) continue;
      store.notifications.push({
        id: randomUUID(),
        collegeId: form.collegeId,
        formId: form.id,
        classId,
        studentId: student.id,
        title: `${form.name} examination form is open`,
        body: `Submit your examination form by ${form.closesAt}. Examination fee ₹${form.fee}.`,
        createdAt: now(),
        readAt: null,
      });
      created += 1;
    }
  }
  return created;
}

function eligibleApplications(store, collegeId, examId) {
  return store.applications.filter((record) => (
    record.collegeId === collegeId
    && record.examId === examId
    && record.status === "approved"
    && record.payment?.status === "paid"
  ));
}

function issueTickets(store, identity, exam, form) {
  const applications = eligibleApplications(store, identity.collegeId, exam.id);
  const issued = [];
  for (const application of applications) {
    const existing = store.hallTickets.find((ticket) => ticket.applicationId === application.id);
    if (existing) {
      issued.push(existing);
      continue;
    }
    const ticket = {
      id: randomUUID(),
      collegeId: identity.collegeId,
      applicationId: application.id,
      formId: form?.id || null,
      examId: exam.id,
      classId: exam.classId,
      className: exam.className,
      studentId: application.studentId,
      studentName: application.studentName,
      enrollmentNo: application.enrollmentNo,
      number: nextHallTicketNumber(store, identity.collegeId, exam),
      academicYear: exam.academicYear,
      issuedAt: now(),
      issuedBy: identity.name,
    };
    store.hallTickets.push(ticket);
    application.hallTicketNumber = ticket.number;
    issued.push(ticket);
  }
  return issued;
}

async function sweep(collegeId) {
  const store = await storeHandle();
  let changed = 0;
  for (const form of store.forms.filter((record) => record.collegeId === collegeId)) {
    const state = formState(form);
    if (state === "open") changed += ensureNotifications(store, form);
    if (state === "closed" && form.autoHallTickets !== false && today() >= hallTicketDueDate(form)) {
      for (const examId of Object.values(form.examIds || {})) {
        const exam = store.exams.find((record) => record.id === examId);
        if (!exam) continue;
        const before = store.hallTickets.length;
        issueTickets(store, { collegeId, name: "Automation", userId: "system", role: "system" }, exam, form);
        if (store.hallTickets.length !== before) {
          recordAudit(
            collegeId,
            { userId: "system", name: "Automation", role: "system" },
            "hall_tickets_auto_generated",
            `${exam.className}: ${store.hallTickets.length - before} hall tickets issued automatically`,
            exam.id,
          );
          changed += 1;
        }
      }
    }
  }
  if (changed) await persistStore();
}

function applicationView(application) {
  return { ...application, locked: application.status !== "correction" };
}

export async function getExamOfficeOverview(identity) {
  const store = await storeHandle();
  requireAdmin(identity);
  await sweep(identity.collegeId);
  const collegeId = identity.collegeId;
  const forms = store.forms.filter((record) => record.collegeId === collegeId);
  const applications = store.applications.filter((record) => record.collegeId === collegeId);
  const tickets = store.hallTickets.filter((record) => record.collegeId === collegeId);
  const config = await getConfig(identity);
  const nextDue = forms
    .map((form) => ({ form, due: hallTicketDueDate(form) }))
    .filter((entry) => entry.due && !store.hallTickets.some((ticket) => ticket.formId === entry.form.id))
    .sort((a, b) => a.due.localeCompare(b.due))[0] || null;
  return {
    counts: {
      forms: forms.length,
      openForms: forms.filter((form) => formState(form) === "open").length,
      scheduledForms: forms.filter((form) => formState(form) === "scheduled").length,
      closedForms: forms.filter((form) => formState(form) === "closed").length,
      applications: applications.length,
      submitted: applications.filter((record) => record.status === "submitted").length,
      approved: applications.filter((record) => record.status === "approved").length,
      rejected: applications.filter((record) => record.status === "rejected").length,
      hallTickets: tickets.length,
      holidays: holidaysFor(store, collegeId).length,
      publishedTimetables: store.timetables.filter((record) => record.collegeId === collegeId && record.published).length,
    },
    fees: {
      collected: applications.filter((record) => record.payment?.status === "paid").reduce((sum, record) => sum + Number(record.fee || 0), 0),
      pending: applications.filter((record) => record.payment?.status !== "paid").reduce((sum, record) => sum + Number(record.fee || 0), 0),
    },
    nextHallTicket: nextDue ? { formId: nextDue.form.id, formName: nextDue.form.name, due: nextDue.due } : null,
    institution: config.institution || null,
  };
}

export async function listHolidays(identity) {
  const store = await storeHandle();
  return { holidays: holidaysFor(store, identity.collegeId) };
}

export async function addHoliday(identity, body = {}) {
  const store = await storeHandle();
  requireAdmin(identity);
  const date = dateOnly(body.date);
  if (!date) throw new ResultError("Choose a holiday date.", 400);
  const name = String(body.name || "").trim();
  if (!name) throw new ResultError("Name the holiday.", 400);
  if (store.holidays.some((record) => record.collegeId === identity.collegeId && record.date === date)) {
    throw new ResultError("That date is already a holiday.", 409);
  }
  const holiday = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    date,
    name: name.slice(0, 80),
    type: ["public", "institution"].includes(body.type) ? body.type : "institution",
    createdAt: now(),
  };
  store.holidays.push(holiday);
  recordAudit(identity.collegeId, identity, "holiday_added", `${holiday.name} on ${holiday.date}`);
  await persistStore();
  return { holiday };
}

export async function removeHoliday(identity, holidayId) {
  const store = await storeHandle();
  requireAdmin(identity);
  const holiday = store.holidays.find((record) => record.collegeId === identity.collegeId && record.id === holidayId);
  if (!holiday) throw new ResultError("That holiday does not exist.", 404);
  store.holidays = store.holidays.filter((record) => record.id !== holidayId);
  recordAudit(identity.collegeId, identity, "holiday_removed", `${holiday.name} on ${holiday.date}`);
  await persistStore();
  return { ok: true };
}

export async function listForms(identity) {
  const store = await storeHandle();
  requireAdmin(identity);
  await sweep(identity.collegeId);
  const forms = store.forms
    .filter((record) => record.collegeId === identity.collegeId)
    .sort((a, b) => (b.opensAt || "").localeCompare(a.opensAt || ""))
    .map((form) => ({
      ...form,
      state: formState(form),
      hallTicketDue: hallTicketDueDate(form),
      applications: applicationsFor(store, identity.collegeId, form.id).length,
      approved: applicationsFor(store, identity.collegeId, form.id).filter((record) => record.status === "approved").length,
      tickets: store.hallTickets.filter((ticket) => ticket.formId === form.id).length,
      classes: form.classIds.map((classId) => {
        const klass = classFor(identity.collegeId, classId);
        const exam = store.exams.find((record) => record.id === form.examIds[classId]);
        return {
          classId,
          className: klass?.name || exam?.className || classId,
          examId: exam?.id || null,
          examStatus: exam?.status || null,
          subjects: exam ? examSubjects(exam) : [],
        };
      }),
    }));
  return { forms };
}

export async function getForm(identity, formId) {
  const store = await storeHandle();
  requireAdmin(identity);
  await sweep(identity.collegeId);
  const form = formRecord(store, identity, formId);
  return {
    form: {
      ...form,
      state: formState(form),
      hallTicketDue: hallTicketDueDate(form),
      classes: form.classIds.map((classId) => {
        const klass = classFor(identity.collegeId, classId);
        const exam = store.exams.find((record) => record.id === form.examIds[classId]);
        return {
          classId,
          className: klass?.name || exam?.className || classId,
          examId: exam?.id || null,
          examStatus: exam?.status || null,
          subjects: exam ? examSubjects(exam) : [],
        };
      }),
    },
    applications: applicationsFor(store, identity.collegeId, form.id).map((application) => ({
      ...applicationView(application),
      className: application.className || classNameOf(store, identity.collegeId, application.classId),
    })),
    tickets: store.hallTickets.filter((ticket) => ticket.formId === form.id),
  };
}

export async function createForm(identity, body = {}) {
  const store = await storeHandle();
  requireAdmin(identity);
  const name = String(body.name || "").trim();
  if (!name) throw new ResultError("Name the examination form.", 400);
  const academicYear = String(body.academicYear || "").trim();
  if (!academicYear) throw new ResultError("Choose the academic year.", 400);
  const opensAt = dateOnly(body.opensAt);
  const closesAt = dateOnly(body.closesAt);
  if (!opensAt || !closesAt) throw new ResultError("Set the application opening and closing dates.", 400);
  if (closesAt < opensAt) throw new ResultError("The deadline cannot be before the opening date.", 400);
  const examType = EXAM_TYPES.includes(body.examType) ? body.examType : "both";
  const fee = money(body.fee ?? 0);
  const classIds = [...new Set((Array.isArray(body.classIds) ? body.classIds : []).map(classSlug))];
  if (!classIds.length) throw new ResultError("Choose at least one class for this examination form.", 400);
  for (const classId of classIds) {
    const klass = classFor(identity.collegeId, classId);
    if (!klass) throw new ResultError(`Class ${classId} is not in the register. Sync the register first.`, 400);
    if (!klass.subjects.length) throw new ResultError(`${klass.name} has no subjects configured yet.`, 400);
    if (store.forms.some((form) => form.collegeId === identity.collegeId && form.classIds.includes(classId) && form.name === name)) {
      throw new ResultError(`${klass.name} already has a ${name} form.`, 409);
    }
  }

  const created = await createExam(identity, {
    name,
    academicYear,
    examDate: opensAt,
    completedAt: null,
    classIds,
  });
  const examIds = {};
  for (const exam of created.exams) examIds[exam.classId] = exam.id;

  const form = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    name,
    academicYear,
    examType,
    fee,
    opensAt,
    closesAt,
    classIds,
    examIds,
    autoHallTickets: body.autoHallTickets !== false,
    createdBy: identity.name,
    createdAt: now(),
    updatedAt: now(),
  };
  store.forms.push(form);
  recordAudit(identity.collegeId, identity, "exam_form_created", `${name} for ${classIds.length} class(es), fee ₹${fee}, deadline ${closesAt}`);
  await persistStore();
  return { form: { ...form, state: formState(form), hallTicketDue: hallTicketDueDate(form) } };
}

export async function updateForm(identity, formId, body = {}) {
  const store = await storeHandle();
  requireAdmin(identity);
  const form = formRecord(store, identity, formId);
  const applications = applicationsFor(store, identity.collegeId, form.id);
  if (applications.length && (body.classIds || body.opensAt || body.closesAt)) {
    throw new ResultError("Students already applied. Only the fee and the form name can change now.", 409);
  }
  if (body.name !== undefined) form.name = String(body.name).trim().slice(0, 120) || form.name;
  if (body.fee !== undefined) form.fee = money(body.fee);
  if (body.autoHallTickets !== undefined) form.autoHallTickets = Boolean(body.autoHallTickets);
  form.updatedAt = now();
  recordAudit(identity.collegeId, identity, "exam_form_updated", `${form.name} updated`, Object.values(form.examIds)[0] || null);
  await persistStore();
  return { form: { ...form, state: formState(form), hallTicketDue: hallTicketDueDate(form) } };
}

export async function deleteForm(identity, formId) {
  const store = await storeHandle();
  requireAdmin(identity);
  const form = formRecord(store, identity, formId);
  if (applicationsFor(store, identity.collegeId, form.id).length) {
    throw new ResultError("Students already applied to this form, so it cannot be deleted.", 409);
  }
  for (const examId of Object.values(form.examIds || {})) {
    try {
      await deleteExam(identity, examId);
    } catch {
      // A locked examination cannot be removed; the form goes anyway.
    }
  }
  store.forms = store.forms.filter((record) => record.id !== form.id);
  recordAudit(identity.collegeId, identity, "exam_form_deleted", form.name);
  await persistStore();
  return { ok: true };
}

export async function listApplications(identity, formId = "") {
  const store = await storeHandle();
  requireAdmin(identity);
  await sweep(identity.collegeId);
  const applications = store.applications
    .filter((record) => record.collegeId === identity.collegeId && (!formId || record.formId === formId))
    .sort((a, b) => (b.submittedAt || "").localeCompare(a.submittedAt || ""))
    .map((application) => ({
      ...applicationView(application),
      className: application.className || classNameOf(store, identity.collegeId, application.classId),
    }));
  return { applications };
}

export async function decideApplication(identity, applicationId, body = {}) {
  const store = await storeHandle();
  requireAdmin(identity);
  const application = store.applications.find((record) => record.collegeId === identity.collegeId && record.id === applicationId);
  if (!application) throw new ResultError("That application does not exist.", 404);
  const decision = body.decision === "approve" ? "approved" : body.decision === "reject" ? "rejected" : "";
  if (!decision) throw new ResultError("Choose approve or reject.", 400);
  if (decision === "approved" && application.payment?.status !== "paid") {
    throw new ResultError("The examination fee is not paid yet, so the application cannot be approved.", 409);
  }
  application.status = decision;
  application.verifiedAt = now();
  application.verifiedBy = identity.name;
  if (decision === "rejected") application.rejectedReason = String(body.reason || "").trim().slice(0, 200);
  recordAudit(
    identity.collegeId,
    identity,
    decision === "approved" ? "application_approved" : "application_rejected",
    `${application.studentName} · ${application.className} · ${application.formName || ""}`.trim(),
    application.examId,
  );
  await persistStore();
  return { application: applicationView(application) };
}

export async function openCorrection(identity, applicationId, body = {}) {
  const store = await storeHandle();
  requireAdmin(identity);
  const application = store.applications.find((record) => record.collegeId === identity.collegeId && record.id === applicationId);
  if (!application) throw new ResultError("That application does not exist.", 404);
  const reason = String(body.reason || "").trim();
  if (!reason) throw new ResultError("Record why the form is reopened for correction.", 400);
  if (store.hallTickets.some((ticket) => ticket.applicationId === application.id)) {
    throw new ResultError("A hall ticket is already issued, so this application can no longer be reopened.", 409);
  }
  application.status = "correction";
  application.correction = { reason: reason.slice(0, 240), at: now(), by: identity.name };
  application.verifiedAt = null;
  application.verifiedBy = null;
  recordAudit(identity.collegeId, identity, "application_reopened", `${application.studentName}: ${reason}`, application.examId);
  await persistStore();
  return { application: applicationView(application) };
}

export async function getFeeSummary(identity) {
  const store = await storeHandle();
  requireAdmin(identity);
  await sweep(identity.collegeId);
  const forms = store.forms.filter((record) => record.collegeId === identity.collegeId);
  const rows = forms.map((form) => {
    const applications = applicationsFor(store, identity.collegeId, form.id);
    const paid = applications.filter((record) => record.payment?.status === "paid");
    return {
      formId: form.id,
      formName: form.name,
      academicYear: form.academicYear,
      fee: form.fee,
      applications: applications.length,
      paid: paid.length,
      pending: applications.length - paid.length,
      collected: paid.reduce((sum, record) => sum + Number(record.fee || 0), 0),
      expected: applications.length * Number(form.fee || 0),
      state: formState(form),
    };
  });
  const payments = store.applications
    .filter((record) => record.collegeId === identity.collegeId)
    .sort((a, b) => (b.payment?.paidAt || "").localeCompare(a.payment?.paidAt || ""))
    .map((record) => ({
      id: record.id,
      studentName: record.studentName,
      enrollmentNo: record.enrollmentNo,
      className: record.className,
      formName: record.formName,
      fee: record.fee,
      status: record.payment?.status || "pending",
      reference: record.payment?.reference || "",
      method: record.payment?.method || "",
      paidAt: record.payment?.paidAt || null,
      applicationStatus: record.status,
    }));
  return { rows, payments };
}

export async function getStudentExams(identity) {
  const store = await storeHandle();
  requireStudent(identity);
  await sweep(identity.collegeId);
  const student = currentStudent(store, identity);
  const forms = store.forms
    .filter((form) => form.collegeId === identity.collegeId && form.classIds.includes(student.classId) && formState(form) !== "draft")
    .sort((a, b) => (b.opensAt || "").localeCompare(a.opensAt || ""))
    .map((form) => {
      const examId = form.examIds[student.classId];
      const exam = store.exams.find((record) => record.id === examId);
      const application = store.applications.find((record) => (
        record.collegeId === identity.collegeId && record.formId === form.id && record.studentId === student.id
      ));
      return {
        id: form.id,
        name: form.name,
        academicYear: form.academicYear,
        examType: form.examType,
        fee: form.fee,
        opensAt: form.opensAt,
        closesAt: form.closesAt,
        state: formState(form),
        hallTicketDue: hallTicketDueDate(form),
        className: student.className,
        examId,
        subjects: exam ? examSubjects(exam) : [],
        application: application ? applicationView(application) : null,
      };
    });
  const notifications = store.notifications
    .filter((record) => record.collegeId === identity.collegeId && record.studentId === student.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const config = await getConfig(identity);
  return { student, forms, notifications, institution: config.institution || null };
}

async function backlogSubjectsFor(store, identity, exam, student) {
  const previous = store.exams.filter((record) => (
    record.collegeId === identity.collegeId
    && record.classId === exam.classId
    && record.id !== exam.id
    && record.status === "published"
    && String(record.examDate || "") < String(exam.examDate || "9999-12-31")
  ));
  if (!previous.length) return [];
  const results = store.results.filter((record) => (
    record.collegeId === identity.collegeId
    && record.studentId === student.id
    && previous.some((entry) => entry.id === record.examId)
  ));
  const failed = new Map();
  for (const result of results) {
    for (const subject of result.subjects || []) {
      if (subject.passed) continue;
      const key = String(subject.name || "").toLowerCase();
      if (!key || failed.has(key)) continue;
      const match = exam.subjects.find((entry) => entry.name.toLowerCase() === key || (entry.code && entry.code.toLowerCase() === key));
      failed.set(key, {
        name: subject.name,
        subjectId: match ? match.id : "",
        fromExamId: result.examId,
        fromExamName: result.examName || "",
        total: subject.total,
        max: subject.max,
      });
    }
  }
  return [...failed.values()];
}

export async function getBacklogs(identity, examId) {
  const store = await storeHandle();
  requireAdmin(identity);
  const exam = examFor(identity, examId);
  const students = examStudents(store, identity, exam);
  const rows = [];
  for (const student of students) {
    const subjects = await backlogSubjectsFor(store, identity, exam, student);
    if (subjects.length) {
      rows.push({
        studentId: student.id,
        studentName: student.name,
        enrollmentNo: student.enrollmentNo,
        className: classNameOf(store, identity.collegeId, student.classId),
        subjects,
      });
    }
  }
  return { exam: { id: exam.id, className: exam.className, name: exam.name }, rows };
}

export async function submitApplication(identity, formId, body = {}) {
  const store = await storeHandle();
  requireStudent(identity);
  const student = currentStudent(store, identity);
  const form = formRecord(store, identity, formId);
  if (!form.classIds.includes(student.classId)) {
    throw new ResultError("This examination form is not for your class.", 403);
  }
  const state = formState(form);
  if (state !== "open") throw new ResultError(`This form is ${state === "closed" ? "closed" : "not open yet"}.`, 409);

  const existing = store.applications.find((record) => (
    record.collegeId === identity.collegeId && record.formId === form.id && record.studentId === student.id
  ));
  if (existing && existing.status !== "correction") {
    throw new ResultError("Your examination form is already submitted and locked.", 409);
  }

  const method = ["upi", "card", "netbanking", "counter"].includes(body.paymentMethod) ? body.paymentMethod : "";
  if (!method) throw new ResultError("Choose how you are paying the examination fee.", 400);
  if (!body.confirm) throw new ResultError("Confirm that the details on the form are correct.", 400);

  const examId = form.examIds[student.classId];
  const exam = store.exams.find((record) => record.id === examId);
  if (!exam) throw new ResultError("The examination for your class is not prepared yet.", 409);

  const backlog = await backlogSubjectsFor(store, identity, exam, student);
  const payment = {
    status: "paid",
    amount: form.fee,
    method,
    reference: `PAY-${Date.now().toString(36).toUpperCase()}`,
    paidAt: now(),
  };

  if (existing) {
    existing.subjects = exam.subjects.map((subject) => subject.id);
    existing.backlogSubjects = backlog.map((entry) => entry.subjectId).filter(Boolean);
    existing.payment = payment;
    existing.status = "submitted";
    existing.submittedAt = now();
    existing.correction = existing.correction ? { ...existing.correction, resubmittedAt: now() } : null;
    recordAudit(identity.collegeId, identity, "application_resubmitted", `${student.name} resubmitted the ${form.name} form`, exam.id);
    await persistStore();
    return { application: applicationView(existing) };
  }

  const application = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    formId: form.id,
    formName: form.name,
    examId,
    classId: student.classId,
    className: student.className,
    studentId: student.id,
    studentName: student.name,
    enrollmentNo: student.enrollmentNo,
    academicYear: form.academicYear,
    fee: form.fee,
    subjects: exam.subjects.map((subject) => subject.id),
    backlogSubjects: backlog.map((entry) => entry.subjectId).filter(Boolean),
    payment,
    status: "submitted",
    submittedAt: now(),
    verifiedAt: null,
    verifiedBy: null,
    correction: null,
    hallTicketNumber: null,
  };
  store.applications.push(application);
  recordAudit(identity.collegeId, identity, "application_submitted", `${student.name} submitted the ${form.name} form (₹${form.fee} ${method})`, exam.id);
  await persistStore();
  return { application: applicationView(application) };
}

function timetableRecord(store, examId) {
  return store.timetables.find((record) => record.examId === examId) || null;
}

function validateTimetable(store, collegeId, exam, entries, gapDays) {
  const errors = [];
  const warnings = [];
  const holidays = holidaysFor(store, collegeId);
  const holidayDates = new Set(holidays.map((record) => record.date));
  const subjectById = new Map(exam.subjects.map((subject) => [subject.id, subject]));
  const seen = new Set();

  for (const entry of entries) {
    const subject = subjectById.get(entry.subjectId);
    if (!subject) {
      errors.push(`Unknown subject on ${entry.date || "an unscheduled entry"}.`);
      continue;
    }
    if (entry.kind === "practical" && !subject.hasPractical) {
      errors.push(`${subject.name} has no practical examination configured.`);
    }
    if (!entry.date) errors.push(`${subject.name}: choose an examination date.`);
    if (entry.date && holidayDates.has(entry.date)) {
      const holiday = holidays.find((record) => record.date === entry.date);
      errors.push(`${subject.name} falls on a holiday (${holiday?.name || entry.date}).`);
    }
    if (entry.date && weekday(entry.date) === 0) warnings.push(`${subject.name} is scheduled on a Sunday.`);
    if (entry.startTime && entry.endTime && minutes(entry.endTime) <= minutes(entry.startTime)) {
      errors.push(`${subject.name}: the end time must be after the start time.`);
    }
    const key = `${entry.subjectId}:${entry.kind}:${entry.backlog ? "backlog" : "regular"}`;
    if (seen.has(key)) errors.push(`${subject.name} has two ${entry.kind} examinations.`);
    seen.add(key);
  }

  const practicals = entries.filter((entry) => entry.kind === "practical").sort((a, b) => a.date.localeCompare(b.date));
  const theory = entries.filter((entry) => entry.kind === "theory" && !entry.backlog).sort((a, b) => a.date.localeCompare(b.date));
  const backlog = entries.filter((entry) => entry.backlog).sort((a, b) => a.date.localeCompare(b.date));

  if (practicals.length && theory.length) {
    const lastPractical = practicals[practicals.length - 1].date;
    const firstTheory = theory[0].date;
    if (firstTheory <= lastPractical) {
      errors.push("Theory examinations must start after the final practical examination.");
    } else {
      const gap = daysBetween(lastPractical, firstTheory);
      const required = Number(gapDays) === PREFERRED_THEORY_GAP_DAYS ? PREFERRED_THEORY_GAP_DAYS : MIN_THEORY_GAP_DAYS;
      if (gap < required) {
        errors.push(`Keep at least ${required} days between the final practical (${lastPractical}) and the first theory examination (${firstTheory}).`);
      }
    }
  }

  for (let index = 0; index < entries.length; index += 1) {
    for (let other = index + 1; other < entries.length; other += 1) {
      const a = entries[index];
      const b = entries[other];
      if (!a.date || a.date !== b.date) continue;
      const overlap = minutes(a.startTime) < minutes(b.endTime) && minutes(b.startTime) < minutes(a.endTime);
      if (!overlap) continue;
      const aSubject = subjectById.get(a.subjectId)?.name || "subject";
      const bSubject = subjectById.get(b.subjectId)?.name || "subject";
      errors.push(`${aSubject} and ${bSubject} overlap on ${a.date} (${a.startTime}-${a.endTime}).`);
    }
  }

  const stats = {
    practicals: practicals.length,
    theory: theory.length,
    backlog: backlog.length,
    firstPractical: practicals[0]?.date || null,
    lastPractical: practicals[practicals.length - 1]?.date || null,
    firstTheory: theory[0]?.date || null,
    lastTheory: theory[theory.length - 1]?.date || null,
    gap: practicals.length && theory.length ? daysBetween(practicals[practicals.length - 1].date, theory[0].date) : null,
  };
  return { errors, warnings, stats };
}

function normaliseEntries(entries) {
  return (Array.isArray(entries) ? entries : []).map((entry) => ({
    id: typeof entry.id === "string" && entry.id ? entry.id : randomUUID(),
    subjectId: String(entry.subjectId || ""),
    kind: entry.kind === "practical" ? "practical" : "theory",
    date: dateOnly(entry.date),
    startTime: clock(entry.startTime, "10:00"),
    endTime: clock(entry.endTime, "13:00"),
    room: String(entry.room || "").slice(0, 60),
    centre: String(entry.centre || "").slice(0, 80),
    backlog: Boolean(entry.backlog),
    studentIds: Array.isArray(entry.studentIds) ? entry.studentIds.map(String) : [],
  }));
}

export async function getTimetable(identity, examId) {
  const store = await storeHandle();
  const exam = examFor(identity, examId);
  if (!canRead(identity, exam)) throw new ResultError("That examination is not assigned to you.", 403);
  const record = timetableRecord(store, examId);
  const entries = record?.entries || [];
  const validation = validateTimetable(store, identity.collegeId, exam, entries, record?.gapDays);
  return {
    exam: {
      id: exam.id,
      className: exam.className,
      name: exam.name,
      academicYear: exam.academicYear,
      subjects: examSubjects(exam),
    },
    entries,
    published: Boolean(record?.published),
    publishedAt: record?.publishedAt || null,
    gapDays: record?.gapDays || MIN_THEORY_GAP_DAYS,
    holidays: holidaysFor(store, identity.collegeId),
    validation,
  };
}

export async function saveTimetable(identity, examId, body = {}) {
  const store = await storeHandle();
  requireAdmin(identity);
  const exam = examFor(identity, examId);
  const entries = normaliseEntries(body.entries);
  const gapDays = Number(body.gapDays) === PREFERRED_THEORY_GAP_DAYS ? PREFERRED_THEORY_GAP_DAYS : MIN_THEORY_GAP_DAYS;
  const validation = validateTimetable(store, identity.collegeId, exam, entries, gapDays);
  if (validation.errors.length) throw new ResultError(validation.errors[0], 400);
  let record = timetableRecord(store, examId);
  if (!record) {
    record = { id: randomUUID(), collegeId: identity.collegeId, examId, classId: exam.classId, createdAt: now() };
    store.timetables.push(record);
  }
  record.entries = entries;
  record.gapDays = gapDays;
  record.updatedAt = now();
  record.updatedBy = identity.name;
  record.published = false;
  record.publishedAt = null;
  recordAudit(identity.collegeId, identity, "exam_timetable_saved", `${exam.className}: ${entries.length} examination slots`, exam.id);
  await persistStore();
  return { entries, gapDays, validation };
}

export async function generateTimetable(identity, examId, body = {}) {
  const store = await storeHandle();
  requireAdmin(identity);
  const exam = examFor(identity, examId);
  const gapDays = Number(body.gapDays) === PREFERRED_THEORY_GAP_DAYS ? PREFERRED_THEORY_GAP_DAYS : MIN_THEORY_GAP_DAYS;
  const startDate = dateOnly(body.startDate) || today();
  const skipSundays = body.skipSundays !== false;
  const centre = String(body.centre || "").slice(0, 80);
  const room = String(body.room || "").slice(0, 60);
  const theoryStart = clock(body.theoryStartTime, "10:00");
  const theoryEnd = clock(body.theoryEndTime, "13:00");
  const practicalStart = clock(body.practicalStartTime, "10:00");
  const practicalEnd = clock(body.practicalEndTime, "13:00");

  const form = formForExam(store, exam.id);
  const includePractical = form?.examType !== "theory";
  const includeTheory = form?.examType !== "practical";
  const practicalSubjects = includePractical ? exam.subjects.filter((subject) => subject.hasPractical) : [];
  const entries = [];

  let cursor = nextFreeDate(store, identity.collegeId, startDate, skipSundays);
  for (const subject of practicalSubjects) {
    entries.push({
      id: randomUUID(),
      subjectId: subject.id,
      kind: "practical",
      date: cursor,
      startTime: practicalStart,
      endTime: practicalEnd,
      room,
      centre,
      backlog: false,
      studentIds: [],
    });
    cursor = nextFreeDate(store, identity.collegeId, startDate, skipSundays, addDays(cursor, 1));
  }

  const lastPractical = practicalSubjects.length ? entries[entries.length - 1].date : "";
  cursor = lastPractical
    ? nextFreeDate(store, identity.collegeId, startDate, skipSundays, addDays(lastPractical, gapDays))
    : cursor;

  for (const subject of includeTheory ? exam.subjects : []) {
    entries.push({
      id: randomUUID(),
      subjectId: subject.id,
      kind: "theory",
      date: cursor,
      startTime: theoryStart,
      endTime: theoryEnd,
      room,
      centre,
      backlog: false,
      studentIds: [],
    });
    cursor = nextFreeDate(store, identity.collegeId, startDate, skipSundays, addDays(cursor, 1));
  }

  if (body.includeBacklog !== false) {
    const { rows } = await getBacklogs(identity, examId);
    const backlogSubjectIds = new Set();
    for (const row of rows) for (const subject of row.subjects) if (subject.subjectId) backlogSubjectIds.add(subject.subjectId);
    for (const subjectId of backlogSubjectIds) {
      entries.push({
        id: randomUUID(),
        subjectId,
        kind: "theory",
        date: cursor,
        startTime: theoryStart,
        endTime: theoryEnd,
        room,
        centre,
        backlog: true,
        studentIds: rows.filter((row) => row.subjects.some((entry) => entry.subjectId === subjectId)).map((row) => row.studentId),
      });
      cursor = nextFreeDate(store, identity.collegeId, startDate, skipSundays, addDays(cursor, 1));
    }
  }

  const validation = validateTimetable(store, identity.collegeId, exam, entries, gapDays);
  let record = timetableRecord(store, examId);
  if (!record) {
    record = { id: randomUUID(), collegeId: identity.collegeId, examId, classId: exam.classId, createdAt: now() };
    store.timetables.push(record);
  }
  record.entries = entries;
  record.gapDays = gapDays;
  record.published = false;
  record.publishedAt = null;
  record.updatedAt = now();
  record.updatedBy = identity.name;
  recordAudit(identity.collegeId, identity, "exam_timetable_generated", `${exam.className}: ${entries.length} slots from ${startDate} with a ${gapDays}-day gap`, exam.id);
  await persistStore();
  return { entries, gapDays, validation };
}

export async function publishTimetable(identity, examId) {
  const store = await storeHandle();
  requireAdmin(identity);
  const exam = examFor(identity, examId);
  const record = timetableRecord(store, examId);
  if (!record || !record.entries?.length) throw new ResultError("Generate or add the examination timetable first.", 409);
  const validation = validateTimetable(store, identity.collegeId, exam, record.entries, record.gapDays);
  if (validation.errors.length) throw new ResultError(validation.errors[0], 400);
  record.published = true;
  record.publishedAt = now();
  record.publishedBy = identity.name;
  recordAudit(identity.collegeId, identity, "exam_timetable_published", `${exam.className}: timetable published`, exam.id);
  await persistStore();
  return { published: true, publishedAt: record.publishedAt, validation };
}

export async function generateHallTickets(identity, examId, body = {}) {
  const store = await storeHandle();
  requireAdmin(identity);
  const exam = examFor(identity, examId);
  const form = formForExam(store, exam.id);
  if (form) {
    const due = hallTicketDueDate(form);
    if (!body.force && today() < due) {
      throw new ResultError(`Hall tickets are generated automatically on ${due}, ten days after the application deadline.`, 409);
    }
  }
  const before = store.hallTickets.filter((ticket) => ticket.examId === exam.id).length;
  issueTickets(store, identity, exam, form);
  const tickets = store.hallTickets.filter((ticket) => ticket.examId === exam.id);
  recordAudit(identity.collegeId, identity, "hall_tickets_generated", `${exam.className}: ${tickets.length - before} new hall tickets`, exam.id);
  await persistStore();
  return { tickets, created: tickets.length - before };
}

function hallTicketView(store, ticket) {
  const exam = store.exams.find((record) => record.id === ticket.examId);
  const record = timetableRecord(store, ticket.examId);
  const application = store.applications.find((entry) => entry.id === ticket.applicationId)
    || store.applications.find((entry) => entry.examId === ticket.examId && entry.studentId === ticket.studentId);
  const eligible = new Set(application?.subjects || (exam?.subjects || []).map((subject) => subject.id));
  const backlogIds = new Set(application?.backlogSubjects || []);
  const subjects = (exam?.subjects || []).filter((subject) => eligible.has(subject.id)).map((subject) => {
    const theory = record?.entries?.find((entry) => entry.subjectId === subject.id && entry.kind === "theory" && !entry.backlog);
    const practical = record?.entries?.find((entry) => entry.subjectId === subject.id && entry.kind === "practical");
    const backlogEntry = record?.entries?.find((entry) => (
      entry.subjectId === subject.id && entry.backlog && entry.studentIds.includes(ticket.studentId)
    ));
    return {
      subjectId: subject.id,
      name: subject.name,
      code: subject.code || "",
      hasPractical: Boolean(subject.hasPractical),
      theory: theory ? { date: theory.date, startTime: theory.startTime, endTime: theory.endTime, room: theory.room, centre: theory.centre } : null,
      practical: practical ? { date: practical.date, startTime: practical.startTime, endTime: practical.endTime, room: practical.room, centre: practical.centre } : null,
      backlog: backlogEntry ? { date: backlogEntry.date, startTime: backlogEntry.startTime, endTime: backlogEntry.endTime, room: backlogEntry.room, centre: backlogEntry.centre } : null,
      isBacklog: backlogIds.has(subject.id),
    };
  });
  return {
    ...ticket,
    examName: exam?.name || "",
    subjects: subjects.filter((subject) => !subject.isBacklog),
    backlog: subjects.filter((subject) => subject.isBacklog),
    timetablePublished: Boolean(record?.published),
    timetablePublishedAt: record?.publishedAt || null,
  };
}

export async function listHallTickets(identity, examId = "") {
  const store = await storeHandle();
  requireAdmin(identity);
  await sweep(identity.collegeId);
  const tickets = store.hallTickets
    .filter((ticket) => ticket.collegeId === identity.collegeId && (!examId || ticket.examId === examId))
    .map((ticket) => hallTicketView(store, ticket));
  return { tickets };
}

export async function getStudentHallTickets(identity) {
  const store = await storeHandle();
  requireStudent(identity);
  await sweep(identity.collegeId);
  const student = currentStudent(store, identity);
  const tickets = store.hallTickets
    .filter((ticket) => ticket.collegeId === identity.collegeId && ticket.studentId === student.id)
    .map((ticket) => hallTicketView(store, ticket));
  const config = await getConfig(identity);
  return { tickets, institution: config.institution || null };
}

export async function getHallTicketTemplate(identity) {
  const store = await storeHandle();
  const template = store.templates.find((record) => record.collegeId === identity.collegeId && record.kind === "hall") || null;
  return { template };
}

export async function saveHallTicketTemplate(identity, body = {}) {
  const store = await storeHandle();
  requireAdmin(identity);
  if (!body || !body.dataUrl) {
    store.templates = store.templates.filter((record) => !(record.collegeId === identity.collegeId && record.kind === "hall"));
    recordAudit(identity.collegeId, identity, "hall_template_removed", "Hall ticket template cleared");
    await persistStore();
    return { template: null };
  }
  if (!/^data:application\/pdf;base64,/.test(body.dataUrl)) {
    throw new ResultError("Upload the official hall ticket as a PDF file.", 400);
  }
  if (body.dataUrl.length > 6_000_000) throw new ResultError("The hall ticket PDF must be smaller than 4 MB.", 400);
  const fields = (Array.isArray(body.fields) ? body.fields : [])
    .filter((field) => typeof field.key === "string" && field.key)
    .map((field) => ({
      key: field.key,
      label: String(field.label || field.key).slice(0, 60),
      x: Number(field.x) || 0,
      y: Number(field.y) || 0,
      size: Math.min(48, Math.max(5, Number(field.size) || 10)),
      align: ["left", "center", "right"].includes(field.align) ? field.align : "left",
      bold: Boolean(field.bold),
    }));
  const template = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    kind: "hall",
    fileName: String(body.fileName || "hall-ticket.pdf").slice(0, 120),
    dataUrl: body.dataUrl,
    pageWidth: Number(body.pageWidth) || 595.28,
    pageHeight: Number(body.pageHeight) || 841.89,
    fields,
    updatedAt: now(),
  };
  store.templates = store.templates.filter((record) => !(record.collegeId === identity.collegeId && record.kind === "hall"));
  store.templates.push(template);
  recordAudit(identity.collegeId, identity, "hall_template_uploaded", `${template.fileName} with ${fields.length} mapped fields`);
  await persistStore();
  return { template };
}

export async function readNotification(identity, notificationId) {
  const store = await storeHandle();
  const notification = store.notifications.find((record) => record.collegeId === identity.collegeId && record.id === notificationId);
  if (!notification) throw new ResultError("That notification does not exist.", 404);
  if (identity.role === "student" && notification.studentId !== identity.userId) {
    throw new ResultError("That notification is not yours.", 403);
  }
  notification.readAt = notification.readAt || now();
  await persistStore();
  return { notification };
}
