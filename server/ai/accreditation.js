// Accreditation and compliance intelligence: which frameworks apply to this
// institution, what each criterion needs, what the ERP already knows, what evidence
// exists, and what is still missing. The framework descriptions are reference data
// (criterion names and the kind of evidence each one asks for); the readiness
// numbers are computed from real records, never invented.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { admissionStats, examFormStatus, facultyStats, feeSummary, registerSnapshot, studentStats } from "../erp.js";

const STORE_DIR = process.env.ERP_STORE_DIR || path.join(process.cwd(), "server", "data");
const STORE_FILE = path.join(STORE_DIR, "accreditation.json");

export const FRAMEWORKS = [
  {
    id: "naac",
    label: "NAAC",
    kind: "accreditation",
    appliesWhen: "Higher-education institution seeking or holding NAAC accreditation.",
    cycle: "5 years",
    criteria: [
      { id: "1", title: "Curricular Aspects", asks: "Curriculum design and development, academic flexibility, curriculum enrichment, feedback system." },
      { id: "2", title: "Teaching-Learning and Evaluation", asks: "Student enrolment and profile, teaching staff, ICT tools, examination and assessment reforms." },
      { id: "3", title: "Research, Innovations and Extension", asks: "Research funding, publications, consultancy, extension and outreach activities." },
      { id: "4", title: "Infrastructure and Learning Resources", asks: "Physical facilities, library, IT infrastructure, maintenance and campus life." },
      { id: "5", title: "Student Support and Progression", asks: "Scholarships, progression to higher education, placement, student participation and support." },
      { id: "6", title: "Governance, Leadership and Management", asks: "Institutional vision, strategy deployment, faculty welfare, financial management, IQAC." },
      { id: "7", title: "Institutional Values and Best Practices", asks: "Gender equity, environmental consciousness, inclusion, constitutional obligations, best practices." },
    ],
  },
  {
    id: "nba",
    label: "NBA",
    kind: "accreditation",
    appliesWhen: "Engineering or technology programme applying for NBA programme accreditation.",
    cycle: "3 years",
    criteria: [
      { id: "1", title: "Vision, Mission and Programme Educational Objectives", asks: "Published PEOs and their attainment process." },
      { id: "2", title: "Programme Curriculum and Teaching-Learning Processes", asks: "Curriculum structure, gaps, delivery and internship." },
      { id: "3", title: "Course Outcomes and Programme Outcomes", asks: "CO/PO mapping and attainment evidence." },
      { id: "4", title: "Students' Performance", asks: "Admission, enrolment, results, placement and higher studies." },
      { id: "5", title: "Faculty Information and Contributions", asks: "Faculty strength, qualifications, publications and development." },
      { id: "6", title: "Facilities and Technical Support", asks: "Laboratories, computing facilities and maintenance." },
    ],
  },
  {
    id: "ugc",
    label: "UGC",
    kind: "compliance",
    appliesWhen: "University Grants Commission recognition and returns.",
    cycle: "Annual",
    criteria: [
      { id: "1", title: "Recognition and Affiliation", asks: "UGC recognition status, affiliation letters and renewal dates." },
      { id: "2", title: "Academic Returns", asks: "Programme, enrolment and faculty returns for the reporting year." },
      { id: "3", title: "Financial and Service Records", asks: "Fee structure approval and service records." },
    ],
  },
  {
    id: "aicte",
    label: "AICTE",
    kind: "compliance",
    appliesWhen: "Technical institution approved by AICTE (engineering, pharmacy, management, architecture).",
    cycle: "Annual (EOA)",
    criteria: [
      { id: "1", title: "Approval and Intake", asks: "Approved intake, sanctioned programmes and EOA validity." },
      { id: "2", title: "Faculty and Infrastructure Norms", asks: "Faculty cadre ratio, land, built-up area and laboratories." },
      { id: "3", title: "Student and Financial Records", asks: "Admissions against intake, fee regulation and refund records." },
    ],
  },
  {
    id: "nirf",
    label: "NIRF",
    kind: "ranking",
    appliesWhen: "Institution choosing to submit NIRF ranking data (voluntary).",
    cycle: "Annual",
    criteria: [
      { id: "1", title: "Teaching, Learning and Resources", asks: "Faculty-student ratio, qualifications, financial resources." },
      { id: "2", title: "Research and Professional Practice", asks: "Publications, patents, projects and consultancy." },
      { id: "3", title: "Graduation Outcomes", asks: "Placement, higher studies and median salary." },
      { id: "4", title: "Outreach and Inclusivity", asks: "Regional representation, women, economically disadvantaged students." },
      { id: "5", title: "Perception", asks: "Peer and employer perception survey." },
    ],
  },
  {
    id: "aishe",
    label: "AISHE",
    kind: "statistical",
    appliesWhen: "Every recognised higher-education institution submits the AISHE return.",
    cycle: "Annual",
    criteria: [
      { id: "1", title: "Institution Profile", asks: "Type, management, recognition and address." },
      { id: "2", title: "Student Enrolment", asks: "Programme-wise enrolment by year, gender and category." },
      { id: "3", title: "Faculty and Non-teaching Staff", asks: "Staff strength, qualification and gender." },
    ],
  },
  {
    id: "university",
    label: "University reporting",
    kind: "affiliation",
    appliesWhen: "Affiliated college submitting the university's own returns and inspection documents.",
    cycle: "As configured",
    criteria: [
      { id: "1", title: "Affiliation and Enrolment", asks: "Affiliation status, sanctioned intake, enrolment by class." },
      { id: "2", title: "Examination and Results", asks: "Examination forms, results and analysis." },
      { id: "3", title: "Faculty and Infrastructure", asks: "Faculty list, workload and facilities." },
      { id: "4", title: "College Development", asks: "Development plan, academic calendar compliance." },
    ],
  },
  {
    id: "board",
    label: "Education board",
    kind: "affiliation",
    appliesWhen: "School or junior college reporting to a state or national board.",
    cycle: "Annual",
    criteria: [
      { id: "1", title: "Student Registration", asks: "Board registration records and eligibility." },
      { id: "2", title: "Examination Forms", asks: "Board examination forms and fee status." },
      { id: "3", title: "Performance and Practical Records", asks: "Subject-wise results, practical and internal assessment records." },
    ],
  },
];

// Each metric says where its number comes from. `source` names a real ERP query;
// `manual` metrics cannot be derived from the register and need a human figure plus
// evidence, which is exactly what the readiness report tells the coordinator.
export const METRICS = {
  naac: [
    { id: "2.1", criterion: "2", title: "Number of students on roll", required: "Students enrolled in the reporting year", source: "students.total", evidence: ["Enrolment register"] },
    { id: "2.2", criterion: "2", title: "Number of teaching staff", required: "Sanctioned and filled teaching posts", source: "faculty.total", evidence: ["Faculty list"] },
    { id: "2.3", criterion: "2", title: "Student-teacher ratio", required: "Computed from enrolment and filled posts", source: "students.teacherRatio", evidence: [] },
    { id: "2.4", criterion: "2", title: "Examination results published", required: "Result status per examination", source: "exams.published", evidence: ["Result gazette"] },
    { id: "3.1", criterion: "3", title: "Research publications", required: "Peer-reviewed publications in the year", source: "manual", evidence: ["Publication list", "Scopus/WoS screenshot"] },
    { id: "3.2", criterion: "3", title: "Research funding", required: "Sanctioned projects and amount", source: "manual", evidence: ["Sanction letters"] },
    { id: "4.1", criterion: "4", title: "Classrooms and laboratories", required: "Room count and laboratory inventory", source: "manual", evidence: ["Infrastructure register"] },
    { id: "4.2", criterion: "4", title: "Library holdings", required: "Titles and volumes", source: "manual", evidence: ["Library catalogue"] },
    { id: "5.1", criterion: "5", title: "Students receiving scholarships", required: "Count and scheme", source: "manual", evidence: ["Scholarship orders"] },
    { id: "5.2", criterion: "5", title: "Placement and progression", required: "Placed and higher-study counts", source: "manual", evidence: ["Placement report"] },
    { id: "6.1", criterion: "6", title: "Faculty welfare measures", required: "Policy and implementation evidence", source: "manual", evidence: ["Policy documents"] },
    { id: "7.1", criterion: "7", title: "Gender equity and inclusion", required: "Activities and representation", source: "manual", evidence: ["Activity reports"] },
  ],
  nba: [
    { id: "1.1", criterion: "1", title: "Programme intake", required: "Sanctioned intake per programme", source: "admissions.total", evidence: ["Approval letter"] },
    { id: "4.1", criterion: "4", title: "Admission and enrolment", required: "Admitted versus sanctioned seats", source: "admissions.stats", evidence: ["Admission register"] },
    { id: "5.1", criterion: "5", title: "Faculty qualification", required: "Faculty with Ph.D. and experience", source: "manual", evidence: ["Faculty resumes"] },
    { id: "3.1", criterion: "3", title: "CO/PO attainment", required: "Attainment sheets per course", source: "manual", evidence: ["Attainment records"] },
  ],
  ugc: [
    { id: "1.1", criterion: "1", title: "Recognition and affiliation", required: "Current affiliation letters", source: "manual", evidence: ["Affiliation certificate"] },
    { id: "2.1", criterion: "2", title: "Enrolment return", required: "Programme-wise enrolment", source: "students.total", evidence: ["Enrolment return"] },
    { id: "2.2", criterion: "2", title: "Faculty return", required: "Faculty list for the year", source: "faculty.total", evidence: ["Faculty return"] },
  ],
  aicte: [
    { id: "1.1", criterion: "1", title: "Approved intake", required: "Sanctioned intake against admission", source: "admissions.stats", evidence: ["EOA letter"] },
    { id: "2.1", criterion: "2", title: "Faculty cadre ratio", required: "Cadre-wise faculty count", source: "faculty.total", evidence: ["Faculty list"] },
    { id: "3.1", criterion: "3", title: "Fee regulation records", required: "Fee structure and receipts", source: "fees.collection", evidence: ["Fee structure approval"] },
  ],
  nirf: [
    { id: "1.1", criterion: "1", title: "Faculty-student ratio", required: "Computed ratio", source: "students.teacherRatio", evidence: [] },
    { id: "3.1", criterion: "3", title: "Graduation outcomes", required: "Placed and higher-study counts", source: "manual", evidence: ["Placement data"] },
    { id: "4.1", criterion: "4", title: "Inclusivity", required: "Regional and category representation", source: "students.total", evidence: [] },
  ],
  aishe: [
    { id: "2.1", criterion: "2", title: "Student enrolment", required: "Programme-wise enrolment", source: "students.total", evidence: ["Enrolment register"] },
    { id: "3.1", criterion: "3", title: "Teaching staff", required: "Staff strength", source: "faculty.total", evidence: ["Staff return"] },
  ],
  university: [
    { id: "1.1", criterion: "1", title: "Enrolment by class", required: "Class-wise enrolment", source: "students.byClass", evidence: ["Enrolment register"] },
    { id: "2.1", criterion: "2", title: "Examination forms", required: "Submitted versus eligible", source: "exams.forms", evidence: ["Form register"] },
    { id: "3.1", criterion: "3", title: "Faculty and workload", required: "Faculty with subject allocation", source: "faculty.total", evidence: ["Workload statement"] },
  ],
  board: [
    { id: "1.1", criterion: "1", title: "Student registration", required: "Registered students", source: "students.total", evidence: ["Registration list"] },
    { id: "2.1", criterion: "2", title: "Examination forms and fees", required: "Form and fee status", source: "exams.forms", evidence: ["Board forms"] },
    { id: "3.1", criterion: "3", title: "Performance records", required: "Subject-wise results", source: "exams.published", evidence: ["Result sheet"] },
  ],
};

const EMPTY = { institutions: {}, evidence: [] };
let store = null;
let writeChain = Promise.resolve();

async function ensureStore() {
  if (store) return store;
  try {
    const parsed = JSON.parse(await readFile(STORE_FILE, "utf8"));
    store = { ...structuredClone(EMPTY), ...parsed };
  } catch {
    store = structuredClone(EMPTY);
  }
  if (!Array.isArray(store.evidence)) store.evidence = [];
  if (!store.institutions || typeof store.institutions !== "object") store.institutions = {};
  return store;
}

function persist() {
  writeChain = writeChain.then(async () => {
    await mkdir(STORE_DIR, { recursive: true });
    const temporary = `${STORE_FILE}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify(store, null, 2));
    await rename(temporary, STORE_FILE);
  }).catch((error) => console.error("Could not save the accreditation store.", error));
  return writeChain;
}

function now() {
  return new Date().toISOString();
}

export function frameworkById(id) {
  return FRAMEWORKS.find((framework) => framework.id === String(id || "").toLowerCase()) || null;
}

/* ------------------------------------------------------------------ */
/* Institution profile                                                 */
/* ------------------------------------------------------------------ */

export const INSTITUTION_TYPES = ["school", "junior-college", "college", "university", "institute"];

export async function getInstitution(identity) {
  await ensureStore();
  return store.institutions[identity.collegeId] || {
    collegeId: identity.collegeId,
    name: "",
    type: "",
    programmes: [],
    recognitions: [],
    university: "",
    board: "",
    academicYear: String(new Date().getFullYear()),
    naacCycle: "",
    updatedAt: null,
  };
}

export async function saveInstitution(identity, body = {}) {
  await ensureStore();
  const current = await getInstitution(identity);
  const clean = (value) => String(value || "").trim().slice(0, 200);
  const list = (value) => (Array.isArray(value) ? value : []).map((entry) => String(entry).trim().slice(0, 80)).filter(Boolean).slice(0, 20);
  const type = INSTITUTION_TYPES.includes(body.type) ? body.type : current.type;
  const record = {
    ...current,
    name: body.name !== undefined ? clean(body.name) : current.name,
    type,
    programmes: body.programmes !== undefined ? list(body.programmes) : current.programmes,
    recognitions: body.recognitions !== undefined ? list(body.recognitions) : current.recognitions,
    university: body.university !== undefined ? clean(body.university) : current.university,
    board: body.board !== undefined ? clean(body.board) : current.board,
    academicYear: body.academicYear !== undefined ? clean(body.academicYear) : current.academicYear,
    naacCycle: body.naacCycle !== undefined ? clean(body.naacCycle) : current.naacCycle,
    updatedAt: now(),
  };
  store.institutions[identity.collegeId] = record;
  await persist();
  return record;
}

// Applicability is decided from the profile, not assumed. Anything the profile does
// not establish is reported as "confirm", so a college never gets a NAAC checklist
// merely because the software can print one.
export async function applicableFrameworks(identity) {
  const institution = await getInstitution(identity);
  const recognitions = institution.recognitions.map((entry) => entry.toLowerCase());
  const programmes = institution.programmes.map((entry) => entry.toLowerCase());
  const engineering = programmes.some((entry) => /engineer|technolog|b\.tech|m\.tech/.test(entry));
  const higherEd = ["college", "university", "institute", "junior-college"].includes(institution.type);
  const status = (id, applies, reason) => ({ id, label: frameworkById(id).label, applies, reason });

  return {
    institution,
    frameworks: [
      status("naac", higherEd, higherEd ? "Higher-education institution." : "Profile does not say this is a higher-education institution."),
      status("nba", engineering, engineering ? "Engineering programmes listed in the profile." : "No engineering programme in the profile."),
      status("aicte", recognitions.some((entry) => entry.includes("aicte")) || engineering, "Requires AICTE approval or a technical programme."),
      status("ugc", higherEd, "Higher-education institution."),
      status("nirf", higherEd, "Voluntary; higher-education institutions may submit."),
      status("aishe", Boolean(institution.type), "Every recognised institution submits AISHE."),
      status("university", Boolean(institution.university), institution.university ? `Affiliated to ${institution.university}.` : "No university named in the profile."),
      status("board", Boolean(institution.board), institution.board ? `Reports to ${institution.board}.` : "No education board named in the profile."),
    ].map((entry) => ({ ...entry, reason: entry.reason || "" })),
    needsProfile: !institution.type,
  };
}

/* ------------------------------------------------------------------ */
/* Evidence repository                                                 */
/* ------------------------------------------------------------------ */

function checksumOf(buffer) {
  return createHash("sha256").update(buffer).digest("hex").slice(0, 32);
}

export async function listEvidence(identity, { framework = "", criterion = "", academicYear = "", department = "" } = {}) {
  await ensureStore();
  return store.evidence
    .filter((record) => record.collegeId === identity.collegeId)
    .filter((record) => !framework || record.frameworks.includes(framework))
    .filter((record) => !criterion || record.criteria.includes(String(criterion)))
    .filter((record) => !academicYear || record.academicYear === academicYear)
    .filter((record) => !department || record.department === department)
    .sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)));
}

export async function addEvidence(identity, body = {}) {
  await ensureStore();
  const title = String(body.title || "").trim().slice(0, 160);
  if (!title) {
    const error = new Error("Give the evidence a title so a reviewer can find it.");
    error.statusCode = 422;
    throw error;
  }
  const frameworks = (Array.isArray(body.frameworks) ? body.frameworks : [body.framework])
    .map((entry) => String(entry || "").toLowerCase())
    .filter((entry) => frameworkById(entry));
  if (!frameworks.length) {
    const error = new Error(`Name the framework this evidence supports (${FRAMEWORKS.map((entry) => entry.id).join(", ")}).`);
    error.statusCode = 422;
    throw error;
  }
  const criteria = (Array.isArray(body.criteria) ? body.criteria : [body.criterion])
    .map((entry) => String(entry || "").trim())
    .filter(Boolean)
    .slice(0, 12);
  const buffer = body.fileBase64 ? Buffer.from(String(body.fileBase64), "base64") : null;
  const checksum = buffer ? checksumOf(buffer) : null;
  const duplicate = checksum
    ? store.evidence.find((record) => record.collegeId === identity.collegeId && record.checksum === checksum)
    : null;
  const record = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    title,
    docType: String(body.docType || "supporting document").slice(0, 60),
    frameworks,
    criteria,
    academicYear: String(body.academicYear || "").slice(0, 20),
    department: String(body.department || "").slice(0, 80),
    expiryDate: /^\d{4}-\d{2}-\d{2}$/.test(String(body.expiryDate || "")) ? body.expiryDate : null,
    fileName: String(body.filename || "").slice(0, 200),
    size: buffer ? buffer.byteLength : 0,
    checksum,
    status: "pending",
    validatedBy: null,
    validatedAt: null,
    duplicateOf: duplicate ? duplicate.id : null,
    version: 1,
    history: [],
    uploadedBy: identity.userId,
    uploadedAt: now(),
  };
  store.evidence.unshift(record);
  await persist();
  return record;
}

export async function validateEvidence(identity, evidenceId, body = {}) {
  await ensureStore();
  const record = store.evidence.find((entry) => entry.collegeId === identity.collegeId && entry.id === evidenceId);
  if (!record) {
    const error = new Error("That evidence record does not exist.");
    error.statusCode = 404;
    throw error;
  }
  const status = ["pending", "validated", "rejected"].includes(body.status) ? body.status : "validated";
  record.history.push({ at: now(), by: identity.userId, status: record.status, note: String(body.note || "").slice(0, 200) });
  record.status = status;
  record.validatedBy = status === "validated" ? identity.userId : null;
  record.validatedAt = status === "validated" ? now() : null;
  await persist();
  return record;
}

export async function deleteEvidence(identity, evidenceId) {
  await ensureStore();
  const before = store.evidence.length;
  store.evidence = store.evidence.filter((entry) => !(entry.collegeId === identity.collegeId && entry.id === evidenceId));
  if (store.evidence.length === before) {
    const error = new Error("That evidence record does not exist.");
    error.statusCode = 404;
    throw error;
  }
  await persist();
  return { deleted: true };
}

export async function expiringEvidence(identity, days = 60) {
  const rows = await listEvidence(identity);
  const limit = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  return rows.filter((record) => record.expiryDate && record.expiryDate <= limit);
}

/* ------------------------------------------------------------------ */
/* Readiness                                                           */
/* ------------------------------------------------------------------ */

async function metricValue(identity, source, snapshot) {
  switch (source) {
    case "students.total": {
      const stats = await studentStats(identity);
      return { value: stats.total, detail: `${stats.classes} classes` };
    }
    case "students.byClass": {
      const stats = await studentStats(identity);
      return { value: stats.byClass.reduce((sum, row) => sum + row.students, 0), detail: stats.byClass.map((row) => `${row.className}: ${row.students}`).join(", ") };
    }
    case "students.teacherRatio": {
      const students = await studentStats(identity);
      const faculty = await facultyStats(identity);
      const ratio = faculty.teachers ? Math.round((students.total / faculty.teachers) * 10) / 10 : null;
      return { value: ratio, detail: `${students.total} students / ${faculty.teachers} teachers` };
    }
    case "faculty.total": {
      const faculty = await facultyStats(identity);
      return { value: faculty.teachers, detail: `${faculty.subjects} subjects, ${faculty.unassignedSubjects} unassigned` };
    }
    case "admissions.total": {
      const stats = await admissionStats(identity);
      return { value: stats.total, detail: `${stats.admitted} admitted, ${stats.pending} pending` };
    }
    case "admissions.stats": {
      const stats = await admissionStats(identity);
      return { value: stats.admitted, detail: `${stats.pending} pending, ${stats.documentsPending} with documents pending` };
    }
    case "fees.collection": {
      const fees = await feeSummary(identity);
      return { value: fees.collected, detail: `${fees.students} fee records, ${fees.overdue} overdue` };
    }
    case "exams.forms": {
      const exams = await examFormStatus(identity);
      return { value: exams.totals.submitted, detail: `${exams.totals.missing} not submitted, ${exams.totals.feePending} fee pending` };
    }
    case "exams.published": {
      const shared = await registerSnapshot(identity.collegeId);
      const published = shared.forms.filter((form) => form.state === "published" || form.status === "published").length;
      return { value: published, detail: `${shared.forms.length} examination forms` };
    }
    case "manual":
      return { value: null, detail: "Not derivable from the register; enter it with evidence." };
    default:
      return { value: null, detail: `Unknown source ${source}` };
  }
}

export async function readiness(identity, frameworkId = "naac") {
  const framework = frameworkById(frameworkId);
  if (!framework) {
    const error = new Error(`Unknown framework "${frameworkId}".`);
    error.statusCode = 404;
    throw error;
  }
  const snapshot = await registerSnapshot(identity.collegeId);
  const evidence = await listEvidence(identity, { framework: framework.id });
  const metrics = METRICS[framework.id] || [];
  const rows = [];
  for (const metric of metrics) {
    const computed = await metricValue(identity, metric.source, snapshot);
    const supporting = evidence.filter((record) => record.criteria.includes(metric.criterion));
    const validated = supporting.filter((record) => record.status === "validated");
    const hasData = computed.value !== null && computed.value !== undefined;
    const hasEvidence = validated.length > 0;
    const status = hasData && hasEvidence ? "ready" : hasData ? "data-only" : hasEvidence ? "evidence-only" : "missing";
    rows.push({
      id: metric.id,
      criterion: metric.criterion,
      criterionTitle: framework.criteria.find((entry) => entry.id === metric.criterion)?.title || metric.criterion,
      title: metric.title,
      required: metric.required,
      source: metric.source,
      value: computed.value,
      detail: computed.detail,
      evidenceRequired: metric.evidence,
      evidence: supporting.map((record) => ({ id: record.id, title: record.title, status: record.status, academicYear: record.academicYear })),
      status,
    });
  }
  const criteria = framework.criteria.map((criterion) => {
    const criterionRows = rows.filter((row) => row.criterion === criterion.id);
    return {
      id: criterion.id,
      title: criterion.title,
      asks: criterion.asks,
      metrics: criterionRows.length,
      ready: criterionRows.filter((row) => row.status === "ready").length,
      dataOnly: criterionRows.filter((row) => row.status === "data-only").length,
      evidenceOnly: criterionRows.filter((row) => row.status === "evidence-only").length,
      missing: criterionRows.filter((row) => row.status === "missing").length,
      pendingActions: criterionRows
        .filter((row) => row.status !== "ready")
        .map((row) => (row.value === null
          ? `Record ${row.required.toLowerCase()} and upload evidence (${row.evidenceRequired.join(", ") || "supporting document"}).`
          : `Upload validated evidence for ${row.title.toLowerCase()} (${row.evidenceRequired.join(", ") || "supporting document"}).`)),
    };
  });
  const ready = rows.filter((row) => row.status === "ready").length;
  return {
    framework: { id: framework.id, label: framework.label, cycle: framework.cycle },
    score: rows.length ? Math.round((ready / rows.length) * 100) : 0,
    metrics: rows,
    criteria,
    evidence: {
      total: evidence.length,
      validated: evidence.filter((record) => record.status === "validated").length,
      pending: evidence.filter((record) => record.status === "pending").length,
      duplicates: evidence.filter((record) => record.duplicateOf).length,
    },
    generatedAt: now(),
    disclaimer: "Readiness is computed from records in this system and validated evidence only. It is not an accreditation score and must be reviewed by the institution before submission.",
  };
}

// Criterion-level detail for an IQAC review meeting: what the framework asks for,
// what the register supplies, which documents are validated, who is expected to own
// the criterion, and the actions still open. Owners are suggestions, not assignments.
const NAAC_OWNERS = {
  "1": "Curriculum committee",
  "2": "Academic office",
  "3": "Research cell",
  "4": "Infrastructure committee",
  "5": "Student support office",
  "6": "Governance and HR",
  "7": "Equity and inclusion committee",
};

export async function criterionDetail(identity, frameworkId = "naac", criterionId = "") {
  const framework = frameworkById(frameworkId);
  if (!framework) {
    const error = new Error(`Unknown framework "${frameworkId}".`);
    error.statusCode = 404;
    throw error;
  }
  const base = await readiness(identity, framework.id);
  const criteria = framework.criteria
    .filter((criterion) => !criterionId || String(criterion.id) === String(criterionId))
    .map((criterion) => {
      const metrics = base.metrics.filter((row) => String(row.criterion) === String(criterion.id));
      const summary = base.criteria.find((row) => String(row.id) === String(criterion.id));
      const documents = metrics.flatMap((metric) => (metric.evidence || []).map((document) => ({
        ...document,
        metricId: metric.id,
        metricTitle: metric.title,
      })));
      const available = metrics
        .filter((metric) => metric.value !== null && metric.value !== undefined)
        .map((metric) => ({ id: metric.id, title: metric.title, value: metric.value, detail: metric.detail }));
      const missing = metrics
        .filter((metric) => metric.value === null || metric.value === undefined)
        .map((metric) => ({ id: metric.id, title: metric.title, required: metric.required, evidenceRequired: metric.evidenceRequired }));
      return {
        id: criterion.id,
        title: criterion.title,
        asks: criterion.asks,
        owner: NAAC_OWNERS[String(criterion.id)] || "Assign in IQAC",
        ownerIsSuggestion: true,
        metrics: metrics.length,
        status: !metrics.length ? "no-metrics" : summary?.missing === metrics.length ? "missing" : summary?.ready === metrics.length ? "ready" : "partial",
        available,
        missing,
        documents: documents.map((document) => ({
          id: document.id,
          title: document.title,
          metricId: document.metricId,
          status: document.status,
          academicYear: document.academicYear,
          validatedBy: document.validatedBy || null,
          validatedAt: document.validatedAt || null,
        })),
        verification: {
          validated: documents.filter((document) => document.status === "validated").length,
          pending: documents.filter((document) => document.status === "pending").length,
          rejected: documents.filter((document) => document.status === "rejected").length,
        },
        pendingActions: summary?.pendingActions || [],
      };
    });
  return {
    framework: base.framework,
    criteria,
    score: base.score,
    generatedAt: now(),
    disclaimer: "Owners are suggested functions, not assignments. Missing items are what this system cannot derive; they are not zero values.",
  };
}

// AQAR and SSR preparation are checklists of what the framework asks for plus the
// data this system already holds; the narrative itself stays with the institution.
export async function preparationChecklist(identity, frameworkId = "naac", kind = "aqar") {
  const report = await readiness(identity, frameworkId);
  const framework = frameworkById(frameworkId);
  return {
    kind: kind === "ssr" ? "ssr" : "aqar",
    framework: report.framework,
    generatedAt: report.generatedAt,
    sections: framework.criteria.map((criterion) => ({
      criterion: `${criterion.id}. ${criterion.title}`,
      asks: criterion.asks,
      dataAvailable: report.metrics.filter((row) => row.criterion === criterion.id && row.value !== null).map((row) => ({ metric: row.id, title: row.title, value: row.value })),
      evidenceAvailable: report.metrics.filter((row) => row.criterion === criterion.id).flatMap((row) => row.evidence).map((record) => record.title),
      missing: report.metrics.filter((row) => row.criterion === criterion.id && row.status !== "ready").map((row) => ({ metric: row.id, title: row.title, needs: row.evidenceRequired })),
    })),
    note: "Draft preparation aid. Every figure and claim must be checked by the institution before it is submitted.",
  };
}
