import { resultIdentityHeaders } from "./resultsClient";

const BASE = "/api/ai";
const ERP_BASE = "/api/erp";

const SOURCE_BY_EXTENSION = {
  pdf: "pdf", doc: "doc", docx: "docx", pptx: "pptx",
  txt: "text", md: "markdown", markdown: "markdown", csv: "csv",
  png: "image", jpg: "image", jpeg: "image", webp: "image",
  mp3: "audio", wav: "audio", m4a: "audio", ogg: "audio",
};

export function sourceTypeForFile(file) {
  const extension = String(file?.name || "").split(".").pop()?.toLowerCase();
  if (SOURCE_BY_EXTENSION[extension]) return SOURCE_BY_EXTENSION[extension];
  if (file?.type?.includes("pdf")) return "pdf";
  if (file?.type?.startsWith("image/")) return "image";
  if (file?.type?.startsWith("audio/")) return "audio";
  return "text";
}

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

  async function erpRequest(path, options = {}) {
    const response = await fetch(`${ERP_BASE}${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...headers() },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "The institutional request failed.");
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

    // A raw XHR upload is used instead of fetch so the browser reports real byte
    // progress for large PDFs and scanned files.
    uploadFile: (file, { title, shared, subject, onProgress } = {}) => new Promise((resolve, reject) => {
      const query = new URLSearchParams({
        filename: file.name,
        title: title || file.name,
        mimeType: file.type || "",
        sourceType: sourceTypeForFile(file),
      });
      if (shared) query.set("shared", "true");
      if (subject) query.set("subject", subject);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${BASE}/documents/upload?${query.toString()}`);
      for (const [key, value] of Object.entries(headers())) {
        if (key.toLowerCase() !== "content-type") xhr.setRequestHeader(key, value);
      }
      xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        let payload = {};
        try { payload = JSON.parse(xhr.responseText || "{}"); } catch { payload = {}; }
        if (xhr.status >= 200 && xhr.status < 300) resolve(payload);
        else reject(new Error(payload.error || "The upload failed."));
      };
      xhr.onerror = () => reject(new Error("The upload was interrupted. Check the connection and try again."));
      xhr.send(file);
    }),
    uploadJobs: () => request("/documents/jobs"),
    uploadJob: (id) => request(`/documents/jobs/${id}`),
    retryUpload: (id) => request(`/documents/jobs/${id}/retry`, { method: "POST" }),
    cancelUpload: (id) => request(`/documents/jobs/${id}/cancel`, { method: "POST" }),

    conceptCatalogue: () => request("/concept/catalogue"),
    conceptLesson: (body) => request("/concept", { method: "POST", body: JSON.stringify(body) }),

    practiceCatalogue: () => request("/practice/catalogue"),
    practiceChapters: (documentId) => request(`/practice/chapters/${documentId}`),
    practicePapers: () => request("/practice"),
    practicePaper: (id) => request(`/practice/${id}`),
    deletePractice: (id) => request(`/practice/${id}`, { method: "DELETE" }),
    generatePractice: (body) => request("/practice", { method: "POST", body: JSON.stringify(body) }),
    regeneratePractice: (id, body = {}) => request(`/practice/${id}/regenerate`, { method: "POST", body: JSON.stringify(body) }),
    practiceAnalytics: () => request("/practice/analytics"),
    submitPractice: (id, body) => request(`/practice/${id}/attempt`, { method: "POST", body: JSON.stringify(body) }),

    adminAssistant: {
      tools: () => request("/admin/assistant/tools"),
      ask: (body) => request("/admin/assistant", { method: "POST", body: JSON.stringify(body) }),
      run: (body) => request("/admin/assistant/report", { method: "POST", body: JSON.stringify(body) }),
      reports: () => request("/admin/reports"),
      status: (id, { template = "" } = {}) => request(`/admin/reports/${id}/status${template ? `?template=${encodeURIComponent(template)}` : ""}`),
      templates: () => request("/admin/templates"),
      saveTemplate: (id, body) => request(`/admin/templates/${id}`, { method: "PUT", body: JSON.stringify(body) }),
      approvals: () => request("/admin/approvals"),
      approve: (id, body) => request(`/admin/reports/${id}/approve`, { method: "POST", body: JSON.stringify(body) }),
      revokeApproval: (id, body) => request(`/admin/reports/${id}/approval/revoke`, { method: "POST", body: JSON.stringify(body) }),
      async downloadReport(id, format, { template = "", params = {} } = {}) {
        const query = new URLSearchParams(params);
        if (template) query.set("template", template);
        const suffix = query.toString() ? `?${query.toString()}` : "";
        const response = await fetch(`${BASE}/admin/reports/${id}.${format}${suffix}`, { headers: headers() });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload.error || "The export failed.");
        }
        return { blob: await response.blob(), status: response.headers.get("X-Report-Status") || "" };
      },
    },

    erp: {
      overview: () => erpRequest("/overview"),
      readiness: (framework = "naac") => erpRequest(`/accreditation/readiness?framework=${framework}`),
      checklist: (framework = "naac", kind = "aqar") => erpRequest(`/accreditation/checklist?framework=${framework}&kind=${kind}`),
      criteria: (framework = "naac", criterion = "") => erpRequest(`/accreditation/criteria?framework=${framework}${criterion ? `&criterion=${encodeURIComponent(criterion)}` : ""}`),
      institution: () => erpRequest("/institution"),
      saveInstitution: (body) => erpRequest("/institution", { method: "PUT", body: JSON.stringify(body) }),
      evidence: () => erpRequest("/evidence"),
      addEvidence: (body) => erpRequest("/evidence", { method: "POST", body: JSON.stringify(body) }),
      validateEvidence: (id, body) => erpRequest(`/evidence/${id}/validate`, { method: "POST", body: JSON.stringify(body) }),
      deleteEvidence: (id) => erpRequest(`/evidence/${id}`, { method: "DELETE" }),
      admissions: () => erpRequest("/admissions"),
      fees: () => erpRequest("/fees"),
      attendance: () => erpRequest("/attendance"),
      examForms: () => erpRequest("/exams/forms"),
      students: () => erpRequest("/students"),
      faculty: () => erpRequest("/faculty"),
      audit: () => erpRequest("/audit"),
      securityMatrix: () => erpRequest("/security/matrix"),
    },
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
