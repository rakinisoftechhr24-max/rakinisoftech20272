// Configurable reporting templates for university and education-board returns. A
// template does not invent data: it wraps a report that already reads real records
// and adds the framing the receiving body expects (title, signatories, period) plus
// an explicit list of what the format asks for but this system does not record.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { recordAudit } from "../security.js";

const STORE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "data");
const STORE_FILE = path.join(STORE_DIR, "report-templates.json");

export const TEMPLATES = [
  {
    id: "university-affiliation",
    label: "University affiliation report",
    framework: "university",
    report: "students-stats",
    title: "Affiliation report — programme enrolment",
    subtitle: "Submitted to the affiliating university",
    signatories: ["Principal", "Academic coordinator"],
    dataGaps: ["Affiliation file number and renewal date", "Programme-wise sanctioned intake"],
  },
  {
    id: "university-enrolment",
    label: "University enrolment return",
    framework: "university",
    report: "students-stats",
    title: "Student enrolment return",
    subtitle: "Class-wise enrolment for the reporting period",
    signatories: ["Principal"],
    dataGaps: ["Category-wise (SC/ST/OBC/EWS) split", "Gender split per programme"],
  },
  {
    id: "university-exam",
    label: "University examination report",
    framework: "university",
    report: "exams-eligibility",
    title: "Examination eligibility and form status",
    subtitle: "Students eligible for the university examination",
    signatories: ["Controller of examinations", "Principal"],
    dataGaps: ["University registration number", "Backlog history from the university portal"],
  },
  {
    id: "board-registration",
    label: "Board registration return",
    framework: "board",
    report: "students-stats",
    title: "Board registration return",
    subtitle: "Class-wise registration for the board examination",
    signatories: ["Principal"],
    dataGaps: ["Board registration number per student", "Subject combination per candidate"],
  },
  {
    id: "board-exam-forms",
    label: "Board examination form status",
    framework: "board",
    report: "exams-pending",
    title: "Board examination form status",
    subtitle: "Students who have not submitted the examination form",
    signatories: ["Examination coordinator"],
    dataGaps: ["Board portal submission receipt", "Late-fee receipts"],
  },
  {
    id: "board-performance",
    label: "Board subject performance",
    framework: "board",
    report: "exams-eligibility",
    title: "Subject-wise examination readiness",
    subtitle: "Readiness by class and subject; performance follows once results are released",
    signatories: ["Examination coordinator", "Principal"],
    dataGaps: ["Marks per subject from the board result file", "Practical examination records"],
  },
  {
    id: "naac-readiness",
    label: "NAAC readiness summary",
    framework: "naac",
    report: "naac-readiness",
    title: "NAAC readiness summary",
    subtitle: "Computed from records in this system and validated evidence only",
    signatories: ["IQAC coordinator", "Principal"],
    dataGaps: ["AQAR submission receipt", "Peer team report"],
  },
  {
    id: "naac-gaps",
    label: "NAAC data gaps",
    framework: "naac",
    report: "naac-gaps",
    title: "NAAC data gaps and pending evidence",
    subtitle: "Metrics without validated evidence",
    signatories: ["IQAC coordinator"],
    dataGaps: ["Criterion-wise evidence index approved by IQAC"],
  },
  {
    id: "nirf-data",
    label: "NIRF data readiness",
    framework: "nirf",
    report: "students-stats",
    title: "NIRF data readiness",
    subtitle: "Parameters this system can supply, and those it cannot",
    signatories: ["Institutional research cell"],
    dataGaps: ["Faculty citation and publication counts", "Graduation outcome and placement data", "Perception survey scores"],
  },
  {
    id: "aishe-return",
    label: "AISHE return",
    framework: "aishe",
    report: "students-stats",
    title: "AISHE institutional return",
    subtitle: "Enrolment figures from the college register",
    signatories: ["Principal"],
    dataGaps: ["AISHE institution code", "Programme-wise intake and pass-out counts"],
  },
];

const EDITABLE = ["title", "subtitle", "signatories", "dataGaps", "report"];

let store = null;
let writeQueue = Promise.resolve();

async function ensureStore() {
  if (store) return store;
  try {
    store = JSON.parse(await readFile(STORE_FILE, "utf8"));
  } catch {
    store = { overrides: {} };
  }
  if (!store.overrides || typeof store.overrides !== "object") store.overrides = {};
  return store;
}

function persist() {
  writeQueue = writeQueue
    .then(async () => {
      await mkdir(STORE_DIR, { recursive: true });
      await writeFile(STORE_FILE, JSON.stringify(store, null, 2));
    })
    .catch((error) => console.error("Could not save report templates.", error));
  return writeQueue;
}

export function templateById(id) {
  return TEMPLATES.find((template) => template.id === id) || null;
}

// Overrides are per institution, so two colleges can submit different formats.
export async function listTemplates(identity) {
  await ensureStore();
  const own = store.overrides[identity.collegeId] || {};
  return TEMPLATES.map((template) => ({ ...template, ...(own[template.id] || {}), id: template.id, customized: Boolean(own[template.id]) }));
}

export async function resolveTemplate(identity, templateId) {
  if (!templateId) return null;
  const list = await listTemplates(identity);
  const template = list.find((entry) => entry.id === templateId);
  if (!template) {
    const error = new Error(`Unknown template "${templateId}".`);
    error.statusCode = 404;
    throw error;
  }
  return template;
}

export async function saveTemplate(identity, templateId, body = {}) {
  await ensureStore();
  const template = templateById(templateId);
  if (!template) {
    const error = new Error(`Unknown template "${templateId}".`);
    error.statusCode = 404;
    throw error;
  }
  const current = store.overrides[identity.collegeId]?.[templateId] || {};
  const next = { ...current };
  for (const field of EDITABLE) {
    if (body[field] === undefined) continue;
    if (field === "signatories" || field === "dataGaps") {
      if (Array.isArray(body[field])) next[field] = body[field].map((line) => String(line).slice(0, 160)).filter(Boolean).slice(0, 12);
    } else {
      next[field] = String(body[field]).slice(0, 200);
    }
  }
  store.overrides[identity.collegeId] = { ...(store.overrides[identity.collegeId] || {}), [templateId]: next };
  await persist();
  await recordAudit(identity, "report_template_saved", `${templateId}: ${Object.keys(next).join(", ")}`);
  return { ...template, ...next, id: templateId, customized: true };
}
