import { resultIdentityHeaders } from "./resultsClient";

const BASE = "/api/ai";

export function createAiApi({ role, teacher, student, auth }) {
  const headers = () => (auth?.session?.access_token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${auth.session.access_token}` }
    : resultIdentityHeaders({ role, teacher, student }));

  async function request(path, options = {}) {
    const response = await fetch(`${BASE}${path}`, { ...options, headers: headers() });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "The AI request failed.");
    return payload;
  }

  return {
    status: () => request("/status"),
    agents: () => request("/agents"),
    classify: (question) => request("/classify", { method: "POST", body: JSON.stringify({ question }) }),
    chat: (body) => request("/chat", { method: "POST", body: JSON.stringify({ ...body, stream: false }) }),
    conversations: () => request("/conversations"),
    conversation: (id) => request(`/conversations/${id}`),
    deleteConversation: (id) => request(`/conversations/${id}`, { method: "DELETE" }),
    documents: () => request("/documents"),
    uploadText: (title, text) => request("/documents", { method: "POST", body: JSON.stringify({ title, text }) }),
    uploadPdf: (title, pdfBase64) => request("/documents", { method: "POST", body: JSON.stringify({ title, pdfBase64 }) }),
    deleteDocument: (id) => request(`/documents/${id}`, { method: "DELETE" }),
    createQuiz: (body) => request("/quiz", { method: "POST", body: JSON.stringify(body) }),
    gradeQuiz: (id, body) => request(`/quiz/${id}/grade`, { method: "POST", body: JSON.stringify(body) }),
    profile: () => request("/profile"),
    saveProfile: (body) => request("/profile", { method: "PUT", body: JSON.stringify(body) }),
    progress: () => request("/progress"),
    tools: () => request("/tools"),
    verify: (body) => request("/verify", { method: "POST", body: JSON.stringify(body) }),
    diagram: (body) => request("/diagram", { method: "POST", body: JSON.stringify(body) }),
    speech: (body) => request("/speech", { method: "POST", body: JSON.stringify(body) }),
    voices: () => request("/voices"),
    announce: (body) => request("/tts", { method: "POST", body: JSON.stringify(body) }),
    access: () => request("/access"),
    saveSubjects: (body) => request("/access", { method: "PUT", body: JSON.stringify(body) }),
    admin: {
      providers: () => request("/admin/providers"),
      saveProvider: (body) => request("/admin/providers", { method: "PUT", body: JSON.stringify(body) }),
      testProvider: (body) => request("/admin/providers/test", { method: "POST", body: JSON.stringify(body) }),
      allocations: () => request("/admin/allocations"),
      allocate: (userId, body) => request(`/admin/allocations/${encodeURIComponent(userId)}`, { method: "PUT", body: JSON.stringify(body) }),
      clearAllocation: (userId) => request(`/admin/allocations/${encodeURIComponent(userId)}`, { method: "DELETE" }),
    },
    languages: () => request("/languages"),
    detectLanguage: (question) => request("/language/detect", { method: "POST", body: JSON.stringify({ question }) }),
    securityMatrix: () => request("/security/matrix"),
    audit: (limit = 100) => request(`/audit?limit=${limit}`),
    exportData: () => request("/privacy/export"),
    deleteData: (confirmation) => request("/privacy/delete", { method: "POST", body: JSON.stringify({ confirmation }) }),
    teacher: {
      createLessonPlan: (body) => request("/teacher/lesson-plan", { method: "POST", body: JSON.stringify(body) }),
      lessonPlans: () => request("/teacher/lesson-plans"),
      deleteLessonPlan: (id) => request(`/teacher/lesson-plans/${id}`, { method: "DELETE" }),
      createQuestionPaper: (body) => request("/teacher/question-paper", { method: "POST", body: JSON.stringify(body) }),
      questionPapers: () => request("/teacher/question-papers"),
      createAssignment: (body) => request("/teacher/assignments", { method: "POST", body: JSON.stringify(body) }),
      assignments: () => request("/teacher/assignments"),
      evaluate: (body) => request("/teacher/evaluate", { method: "POST", body: JSON.stringify(body) }),
      evaluations: () => request("/teacher/evaluations"),
      report: ({ studentIds = [], days = 30 } = {}) => request(`/teacher/report?days=${days}${studentIds.length ? `&studentIds=${encodeURIComponent(studentIds.join(","))}` : ""}`),
    },

    async streamChat({ question, mode, conversationId, language, agentId, subject, onToken, signal }) {
      const response = await fetch(`${BASE}/chat`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ question, mode, conversationId, language, agentId, subject }),
        signal,
      });
      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => ({}));
        const error = new Error(payload.error || "The AI service did not respond.");
        error.code = payload.code || "";
        error.details = payload.details || null;
        throw error;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let final = null;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let boundary = buffer.indexOf("\n\n");
        while (boundary >= 0) {
          const frame = buffer.slice(0, boundary).trim();
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf("\n\n");
          if (!frame.startsWith("data:")) continue;
          let event;
          try {
            event = JSON.parse(frame.slice(5).trim());
          } catch {
            continue;
          }
          if (event.type === "token") onToken(event.value);
          if (event.type === "done") final = event;
          if (event.type === "error") throw new Error(event.error);
        }
      }
      return final;
    },
  };
}
