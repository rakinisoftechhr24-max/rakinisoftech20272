// The college ERP records the administrator AI reads: admissions, fees, attendance
// and the links to the student register. Everything here is a real record entered
// through the API (or imported); nothing is generated on read. The exam form data
// already lives in the result/examination store, so it is read from there instead
// of being copied into a second place.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { storeHandle } from "./examResults.js";

const STORE_DIR = process.env.ERP_STORE_DIR || path.join(process.cwd(), "server", "data");
const STORE_FILE = path.join(STORE_DIR, "erp.json");

export const ADMISSION_STAGES = [
  { id: "enquiry", label: "Enquiry" },
  { id: "form-submitted", label: "Form submitted" },
  { id: "documents-pending", label: "Documents pending" },
  { id: "documents-verified", label: "Documents verified" },
  { id: "admitted", label: "Admitted" },
  { id: "rejected", label: "Rejected" },
];

export const REQUIRED_DOCUMENTS = ["Photo ID", "Previous marksheet", "Transfer certificate"];
export const DOCUMENT_STATUSES = ["pending", "received", "verified", "rejected"];

export class ErpError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const EMPTY = { admissions: [], fees: [], attendance: [], audit: [] };

let store = null;
let writeChain = Promise.resolve();

async function ensureStore() {
  if (store) return store;
  try {
    const raw = await readFile(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    store = { ...structuredClone(EMPTY), ...parsed };
  } catch {
    store = structuredClone(EMPTY);
  }
  for (const key of Object.keys(EMPTY)) {
    if (!Array.isArray(store[key])) store[key] = [];
  }
  return store;
}

function persist() {
  writeChain = writeChain.then(async () => {
    await mkdir(STORE_DIR, { recursive: true });
    const temporary = `${STORE_FILE}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify(store, null, 2));
    await rename(temporary, STORE_FILE);
  }).catch((error) => console.error("Could not save the ERP store.", error));
  return writeChain;
}

function now() {
  return new Date().toISOString();
}

function text(value, { max = 200, required = false, field = "Field" } = {}) {
  const cleaned = typeof value === "string" ? value.trim() : "";
  if (required && !cleaned) throw new ErpError(`${field} is required.`);
  if (cleaned.length > max) throw new ErpError(`${field} must be ${max} characters or fewer.`);
  return cleaned;
}

function money(value, field = "Amount") {
  if (value === null || value === undefined || value === "") return 0;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw new ErpError(`${field} must be a positive number.`);
  if (parsed > 100000000) throw new ErpError(`${field} is larger than any real fee.`);
  return Math.round(parsed * 100) / 100;
}

function slug(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function audit(collegeId, identity, action, detail) {
  store.audit.unshift({
    id: randomUUID(),
    collegeId,
    at: now(),
    actorId: identity?.userId || "system",
    actorName: identity?.name || "System",
    actorRole: identity?.role || "system",
    action,
    detail: String(detail || "").slice(0, 300),
  });
  if (store.audit.length > 5000) store.audit.length = 5000;
}

/* ------------------------------------------------------------------ */
/* Student register (shared with results and the examination office)   */
/* ------------------------------------------------------------------ */

export async function registerSnapshot(collegeId) {
  const shared = await storeHandle();
  return {
    classes: shared.classes.filter((record) => record.collegeId === collegeId),
    students: shared.students.filter((record) => record.collegeId === collegeId),
    teachers: shared.teachers.filter((record) => record.collegeId === collegeId),
    forms: shared.forms.filter((record) => record.collegeId === collegeId),
    applications: shared.applications.filter((record) => record.collegeId === collegeId),
  };
}

function classNameOf(snapshot, classId) {
  return snapshot.classes.find((record) => record.id === classId)?.name || classId || "—";
}

/* ------------------------------------------------------------------ */
/* Admissions                                                          */
/* ------------------------------------------------------------------ */

export function admissionView(record, snapshot) {
  const documents = (record.documents || []).map((document) => ({ ...document }));
  const verified = documents.filter((document) => document.status === "verified").length;
  const missing = REQUIRED_DOCUMENTS.filter((label) => {
    const entry = documents.find((document) => document.label.toLowerCase() === label.toLowerCase());
    return !entry || entry.status !== "verified";
  });
  return {
    ...record,
    className: snapshot ? classNameOf(snapshot, record.classId) : record.classId,
    documents,
    documentsVerified: verified,
    documentsMissing: missing,
    stageLabel: ADMISSION_STAGES.find((stage) => stage.id === record.stage)?.label || record.stage,
  };
}

export async function listAdmissions(identity, { stage = "", classId = "", academicYear = "", q = "", pendingOnly = false } = {}) {
  await ensureStore();
  const snapshot = await registerSnapshot(identity.collegeId);
  const search = String(q || "").toLowerCase();
  const rows = store.admissions
    .filter((record) => record.collegeId === identity.collegeId)
    .filter((record) => !stage || record.stage === stage)
    .filter((record) => !classId || record.classId === slug(classId))
    .filter((record) => !academicYear || record.academicYear === academicYear)
    .filter((record) => !pendingOnly || !["admitted", "rejected"].includes(record.stage))
    .filter((record) => !search || [record.name, record.email, record.phone, record.programme].some((field) => String(field || "").toLowerCase().includes(search)))
    .map((record) => admissionView(record, snapshot))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return rows;
}

export async function admissionStats(identity, { academicYear = "" } = {}) {
  const rows = await listAdmissions(identity, { academicYear });
  const byClass = new Map();
  const byStage = new Map(ADMISSION_STAGES.map((stage) => [stage.id, 0]));
  for (const row of rows) {
    byStage.set(row.stage, (byStage.get(row.stage) || 0) + 1);
    const key = row.className || "Unassigned";
    if (!byClass.has(key)) byClass.set(key, { className: key, total: 0, admitted: 0, pending: 0, documentsPending: 0 });
    const bucket = byClass.get(key);
    bucket.total += 1;
    if (row.stage === "admitted") bucket.admitted += 1;
    else if (row.stage !== "rejected") bucket.pending += 1;
    if (row.documentsMissing.length) bucket.documentsPending += 1;
  }
  return {
    total: rows.length,
    admitted: rows.filter((row) => row.stage === "admitted").length,
    pending: rows.filter((row) => !["admitted", "rejected"].includes(row.stage)).length,
    documentsPending: rows.filter((row) => row.documentsMissing.length > 0 && row.stage !== "rejected").length,
    byStage: [...byStage.entries()].map(([id, count]) => ({
      stage: id,
      label: ADMISSION_STAGES.find((stage) => stage.id === id)?.label || id,
      count,
    })),
    byClass: [...byClass.values()].sort((a, b) => a.className.localeCompare(b.className)),
    rows,
  };
}

export async function createAdmission(identity, body = {}) {
  await ensureStore();
  const snapshot = await registerSnapshot(identity.collegeId);
  const name = text(body.name, { required: true, field: "Applicant name", max: 120 });
  const classId = slug(body.classId || body.className || "");
  if (classId && !snapshot.classes.some((klass) => klass.id === classId)) {
    throw new ErpError(`"${body.classId || body.className}" is not one of the college's classes.`, 422);
  }
  const documents = (Array.isArray(body.documents) ? body.documents : []).map((document, index) => {
    const label = text(document?.label || REQUIRED_DOCUMENTS[index] || `Document ${index + 1}`, { max: 80, field: "Document label" });
    const status = DOCUMENT_STATUSES.includes(document?.status) ? document.status : "pending";
    return { id: randomUUID(), label, status, receivedAt: status === "pending" ? null : now(), verifiedAt: status === "verified" ? now() : null, verifiedBy: status === "verified" ? identity.userId : null, note: text(document?.note, { max: 200 }) };
  });
  for (const label of REQUIRED_DOCUMENTS) {
    if (!documents.some((document) => document.label.toLowerCase() === label.toLowerCase())) {
      documents.push({ id: randomUUID(), label, status: "pending", receivedAt: null, verifiedAt: null, verifiedBy: null, note: "" });
    }
  }
  const stage = ADMISSION_STAGES.some((entry) => entry.id === body.stage) ? body.stage : "form-submitted";
  const record = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    name,
    email: text(body.email, { max: 120 }),
    phone: text(body.phone, { max: 24 }),
    programme: text(body.programme, { max: 120 }),
    classId,
    academicYear: text(body.academicYear, { max: 20 }) || String(new Date().getFullYear()),
    stage,
    documents,
    submittedAt: body.submittedAt || now(),
    createdAt: now(),
    updatedAt: now(),
    createdBy: identity.userId,
    source: "erp",
  };
  store.admissions.unshift(record);
  audit(identity.collegeId, identity, "admission_created", `${record.name} (${record.stage})`);
  await persist();
  return admissionView(record, snapshot);
}

export async function updateAdmission(identity, admissionId, patch = {}) {
  await ensureStore();
  const snapshot = await registerSnapshot(identity.collegeId);
  const record = store.admissions.find((entry) => entry.collegeId === identity.collegeId && entry.id === admissionId);
  if (!record) throw new ErpError("That admission record does not exist.", 404);
  if (patch.name !== undefined) record.name = text(patch.name, { required: true, field: "Applicant name", max: 120 });
  if (patch.email !== undefined) record.email = text(patch.email, { max: 120 });
  if (patch.phone !== undefined) record.phone = text(patch.phone, { max: 24 });
  if (patch.programme !== undefined) record.programme = text(patch.programme, { max: 120 });
  if (patch.academicYear !== undefined) record.academicYear = text(patch.academicYear, { max: 20 });
  if (patch.classId !== undefined || patch.className !== undefined) {
    const classId = slug(patch.classId || patch.className || "");
    if (classId && !snapshot.classes.some((klass) => klass.id === classId)) {
      throw new ErpError("That class does not exist.", 422);
    }
    record.classId = classId;
  }
  if (patch.stage !== undefined) {
    if (!ADMISSION_STAGES.some((entry) => entry.id === patch.stage)) throw new ErpError("Unknown admission stage.", 422);
    record.stage = patch.stage;
  }
  record.updatedAt = now();
  audit(identity.collegeId, identity, "admission_updated", `${record.name}: ${Object.keys(patch).join(", ")}`);
  await persist();
  return admissionView(record, snapshot);
}

export async function setDocumentStatus(identity, admissionId, documentId, body = {}) {
  await ensureStore();
  const snapshot = await registerSnapshot(identity.collegeId);
  const record = store.admissions.find((entry) => entry.collegeId === identity.collegeId && entry.id === admissionId);
  if (!record) throw new ErpError("That admission record does not exist.", 404);
  const document = (record.documents || []).find((entry) => entry.id === documentId);
  if (!document) throw new ErpError("That document is not attached to this admission.", 404);
  if (!DOCUMENT_STATUSES.includes(body.status)) throw new ErpError(`Status must be one of ${DOCUMENT_STATUSES.join(", ")}.`, 422);
  document.status = body.status;
  document.note = text(body.note, { max: 200 }) || document.note || "";
  if (body.status === "received" || body.status === "verified") document.receivedAt = document.receivedAt || now();
  if (body.status === "verified") {
    document.verifiedAt = now();
    document.verifiedBy = identity.userId;
  } else {
    document.verifiedAt = null;
    document.verifiedBy = null;
  }
  const view = admissionView(record, snapshot);
  if (view.documentsMissing.length === 0 && record.stage === "documents-pending") record.stage = "documents-verified";
  record.updatedAt = now();
  audit(identity.collegeId, identity, "admission_document", `${record.name}: ${document.label} → ${document.status}`);
  await persist();
  return admissionView(record, snapshot);
}

/* ------------------------------------------------------------------ */
/* Fees                                                                */
/* ------------------------------------------------------------------ */

function feeStatus(record, today = new Date().toISOString().slice(0, 10)) {
  const payable = Math.max(0, Number(record.total || 0) - Number(record.concession || 0));
  const paid = (record.installments || []).reduce((sum, entry) => sum + Number(entry.paid || 0), 0);
  const outstanding = Math.round((payable - paid) * 100) / 100;
  const overdue = (record.installments || []).some((entry) => Number(entry.paid || 0) < Number(entry.amount || 0) && entry.dueDate && entry.dueDate < today);
  const status = outstanding <= 0 ? "paid" : overdue ? "overdue" : paid > 0 ? "partial" : "pending";
  return { payable, paid: Math.round(paid * 100) / 100, outstanding, status };
}

export function feeView(record, snapshot) {
  const totals = feeStatus(record);
  return {
    ...record,
    className: snapshot ? classNameOf(snapshot, record.classId) : record.classId,
    ...totals,
  };
}

export async function listFees(identity, { classId = "", status = "", academicYear = "", q = "" } = {}) {
  await ensureStore();
  const snapshot = await registerSnapshot(identity.collegeId);
  const search = String(q || "").toLowerCase();
  return store.fees
    .filter((record) => record.collegeId === identity.collegeId)
    .filter((record) => !classId || record.classId === slug(classId))
    .filter((record) => !academicYear || record.academicYear === academicYear)
    .filter((record) => !search || [record.studentName, record.enrollmentNo].some((field) => String(field || "").toLowerCase().includes(search)))
    .map((record) => feeView(record, snapshot))
    .filter((record) => !status || record.status === status)
    .sort((a, b) => b.outstanding - a.outstanding);
}

export async function feeSummary(identity, { academicYear = "" } = {}) {
  const rows = await listFees(identity, { academicYear });
  const byClass = new Map();
  for (const row of rows) {
    const key = row.className || "Unassigned";
    if (!byClass.has(key)) byClass.set(key, { className: key, students: 0, payable: 0, paid: 0, outstanding: 0, overdue: 0 });
    const bucket = byClass.get(key);
    bucket.students += 1;
    bucket.payable += row.payable;
    bucket.paid += row.paid;
    bucket.outstanding += row.outstanding;
    if (row.status === "overdue") bucket.overdue += 1;
  }
  const round = (value) => Math.round(value * 100) / 100;
  return {
    students: rows.length,
    payable: round(rows.reduce((sum, row) => sum + row.payable, 0)),
    collected: round(rows.reduce((sum, row) => sum + row.paid, 0)),
    outstanding: round(rows.reduce((sum, row) => sum + row.outstanding, 0)),
    overdue: rows.filter((row) => row.status === "overdue").length,
    fullyPaid: rows.filter((row) => row.status === "paid").length,
    byClass: [...byClass.values()].map((bucket) => ({
      ...bucket,
      payable: round(bucket.payable),
      paid: round(bucket.paid),
      outstanding: round(bucket.outstanding),
    })).sort((a, b) => a.className.localeCompare(b.className)),
    rows,
  };
}

export async function upsertFee(identity, body = {}) {
  await ensureStore();
  const snapshot = await registerSnapshot(identity.collegeId);
  const studentId = text(body.studentId, { required: true, field: "Student id", max: 60 });
  const student = snapshot.students.find((entry) => entry.id === studentId);
  if (!student) throw new ErpError("That student is not in the college register.", 404);
  const heads = (Array.isArray(body.heads) && body.heads.length ? body.heads : [{ name: "Tuition", amount: body.total }])
    .map((head) => ({ name: text(head?.name, { required: true, field: "Fee head", max: 60 }), amount: money(head?.amount, "Fee amount") }));
  const total = money(body.total ?? heads.reduce((sum, head) => sum + head.amount, 0), "Total fee");
  if (total <= 0) throw new ErpError("A fee record needs a total above zero.", 422);
  const installments = (Array.isArray(body.installments) && body.installments.length
    ? body.installments
    : [{ label: "Full payment", amount: total, dueDate: body.dueDate || now().slice(0, 10) }]
  ).map((entry, index) => ({
    id: randomUUID(),
    label: text(entry?.label, { max: 60 }) || `Installment ${index + 1}`,
    amount: money(entry?.amount, "Installment amount"),
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(entry?.dueDate || "")) ? entry.dueDate : now().slice(0, 10),
    paid: money(entry?.paid, "Paid amount"),
    paidAt: entry?.paid ? now() : null,
    method: text(entry?.method, { max: 40 }),
    reference: text(entry?.reference, { max: 60 }),
  }));
  const academicYear = text(body.academicYear, { max: 20 }) || String(new Date().getFullYear());
  const existing = store.fees.find((record) => record.collegeId === identity.collegeId && record.studentId === studentId && record.academicYear === academicYear);
  const record = existing || {
    id: randomUUID(),
    collegeId: identity.collegeId,
    studentId,
    createdAt: now(),
  };
  record.enrollmentNo = student.enrollmentNo || student.id;
  record.studentName = student.name;
  record.classId = student.classId;
  record.academicYear = academicYear;
  record.heads = heads;
  record.total = total;
  record.concession = money(body.concession, "Concession");
  record.installments = installments;
  record.updatedAt = now();
  if (!existing) store.fees.unshift(record);
  audit(identity.collegeId, identity, existing ? "fee_updated" : "fee_created", `${student.name}: ${total}`);
  await persist();
  return feeView(record, snapshot);
}

export async function recordPayment(identity, feeId, body = {}) {
  await ensureStore();
  const snapshot = await registerSnapshot(identity.collegeId);
  const record = store.fees.find((entry) => entry.collegeId === identity.collegeId && entry.id === feeId);
  if (!record) throw new ErpError("That fee record does not exist.", 404);
  const amount = money(body.amount, "Payment amount");
  if (amount <= 0) throw new ErpError("A payment must be greater than zero.", 422);
  const target = (record.installments || []).find((entry) => entry.id === body.installmentId)
    || (record.installments || []).find((entry) => Number(entry.paid || 0) < Number(entry.amount || 0));
  if (!target) throw new ErpError("Every installment on this record is already paid.", 409);
  const remaining = Math.max(0, Number(target.amount || 0) - Number(target.paid || 0));
  if (amount > remaining + 0.01) {
    throw new ErpError(`The payment is more than the ${remaining.toFixed(2)} still due on ${target.label}.`, 422);
  }
  target.paid = Math.round((Number(target.paid || 0) + amount) * 100) / 100;
  target.paidAt = now();
  target.method = text(body.method, { max: 40 }) || target.method || "cash";
  target.reference = text(body.reference, { max: 60 }) || target.reference || "";
  record.updatedAt = now();
  audit(identity.collegeId, identity, "fee_payment", `${record.studentName}: ${amount} on ${target.label}`);
  await persist();
  return feeView(record, snapshot);
}

/* ------------------------------------------------------------------ */
/* Attendance                                                          */
/* ------------------------------------------------------------------ */

export async function listAttendance(identity, { classId = "", month = "" } = {}) {
  await ensureStore();
  const snapshot = await registerSnapshot(identity.collegeId);
  return store.attendance
    .filter((record) => record.collegeId === identity.collegeId)
    .filter((record) => !classId || record.classId === slug(classId))
    .filter((record) => !month || record.month === month)
    .map((record) => ({
      ...record,
      className: classNameOf(snapshot, record.classId),
      percentage: record.total ? Math.round((record.present / record.total) * 1000) / 10 : null,
    }))
    .sort((a, b) => String(b.month).localeCompare(String(a.month)));
}

export async function saveAttendance(identity, body = {}) {
  await ensureStore();
  const snapshot = await registerSnapshot(identity.collegeId);
  const studentId = text(body.studentId, { required: true, field: "Student id", max: 60 });
  const student = snapshot.students.find((entry) => entry.id === studentId);
  if (!student) throw new ErpError("That student is not in the college register.", 404);
  const month = /^\d{4}-\d{2}$/.test(String(body.month || "")) ? body.month : now().slice(0, 7);
  const present = Number(body.present);
  const total = Number(body.total);
  if (!Number.isInteger(present) || !Number.isInteger(total) || present < 0 || total <= 0 || present > total) {
    throw new ErpError("Attendance needs whole days with present between 0 and the working days.", 422);
  }
  let record = store.attendance.find((entry) => entry.collegeId === identity.collegeId && entry.studentId === studentId && entry.month === month);
  if (!record) {
    record = { id: randomUUID(), collegeId: identity.collegeId, studentId, classId: student.classId, month };
    store.attendance.unshift(record);
  }
  record.present = present;
  record.total = total;
  record.updatedAt = now();
  audit(identity.collegeId, identity, "attendance_saved", `${student.name} ${month}: ${present}/${total}`);
  await persist();
  return { ...record, className: classNameOf(snapshot, record.classId), percentage: total ? Math.round((present / total) * 1000) / 10 : null };
}

export async function attendanceShortages(identity, { threshold = 75, classId = "" } = {}) {
  const rows = await listAttendance(identity, { classId });
  const latest = new Map();
  for (const row of rows) {
    const current = latest.get(row.studentId);
    if (!current || row.month > current.month) latest.set(row.studentId, row);
  }
  const snapshot = await registerSnapshot(identity.collegeId);
  const students = snapshot.students.map((student) => ({
    studentId: student.id,
    studentName: student.name,
    enrollmentNo: student.enrollmentNo,
    className: classNameOf(snapshot, student.classId),
    attendance: latest.get(student.id) || null,
  }));
  const withRecords = students.filter((student) => student.attendance);
  return {
    threshold,
    tracked: withRecords.length,
    untracked: students.length - withRecords.length,
    shortages: withRecords
      .filter((student) => student.attendance.percentage < threshold)
      .map((student) => ({
        studentId: student.studentId,
        studentName: student.studentName,
        enrollmentNo: student.enrollmentNo,
        className: student.className,
        month: student.attendance.month,
        percentage: student.attendance.percentage,
      }))
      .sort((a, b) => a.percentage - b.percentage),
  };
}

/* ------------------------------------------------------------------ */
/* Examination forms (read from the examination store)                 */
/* ------------------------------------------------------------------ */

export async function examFormStatus(identity, { formId = "" } = {}) {
  const snapshot = await registerSnapshot(identity.collegeId);
  const today = now().slice(0, 10);
  const forms = snapshot.forms
    .filter((form) => !formId || form.id === formId)
    .map((form) => {
      const eligible = snapshot.students.filter((student) => (form.classIds || []).includes(student.classId));
      const applications = snapshot.applications.filter((application) => application.formId === form.id);
      const submitted = new Set(applications.map((application) => application.studentId));
      const unpaid = applications.filter((application) => application.payment?.status !== "paid");
      const missing = eligible
        .filter((student) => !submitted.has(student.id))
        .map((student) => ({
          studentId: student.id,
          studentName: student.name,
          enrollmentNo: student.enrollmentNo,
          className: classNameOf(snapshot, student.classId),
        }));
      const closesAt = String(form.closesAt || "").slice(0, 10);
      return {
        formId: form.id,
        formName: form.name,
        academicYear: form.academicYear,
        examType: form.examType,
        fee: form.fee,
        opensAt: form.opensAt,
        closesAt: form.closesAt,
        closed: Boolean(closesAt) && closesAt < today,
        eligible: eligible.length,
        submitted: applications.length,
        missing: missing.length,
        feePending: unpaid.length,
        missingStudents: missing,
        unpaidStudents: unpaid.map((application) => ({
          studentId: application.studentId,
          studentName: application.studentName,
          enrollmentNo: application.enrollmentNo,
          className: application.className,
          status: application.payment?.status || "pending",
          applicationStatus: application.status,
        })),
      };
    })
    .sort((a, b) => String(b.closesAt).localeCompare(String(a.closesAt)));
  return {
    forms,
    totals: {
      forms: forms.length,
      eligible: forms.reduce((sum, form) => sum + form.eligible, 0),
      submitted: forms.reduce((sum, form) => sum + form.submitted, 0),
      missing: forms.reduce((sum, form) => sum + form.missing, 0),
      feePending: forms.reduce((sum, form) => sum + form.feePending, 0),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Student and faculty statistics                                      */
/* ------------------------------------------------------------------ */

export async function studentStats(identity) {
  const snapshot = await registerSnapshot(identity.collegeId);
  const fees = await listFees(identity);
  const feesByStudent = new Map(fees.map((fee) => [fee.studentId, fee]));
  const attendance = await attendanceShortages(identity);
  const shortageIds = new Set(attendance.shortages.map((row) => row.studentId));
  const byClass = snapshot.classes.map((klass) => {
    const students = snapshot.students.filter((student) => student.classId === klass.id);
    return {
      classId: klass.id,
      className: klass.name,
      students: students.length,
      withFeeRecord: students.filter((student) => feesByStudent.has(student.id)).length,
      attendanceShortage: students.filter((student) => shortageIds.has(student.id)).length,
    };
  });
  return {
    total: snapshot.students.length,
    classes: snapshot.classes.length,
    teachers: snapshot.teachers.length,
    withFeeRecord: snapshot.students.filter((student) => feesByStudent.has(student.id)).length,
    withoutFeeRecord: snapshot.students.filter((student) => !feesByStudent.has(student.id)).length,
    attendanceTracked: attendance.tracked,
    attendanceShortage: attendance.shortages.length,
    byClass,
  };
}

export async function facultyStats(identity) {
  const snapshot = await registerSnapshot(identity.collegeId);
  const byClass = snapshot.classes.map((klass) => {
    const teacherIds = new Set((klass.subjects || []).map((subject) => subject.teacherId).filter(Boolean));
    return {
      classId: klass.id,
      className: klass.name,
      subjects: (klass.subjects || []).length,
      teachers: teacherIds.size,
      unassigned: (klass.subjects || []).filter((subject) => !subject.teacherId).length,
    };
  });
  return {
    teachers: snapshot.teachers.length,
    subjects: snapshot.classes.reduce((sum, klass) => sum + (klass.subjects || []).length, 0),
    unassignedSubjects: byClass.reduce((sum, row) => sum + row.unassigned, 0),
    byClass,
    rows: snapshot.teachers.map((teacher) => ({
      teacherId: teacher.id,
      teacherName: teacher.name,
      classes: snapshot.classes.filter((klass) => (klass.subjects || []).some((subject) => subject.teacherId === teacher.id)).map((klass) => klass.name),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Housekeeping                                                        */
/* ------------------------------------------------------------------ */

export async function erpAudit(identity, limit = 100) {
  await ensureStore();
  return store.audit
    .filter((entry) => entry.collegeId === identity.collegeId)
    .slice(0, Math.max(1, Math.min(Number(limit) || 100, 500)));
}

export async function erpOverview(identity) {
  await ensureStore();
  const admissions = await admissionStats(identity);
  const fees = await feeSummary(identity);
  const exams = await examFormStatus(identity);
  const students = await studentStats(identity);
  return {
    admissions: { total: admissions.total, pending: admissions.pending, documentsPending: admissions.documentsPending },
    fees: { students: fees.students, outstanding: fees.outstanding, collected: fees.collected, overdue: fees.overdue },
    exams: exams.totals,
    students: { total: students.total, attendanceShortage: students.attendanceShortage, withoutFeeRecord: students.withoutFeeRecord },
    academicYear: new Date().getFullYear(),
  };
}
