import {
  addHoliday,
  createForm,
  decideApplication,
  deleteForm,
  generateHallTickets,
  generateTimetable,
  getBacklogs,
  getExamOfficeOverview,
  getFeeSummary,
  getForm,
  getHallTicketTemplate,
  getStudentExams,
  getStudentHallTickets,
  getTimetable,
  listApplications,
  listForms,
  listHallTickets,
  listHolidays,
  openCorrection,
  publishTimetable,
  readNotification,
  removeHoliday,
  saveHallTicketTemplate,
  saveTimetable,
  submitApplication,
  updateForm,
} from "./examOffice.js";

function route(handler) {
  return async (req, res) => {
    try {
      const identity = await req.resultIdentity();
      const payload = await handler(identity, req);
      return res.json(payload);
    } catch (error) {
      return res.status(error.statusCode || 500).json({ error: error.message || "The examination request failed." });
    }
  };
}

export function registerExamOfficeRoutes(app, { resolveIdentity, rateLimit }) {
  app.use("/api/exams", (req, res, next) => {
    req.resultIdentity = () => resolveIdentity(req);
    next();
  });

  const limit = rateLimit;

  app.get("/api/exams/overview", limit, route((identity) => getExamOfficeOverview(identity)));

  app.get("/api/exams/holidays", limit, route((identity) => listHolidays(identity)));
  app.post("/api/exams/holidays", limit, route((identity, req) => addHoliday(identity, req.body || {})));
  app.delete("/api/exams/holidays/:holidayId", limit, route((identity, req) => removeHoliday(identity, req.params.holidayId)));

  app.get("/api/exams/forms", limit, route((identity) => listForms(identity)));
  app.post("/api/exams/forms", limit, route((identity, req) => createForm(identity, req.body || {})));
  app.get("/api/exams/forms/:formId", limit, route((identity, req) => getForm(identity, req.params.formId)));
  app.patch("/api/exams/forms/:formId", limit, route((identity, req) => updateForm(identity, req.params.formId, req.body || {})));
  app.delete("/api/exams/forms/:formId", limit, route((identity, req) => deleteForm(identity, req.params.formId)));

  app.get("/api/exams/applications", limit, route((identity, req) => listApplications(identity, String(req.query.formId || ""))));
  app.post("/api/exams/applications/:applicationId/decide", limit, route((identity, req) => decideApplication(identity, req.params.applicationId, req.body || {})));
  app.post("/api/exams/applications/:applicationId/correction", limit, route((identity, req) => openCorrection(identity, req.params.applicationId, req.body || {})));

  app.get("/api/exams/fees", limit, route((identity) => getFeeSummary(identity)));

  app.get("/api/exams/hall-tickets", limit, route((identity, req) => listHallTickets(identity, String(req.query.examId || ""))));
  // Exam-scoped routes carry an `exams/` segment so `:examId` can never shadow
  // the literal /holidays, /forms and /student/* paths on the same prefix.
  app.post("/api/exams/exams/:examId/hall-tickets", limit, route((identity, req) => generateHallTickets(identity, req.params.examId, req.body || {})));
  app.get("/api/exams/hall-ticket-template", limit, route((identity) => getHallTicketTemplate(identity)));
  app.put("/api/exams/hall-ticket-template", limit, route((identity, req) => saveHallTicketTemplate(identity, req.body || {})));

  app.get("/api/exams/exams/:examId/timetable", limit, route((identity, req) => getTimetable(identity, req.params.examId)));
  app.put("/api/exams/exams/:examId/timetable", limit, route((identity, req) => saveTimetable(identity, req.params.examId, req.body || {})));
  app.post("/api/exams/exams/:examId/timetable/generate", limit, route((identity, req) => generateTimetable(identity, req.params.examId, req.body || {})));
  app.post("/api/exams/exams/:examId/timetable/publish", limit, route((identity, req) => publishTimetable(identity, req.params.examId)));

  app.get("/api/exams/exams/:examId/backlogs", limit, route((identity, req) => getBacklogs(identity, req.params.examId)));

  app.get("/api/exams/student/forms", limit, route((identity) => getStudentExams(identity)));
  app.post("/api/exams/student/forms/:formId/apply", limit, route((identity, req) => submitApplication(identity, req.params.formId, req.body || {})));
  app.get("/api/exams/student/hall-tickets", limit, route((identity) => getStudentHallTickets(identity)));
  app.post("/api/exams/student/notifications/:notificationId/read", limit, route((identity, req) => readNotification(identity, req.params.notificationId)));

  app.use("/api/exams", (req, res) => res.status(404).json({ error: "Unknown examination endpoint." }));
}
