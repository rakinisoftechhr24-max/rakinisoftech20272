const COLLEGE_ID = "riverdale-academy";
const ADMIN_ID = "admin-priya";
const ADMIN_NAME = "Priya Sharma";

export function classIdOf(className = "") {
  return String(className).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function resultIdentityHeaders({ role, teacher, student }) {
  const base = { "Content-Type": "application/json" };
  if (role === "Admin") {
    return {
      ...base,
      "x-rakini-role": "admin",
      "x-rakini-user": ADMIN_ID,
      "x-rakini-name": encodeURIComponent(ADMIN_NAME),
      "x-rakini-college": COLLEGE_ID,
      "x-rakini-classes": "[]",
    };
  }
  if (role === "Teacher" && teacher) {
    return {
      ...base,
      "x-rakini-role": "teacher",
      "x-rakini-user": teacher.id,
      "x-rakini-name": encodeURIComponent(teacher.name),
      "x-rakini-college": COLLEGE_ID,
      "x-rakini-classes": JSON.stringify((teacher.classNames || []).map(classIdOf)),
    };
  }
  if (role === "Student" && student) {
    return {
      ...base,
      "x-rakini-role": "student",
      "x-rakini-user": student.id,
      "x-rakini-name": encodeURIComponent(student.name),
      "x-rakini-college": COLLEGE_ID,
      "x-rakini-classes": JSON.stringify([classIdOf(student.className)]),
    };
  }
  return base;
}

/**
 * Builds the roster the server needs to scope results per class and subject.
 * Subjects are only sent when the caller has configured them, so an existing
 * class configuration is never wiped by a plain roster sync.
 */
export function buildRegistryPayload({ students = [], teachers = [], classes = [] }) {
  const classNames = new Set(classes.map((entry) => entry.name));
  for (const student of students) if (student.className) classNames.add(student.className);

  return {
    classes: [...classNames].map((name) => {
      const configured = classes.find((entry) => entry.name === name);
      return {
        id: classIdOf(name),
        name,
        academicYear: configured?.academicYear || "",
        ...(configured?.subjects ? { subjects: configured.subjects } : {}),
      };
    }),
    students: students.map((student) => ({
      id: student.id,
      name: student.name,
      classId: classIdOf(student.className),
      enrollmentNo: student.enrollmentNo || student.id,
      hallTicket: student.hallTicket || "",
    })),
    teachers: teachers.map((teacher) => ({
      id: teacher.id,
      name: teacher.name,
      classIds: (teacher.classNames || []).map(classIdOf),
    })),
  };
}

/** Suggests class-wise subjects from the timetable and teacher class assignments. */
export function seedSubjectsForClass({ className, teachers = [], timetableEntries = [], courses = [] }) {
  const classTeachers = teachers.filter((teacher) => (teacher.classNames || []).includes(className));
  const teacherIds = new Set(classTeachers.map((teacher) => teacher.id));
  const fromTimetable = timetableEntries.filter((entry) => teacherIds.has(entry.teacherId));
  const subjects = [];
  const seen = new Set();
  for (const entry of fromTimetable) {
    const key = `${entry.subject}|${entry.teacherId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    subjects.push({
      id: classIdOf(entry.subject),
      name: entry.subject,
      code: entry.subject.slice(0, 3).toUpperCase(),
      teacherId: entry.teacherId,
      theoryInternalMax: 25,
      theoryExternalMax: 75,
      hasPractical: false,
      practicalInternalMax: 0,
      practicalExternalMax: 0,
    });
  }
  if (!subjects.length) {
    for (const course of courses) {
      const teacher = classTeachers[0];
      if (!teacher) break;
      subjects.push({
        id: classIdOf(course.title),
        name: course.title,
        code: course.title.slice(0, 3).toUpperCase(),
        teacherId: teacher.id,
        theoryInternalMax: 25,
        theoryExternalMax: 75,
        hasPractical: false,
        practicalInternalMax: 0,
        practicalExternalMax: 0,
      });
    }
  }
  return subjects;
}

export function createResultsApi({ role, teacher, student, auth }) {
  const headers = () => (auth?.session?.access_token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${auth.session.access_token}` }
    : resultIdentityHeaders({ role, teacher, student }));

  async function request(path, options = {}) {
    const response = await fetch(`/api/results${path}`, { cache: "no-store", headers: headers(), ...options });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "The result request failed.");
    return payload;
  }

  return {
    overview: () => request("/overview"),
    config: () => request("/config"),
    saveConfig: (body) => request("/config", { method: "PUT", body: JSON.stringify(body) }),
    saveTemplate: (body) => request("/template", { method: "PUT", body: JSON.stringify(body) }),
    registry: () => request("/registry"),
    syncRegistry: (body) => request("/registry", { method: "POST", body: JSON.stringify(body) }),
    saveClassSubjects: (classId, body) => request(`/classes/${classId}/subjects`, { method: "PUT", body: JSON.stringify(body) }),
    updateStudent: (studentId, body) => request(`/students/${studentId}`, { method: "PATCH", body: JSON.stringify(body) }),
    exams: () => request("/exams"),
    createExam: (body) => request("/exams", { method: "POST", body: JSON.stringify(body) }),
    exam: (examId) => request(`/exams/${examId}`),
    updateExam: (examId, body) => request(`/exams/${examId}`, { method: "PATCH", body: JSON.stringify(body) }),
    deleteExam: (examId) => request(`/exams/${examId}`, { method: "DELETE" }),
    marks: (examId) => request(`/exams/${examId}/marks`),
    saveMarks: (examId, marks) => request(`/exams/${examId}/marks`, { method: "PUT", body: JSON.stringify({ marks }) }),
    verify: (examId) => request(`/exams/${examId}/verify`, { method: "POST" }),
    finalize: (examId) => request(`/exams/${examId}/finalize`, { method: "POST" }),
    generate: (examId) => request(`/exams/${examId}/generate`, { method: "POST" }),
    publish: (examId) => request(`/exams/${examId}/publish`, { method: "POST" }),
    results: (examId) => request(`/exams/${examId}/results`),
    ledger: (examId) => request(`/exams/${examId}/ledger`),
    analysis: (examId) => request(`/exams/${examId}/analysis`),
    audit: (examId) => request(examId ? `/exams/${examId}/audit` : "/audit"),
    corrections: (examId) => request(`/exams/${examId}/corrections`),
    requestCorrection: (examId, body) => request(`/exams/${examId}/corrections`, { method: "POST", body: JSON.stringify(body) }),
    decideCorrection: (examId, correctionId, body) => request(
      `/exams/${examId}/corrections/${correctionId}/decide`,
      { method: "POST", body: JSON.stringify(body) },
    ),
    teacherReports: () => request("/teacher/reports"),
    studentResults: () => request("/student/results"),
    async downloadLedgerXlsx(examId, fileName) {
      const response = await fetch(`/api/results/exams/${examId}/ledger.xlsx`, { headers: headers() });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "The ledger download failed.");
      }
      const blob = await response.blob();
      saveBlob(blob, fileName || "marks-ledger.xlsx");
    },
  };
}

export function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
