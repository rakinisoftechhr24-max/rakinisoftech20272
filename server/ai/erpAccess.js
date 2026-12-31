// Institutional roles and the capabilities that guard college ERP data. The AI
// teacher's `security.js` answers "may this person use the tutor"; this module
// answers "may this person read or change an institutional record", which is a
// different question with a different audience.
//
// Base roles stay as they are (student / teacher / admin) so every existing route
// keeps working. An institution may send a narrower institutional role in
// `x-rakini-institutional-role`; when it does, ERP checks use that role and never
// fall back to the base one, so an accreditation coordinator cannot read fees just
// because their base role is admin.
import { recordAudit } from "./security.js";

export const INSTITUTIONAL_ROLES = [
  { id: "student", label: "Student", base: "student" },
  { id: "teacher", label: "Teacher", base: "teacher" },
  { id: "hod", label: "Head of department", base: "teacher" },
  { id: "college-admin", label: "College administrator", base: "admin" },
  { id: "principal", label: "Principal", base: "admin" },
  { id: "accreditation-coordinator", label: "Accreditation coordinator", base: "admin" },
  { id: "management", label: "Institutional management", base: "admin" },
  { id: "super-admin", label: "Super administrator", base: "admin" },
];

const BASE_TO_INSTITUTIONAL = {
  student: "student",
  teacher: "teacher",
  admin: "college-admin",
};

export const ERP_CAPABILITIES = {
  "erp.assistant": ["college-admin", "principal", "management", "super-admin", "accreditation-coordinator"],
  "erp.admissions.read": ["college-admin", "principal", "management", "super-admin"],
  "erp.fees.read": ["college-admin", "principal", "management", "super-admin"],
  "erp.exams.read": ["college-admin", "principal", "management", "super-admin"],
  "erp.students.read": ["college-admin", "principal", "management", "super-admin", "hod", "teacher"],
  "erp.attendance.read": ["college-admin", "principal", "management", "super-admin", "hod", "teacher"],
  "erp.accreditation.read": ["college-admin", "principal", "management", "super-admin", "accreditation-coordinator"],
  "erp.accreditation.write": ["college-admin", "super-admin", "accreditation-coordinator"],
  "erp.records.write": ["college-admin", "super-admin"],
  "erp.reports.export": ["college-admin", "principal", "management", "super-admin", "accreditation-coordinator"],
  // Approving an AI-generated report makes it an official document, so it is kept
  // away from the role that generates it.
  "erp.reports.approve": ["principal", "super-admin"],
  "erp.templates.write": ["college-admin", "principal", "super-admin"],
  "erp.audit.read": ["college-admin", "principal", "super-admin"],
};

export function institutionalRoleOf(identity) {
  const explicit = String(identity?.institutionalRole || "").trim().toLowerCase();
  if (explicit && INSTITUTIONAL_ROLES.some((role) => role.id === explicit)) return explicit;
  return BASE_TO_INSTITUTIONAL[String(identity?.role || "").toLowerCase()] || "student";
}

export function canErp(identity, capability) {
  const allowed = ERP_CAPABILITIES[capability];
  if (!allowed) return false;
  return allowed.includes(institutionalRoleOf(identity));
}

export function requireErp(identity, capability) {
  if (canErp(identity, capability)) return;
  const error = new Error("Your role does not permit this institutional record.");
  error.statusCode = 403;
  error.code = "role_not_permitted";
  throw error;
}

export function erpCapabilitiesFor(identity) {
  return Object.entries(ERP_CAPABILITIES)
    .filter(([, roles]) => roles.includes(institutionalRoleOf(identity)))
    .map(([capability]) => capability);
}

// Reporting is read-only by default; anything that changes a record needs an
// explicit confirmation string, so a misheard voice command cannot write data.
export const CONFIRM_PHRASE = "CONFIRM";

export function requireConfirmation(body, action) {
  const given = String(body?.confirm || body?.confirmation || "").trim().toUpperCase();
  if (given !== CONFIRM_PHRASE) {
    const error = new Error(`Type ${CONFIRM_PHRASE} to ${action}. Nothing was changed.`);
    error.statusCode = 428;
    error.code = "confirmation_required";
    throw error;
  }
}

export async function auditErp(identity, action, detail, meta = {}) {
  return recordAudit(identity, `erp_${action}`, detail, meta);
}

export const ERP_ROLE_MATRIX = Object.fromEntries(
  Object.entries(ERP_CAPABILITIES).map(([capability, roles]) => [capability, [...roles]]),
);
