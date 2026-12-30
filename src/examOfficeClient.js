import { resultIdentityHeaders } from "./resultsClient.js";

export function createExamOfficeApi({ role, teacher, student, auth }) {
  const headers = () => (auth?.session?.access_token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${auth.session.access_token}` }
    : resultIdentityHeaders({ role, teacher, student }));

  async function request(path, options = {}) {
    const response = await fetch(`/api/exams${path}`, { cache: "no-store", headers: headers(), ...options });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "The examination request failed.");
    return payload;
  }

  return {
    overview: () => request("/overview"),

    holidays: () => request("/holidays"),
    addHoliday: (body) => request("/holidays", { method: "POST", body: JSON.stringify(body) }),
    removeHoliday: (id) => request(`/holidays/${id}`, { method: "DELETE" }),

    forms: () => request("/forms"),
    form: (id) => request(`/forms/${id}`),
    createForm: (body) => request("/forms", { method: "POST", body: JSON.stringify(body) }),
    updateForm: (id, body) => request(`/forms/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    deleteForm: (id) => request(`/forms/${id}`, { method: "DELETE" }),

    applications: (formId) => request(`/applications${formId ? `?formId=${encodeURIComponent(formId)}` : ""}`),
    decideApplication: (id, body) => request(`/applications/${id}/decide`, { method: "POST", body: JSON.stringify(body) }),
    reopenApplication: (id, body) => request(`/applications/${id}/correction`, { method: "POST", body: JSON.stringify(body) }),

    fees: () => request("/fees"),

    hallTickets: (examId) => request(`/hall-tickets${examId ? `?examId=${encodeURIComponent(examId)}` : ""}`),
    generateHallTickets: (examId, body = {}) => request(`/exams/${examId}/hall-tickets`, { method: "POST", body: JSON.stringify(body) }),
    hallTicketTemplate: () => request("/hall-ticket-template"),
    saveHallTicketTemplate: (body) => request("/hall-ticket-template", { method: "PUT", body: JSON.stringify(body) }),

    timetable: (examId) => request(`/exams/${examId}/timetable`),
    saveTimetable: (examId, body) => request(`/exams/${examId}/timetable`, { method: "PUT", body: JSON.stringify(body) }),
    generateTimetable: (examId, body) => request(`/exams/${examId}/timetable/generate`, { method: "POST", body: JSON.stringify(body) }),
    publishTimetable: (examId) => request(`/exams/${examId}/timetable/publish`, { method: "POST" }),

    backlogs: (examId) => request(`/exams/${examId}/backlogs`),

    studentForms: () => request("/student/forms"),
    apply: (formId, body) => request(`/student/forms/${formId}/apply`, { method: "POST", body: JSON.stringify(body) }),
    studentHallTickets: () => request("/student/hall-tickets"),
    readNotification: (id) => request(`/student/notifications/${id}/read`, { method: "POST" }),
  };
}
