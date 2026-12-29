import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpenCheck,
  ClipboardCheck,
  Code2,
  FileDown,
  FolderPlus,
  Loader2,
  Pencil,
  Printer,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Users,
} from "lucide-react";
import CodeEditor from "./CodeEditor.jsx";
import { LANGUAGES } from "./codeLabData.js";
import { classIdOf, formatWhen } from "./codeProjectsClient.js";
import { buildReportModel, downloadProjectPdf, printProjectPdf } from "./projectReport.js";

const emptyForm = { title: "", description: "", language: "python" };

function languageOf(id) {
  return LANGUAGES.find((entry) => entry.id === id) || LANGUAGES[0];
}

export default function WorkspaceProjects({
  api,
  role,
  teacher,
  student,
  teachers = [],
  students = [],
  onOpenProject,
  onToast,
  focusProjectId,
  onFocusConsumed,
}) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [createClicked, setCreateClicked] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [activeReviewId, setActiveReviewId] = useState("");
  const [reviewDetail, setReviewDetail] = useState(null);
  const [reviewForm, setReviewForm] = useState({ marks: "", grade: "", feedback: "", decision: "approved" });
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ title: "", description: "" });
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitForm, setSubmitForm] = useState({ teacherId: "", notes: "" });
  const [shareOpen, setShareOpen] = useState(false);
  const [shareForm, setShareForm] = useState({ target: "class", classes: [], students: [], deadline: "" });

  const classNames = useMemo(() => {
    const map = new Map();
    for (const entry of students) {
      const id = classIdOf(entry.className);
      if (!map.has(id)) map.set(id, { id, name: entry.className, count: 0 });
      map.get(id).count += 1;
    }
    return [...map.values()];
  }, [students]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      setProjects(await api.workspace.list());
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  const loadReviews = useCallback(async () => {
    try {
      const payload = await api.workspace.reviews();
      setReviews(payload.reviews || []);
    } catch {
      setReviews([]);
    }
  }, [api]);

  useEffect(() => {
    loadProjects();
    loadReviews();
  }, [loadProjects, loadReviews]);

  const openProject = useCallback(async (projectId) => {
    setActiveReviewId("");
    setReviewDetail(null);
    setSelectedId(projectId);
    setCreating(false);
    try {
      setDetail(await api.workspace.get(projectId));
      setError("");
    } catch (requestError) {
      setError(requestError.message);
      setDetail(null);
    }
  }, [api]);

  useEffect(() => {
    if (!focusProjectId) return;
    openProject(focusProjectId);
    onFocusConsumed?.();
  }, [focusProjectId, onFocusConsumed, openProject]);

  const openReview = async (reviewId) => {
    setActiveReviewId(reviewId);
    setSelectedId("");
    setDetail(null);
    setCreating(false);
    try {
      setReviewDetail(await api.workspace.reviewDetail(reviewId));
    } catch (requestError) {
      onToast?.(requestError.message);
      setReviewDetail(reviews.find((entry) => entry.id === reviewId) || null);
    }
  };

  const createProject = async () => {
    setCreateClicked(true);
    if (!form.title.trim()) {
      onToast?.("Please enter a project name.");
      return;
    }
    setSaving(true);
    try {
      const created = await api.workspace.create(form);
      onToast?.(`${created.title} created. Opening it in the compiler.`);
      setCreating(false);
      setForm(emptyForm);
      await loadProjects();
      setDetail(created);
      setSelectedId(created.id);
      onOpenProject?.(created);
    } catch (requestError) {
      onToast?.(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const saveDetails = async () => {
    if (!detail || !editForm.title.trim()) {
      onToast?.("Give the project a name.");
      return;
    }
    try {
      const updated = await api.workspace.update(detail.id, { title: editForm.title, description: editForm.description });
      setDetail((current) => ({ ...current, title: updated.title, description: updated.description, updatedAt: updated.updatedAt }));
      setEditOpen(false);
      onToast?.("Project details saved.");
      await loadProjects();
    } catch (requestError) {
      onToast?.(requestError.message);
    }
  };

  const deleteProject = async () => {
    if (!detail) return;
    try {
      await api.workspace.remove(detail.id);
      onToast?.(`${detail.title} deleted.`);
      setDetail(null);
      setSelectedId("");
      await loadProjects();
    } catch (requestError) {
      onToast?.(requestError.message);
    }
  };

  const reportModel = detail ? buildReportModel({
    title: detail.title,
    description: detail.description,
    language: detail.language,
    author: role === "Teacher" ? teacher?.name : student?.name,
    role,
    code: detail.code,
    output: detail.output,
    createdAt: detail.createdAt,
    projectId: detail.id,
  }) : null;

  const submitProject = async () => {
    if (!detail) return;
    const chosen = teachers.find((entry) => entry.id === submitForm.teacherId) || teachers[0];
    if (!chosen) {
      onToast?.("No teacher is available to review this project.");
      return;
    }
    try {
      await api.workspace.submit(detail.id, {
        teacherId: chosen.id,
        teacherName: chosen.name,
        notes: submitForm.notes,
      });
      onToast?.(`${detail.title} sent to ${chosen.name} for review.`);
      setSubmitOpen(false);
      setSubmitForm({ teacherId: "", notes: "" });
      await Promise.all([loadProjects(), loadReviews()]);
      await openProject(detail.id);
    } catch (requestError) {
      onToast?.(requestError.message);
    }
  };

  const shareProject = async () => {
    if (!detail) return;
    const chosenClasses = shareForm.target === "class" ? shareForm.classes : [];
    const chosenStudents = shareForm.target === "student"
      ? shareForm.students
      : shareForm.target === "class"
        ? students.filter((entry) => chosenClasses.includes(classIdOf(entry.className))).map((entry) => entry.id)
        : students.map((entry) => entry.id);
    if (!chosenStudents.length && !chosenClasses.length) {
      onToast?.("Choose at least one class or student.");
      return;
    }
    try {
      await api.workspace.share(detail.id, {
        deadline: new Date(shareForm.deadline).toISOString(),
        assignees: {
          everyone: shareForm.target === "batch",
          students: chosenStudents,
          classes: shareForm.target === "batch" ? classNames.map((entry) => entry.id) : chosenClasses,
        },
      });
      onToast?.(`${detail.title} shared with ${chosenStudents.length} student${chosenStudents.length === 1 ? "" : "s"} as an assignment.`);
      setShareOpen(false);
      await loadProjects();
    } catch (requestError) {
      onToast?.(requestError.message);
    }
  };

  const saveReview = async () => {
    if (!reviewDetail) return;
    if (reviewForm.marks === "" || Number.isNaN(Number(reviewForm.marks))) {
      onToast?.("Enter marks between 0 and 100.");
      return;
    }
    try {
      await api.workspace.review(reviewDetail.id, reviewForm);
      onToast?.("Review saved and the student was notified.");
      setReviewDetail(null);
      setActiveReviewId("");
      await loadReviews();
    } catch (requestError) {
      onToast?.(requestError.message);
    }
  };

  const pendingReviews = reviews.filter((review) => review.status === "pending");

  return (
    <div className="cl-projects">
      <aside className="cl-project-list">
        <header className="cl-project-list-head">
          <div>
            <strong>My projects</strong>
            <span>{projects.length} saved</span>
          </div>
          <div className="cl-project-head-actions">
            <button type="button" className="cl-btn cl-btn-ghost cl-btn-sm" onClick={() => { loadProjects(); loadReviews(); }} title="Refresh">
              <RefreshCw size={14} />
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-primary"
              onClick={() => { setCreating(true); setCreateClicked(false); setForm(emptyForm); setSelectedId(""); setDetail(null); setActiveReviewId(""); setReviewDetail(null); }}
            >
              <FolderPlus size={15} /> New
            </button>
          </div>
        </header>

        {loading && <p className="cl-project-empty"><Loader2 size={15} className="cl-spin" /> Loading your projectsâ€¦</p>}
        {!loading && error && <p className="cl-project-empty cl-error-text">{error}</p>}
        {!loading && !projects.length && !error && (
          <p className="cl-project-empty">No projects yet. Create one and start coding right away.</p>
        )}

        <div className="cl-project-cards">
          {projects.map((project) => (
            <button
              key={project.id}
              type="button"
              className={`cl-project-card${selectedId === project.id ? " is-active" : ""}`}
              onClick={() => openProject(project.id)}
            >
              <span className="cl-project-card-top">
                <strong>{project.title}</strong>
                {project.lastReview?.status === "pending" && <span className="cl-status cl-status-submitted">In review</span>}
                {project.lastReview?.status === "reviewed" && (
                  <span className="cl-status cl-status-graded">{project.lastReview.marks ?? "âœ“"}</span>
                )}
              </span>
              <span className="cl-project-card-meta">
                {languageOf(project.language).label} Â· {project.codeSize} chars Â· saved {formatWhen(project.updatedAt)}
              </span>
              <span className="cl-project-card-meta">
                {project.hasOutput ? "Output saved for the report" : "Not run yet"}
              </span>
            </button>
          ))}
        </div>

        <div className="cl-side-section">
          <span className="cl-side-title">
            <ClipboardCheck size={13} /> {role === "Teacher" ? `Review requests${pendingReviews.length ? ` Â· ${pendingReviews.length}` : ""}` : "Sent for review"}
          </span>
          {!reviews.length && (
            <p className="cl-project-empty">
              {role === "Teacher" ? "Students can send you their own projects here." : "Submit a project to a teacher to see feedback here."}
            </p>
          )}
          {reviews.map((review) => (
            <button
              key={review.id}
              type="button"
              className={`cl-review-chip${activeReviewId === review.id ? " is-active" : ""}`}
              onClick={() => openReview(review.id)}
            >
              <span>
                <strong>{review.title}</strong>
                <em>{role === "Teacher" ? review.studentName : review.teacherName} Â· {formatWhen(review.createdAt)}</em>
              </span>
              <span className={`cl-status cl-status-${review.status === "pending" ? "submitted" : "graded"}`}>
                {review.status === "pending" ? "Pending" : review.marks !== null ? `${review.marks}/100` : "Reviewed"}
              </span>
            </button>
          ))}
        </div>
      </aside>

      <section className="cl-project-detail">
        {creating && (
          <div className="cl-project-form">
            <h3>New project</h3>
            <p className="cl-muted">Your own workspace â€” code, run, save, and export a report.</p>
            <label className="cl-field">
              <span>Project name</span>
              <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="My first Java program" />
            </label>
            <label className="cl-field">
              <span>Description</span>
              <textarea rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What does this project do?" />
            </label>
            <label className="cl-field">
              <span>Programming language</span>
              <select value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value })}>
                {LANGUAGES.map((entry) => (
                  <option key={entry.id} value={entry.id}>{entry.label}</option>
                ))}
              </select>
            </label>
            <div className="cl-form-actions">
              <button type="button" className="cl-btn cl-btn-primary"
                style={createClicked ? { backgroundColor: "#16a34a", borderColor: "#16a34a", color: "#fff" } : undefined}
                onClick={createProject} disabled={saving}>
                {saving ? <Loader2 size={15} className="cl-spin" /> : <FolderPlus size={15} />} Create and open
              </button>
              <button type="button" className="cl-btn cl-btn-ghost" onClick={() => setCreating(false)}>Cancel</button>
            </div>
          </div>
        )}

        {!creating && !detail && !reviewDetail && (
          <div className="cl-project-placeholder">
            <BookOpenCheck size={22} />
            <strong>{role === "Teacher" ? "Your own projects live here" : "Create your own project"}</strong>
            <p>Open a project in the compiler, run it, then download or print a full report with source code and output.</p>
          </div>
        )}

        {!creating && detail && (
          <div className="cl-review">
            <header className="cl-review-head">
              <div>
                <span className="cl-eyebrow">{detail.ownerRole === "teacher" ? "Teacher project" : "Student project"}</span>
                <h3>{detail.title}</h3>
                <p className="cl-muted">
                  {languageOf(detail.language).label} Â· saved {formatWhen(detail.updatedAt)}
                  {detail.sharedAt ? ` Â· shared ${formatWhen(detail.sharedAt)}` : ""}
                </p>
              </div>
              <div className="cl-project-actions">
                <button type="button" className="cl-btn cl-btn-primary" onClick={() => onOpenProject?.(detail)}>
                  <Code2 size={15} /> Open in compiler
                </button>
                <button type="button" className="cl-btn cl-btn-ghost" onClick={() => downloadProjectPdf(reportModel)}>
                  <FileDown size={15} /> PDF
                </button>
                <button type="button" className="cl-btn cl-btn-ghost" onClick={() => printProjectPdf(reportModel)}>
                  <Printer size={15} /> Print
                </button>
              </div>
            </header>

            {detail.description && <p className="cl-project-description">{detail.description}</p>}

            <div className="cl-project-actions cl-project-actions-secondary">
              <button
                type="button"
                className="cl-btn cl-btn-ghost cl-btn-sm"
                onClick={() => {
                  setEditOpen((open) => !open);
                  setEditForm({ title: detail.title, description: detail.description || "" });
                }}
              >
                <Pencil size={14} /> Edit details
              </button>
              {role === "Student" && (
                <button type="button" className="cl-btn cl-btn-ghost cl-btn-sm" onClick={() => setSubmitOpen((open) => !open)}>
                  <Send size={14} /> Submit for review
                </button>
              )}
              {role === "Teacher" && (
                <button
                  type="button"
                  className="cl-btn cl-btn-ghost cl-btn-sm"
                  onClick={() => {
                    setShareOpen((open) => !open);
                    setShareForm({
                      ...shareForm,
                      deadline: shareForm.deadline || new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 16),
                    });
                  }}
                >
                  <Share2 size={14} /> Share with students
                </button>
              )}
              <button type="button" className="cl-btn cl-btn-ghost cl-btn-sm" onClick={deleteProject}>
                <Trash2 size={14} /> Delete
              </button>
            </div>

            {editOpen && (
              <div className="cl-inline-panel">
                <label className="cl-field">
                  <span>Project name</span>
                  <input value={editForm.title} onChange={(event) => setEditForm({ ...editForm, title: event.target.value })} />
                </label>
                <label className="cl-field">
                  <span>Description</span>
                  <textarea rows={3} value={editForm.description} onChange={(event) => setEditForm({ ...editForm, description: event.target.value })} />
                </label>
                <div className="cl-form-actions">
                  <button type="button" className="cl-btn cl-btn-primary cl-btn-sm" onClick={saveDetails}>Save details</button>
                </div>
              </div>
            )}

            {submitOpen && role === "Student" && (
              <div className="cl-inline-panel">
                <label className="cl-field">
                  <span>Send to teacher</span>
                  <select value={submitForm.teacherId} onChange={(event) => setSubmitForm({ ...submitForm, teacherId: event.target.value })}>
                    <option value="">Choose a teacherâ€¦</option>
                    {teachers.map((entry) => (
                      <option key={entry.id} value={entry.id}>{entry.name}</option>
                    ))}
                  </select>
                </label>
                <label className="cl-field">
                  <span>Note for the teacher</span>
                  <textarea rows={2} value={submitForm.notes} onChange={(event) => setSubmitForm({ ...submitForm, notes: event.target.value })} placeholder="What should they look at?" />
                </label>
                <div className="cl-form-actions">
                  <button type="button" className="cl-btn cl-btn-primary cl-btn-sm" onClick={submitProject}>
                    <Send size={14} /> Send for review
                  </button>
                </div>
              </div>
            )}

            {shareOpen && role === "Teacher" && (
              <div className="cl-inline-panel">
                <div className="cl-segmented cl-segmented-sm">
                  {[["class", "Classes"], ["student", "Students"], ["batch", "Entire batch"]].map(([value, label]) => (
                    <button key={value} type="button" className={shareForm.target === value ? "is-active" : ""} onClick={() => setShareForm({ ...shareForm, target: value })}>
                      {label}
                    </button>
                  ))}
                </div>
                {shareForm.target === "class" && (
                  <div className="cl-choice-grid">
                    {classNames.map((entry) => (
                      <label key={entry.id} className={`cl-choice${shareForm.classes.includes(entry.id) ? " is-checked" : ""}`}>
                        <input
                          type="checkbox"
                          checked={shareForm.classes.includes(entry.id)}
                          onChange={() => setShareForm({
                            ...shareForm,
                            classes: shareForm.classes.includes(entry.id)
                              ? shareForm.classes.filter((id) => id !== entry.id)
                              : [...shareForm.classes, entry.id],
                          })}
                        />
                        <span>{entry.name}</span>
                        <em>{entry.count}</em>
                      </label>
                    ))}
                  </div>
                )}
                {shareForm.target === "student" && (
                  <div className="cl-choice-grid">
                    {students.map((entry) => (
                      <label key={entry.id} className={`cl-choice${shareForm.students.includes(entry.id) ? " is-checked" : ""}`}>
                        <input
                          type="checkbox"
                          checked={shareForm.students.includes(entry.id)}
                          onChange={() => setShareForm({
                            ...shareForm,
                            students: shareForm.students.includes(entry.id)
                              ? shareForm.students.filter((id) => id !== entry.id)
                              : [...shareForm.students, entry.id],
                          })}
                        />
                        <span>{entry.name}</span>
                        <em>{entry.className}</em>
                      </label>
                    ))}
                  </div>
                )}
                <label className="cl-field cl-field-sm">
                  <span>Deadline</span>
                  <input type="datetime-local" value={shareForm.deadline} onChange={(event) => setShareForm({ ...shareForm, deadline: event.target.value })} />
                </label>
                <div className="cl-form-actions">
                  <button type="button" className="cl-btn cl-btn-primary cl-btn-sm" onClick={shareProject}>
                    <Users size={14} /> Share as assignment
                  </button>
                </div>
              </div>
            )}

            <CodeEditor
              value={detail.code}
              language={languageOf(detail.language).monaco}
              readOnly
              className="cl-editor-review"
            />

            {detail.output && (
              <div className="cl-detail-section">
                <span className="cl-detail-section-title">Last execution Â· exit {detail.output.exitCode ?? "â€”"}</span>
                <pre className={`cl-stream${detail.output.ok ? "" : " cl-stream-error"}`}>
                  {(detail.output.stdout || "") + (detail.output.stderr ? `\n${detail.output.stderr}` : "") || "No output."}
                </pre>
              </div>
            )}

            {detail.reviews?.length > 0 && (
              <div className="cl-detail-section">
                <span className="cl-detail-section-title">Review history</span>
                {detail.reviews.map((review) => (
                  <div key={review.id} className="cl-review-history">
                    <strong>{review.teacherName}</strong>
                    <span className="cl-status cl-status-graded">{review.marks ?? "â€”"}/100</span>
                    <span className="cl-muted">{formatWhen(review.reviewedAt || review.createdAt)}</span>
                    {review.feedback && <p>{review.feedback}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {!creating && !detail && reviewDetail && (
          <div className="cl-review">
            <header className="cl-review-head">
              <div>
                <span className="cl-eyebrow">{role === "Teacher" ? "Independent project" : "Submitted project"}</span>
                <h3>{reviewDetail.title}</h3>
                <p className="cl-muted">
                  {role === "Teacher" ? reviewDetail.studentName : reviewDetail.teacherName} Â·{" "}
                  {languageOf(reviewDetail.language).label} Â· {formatWhen(reviewDetail.createdAt)}
                </p>
              </div>
            </header>
            {reviewDetail.notes && <p className="cl-project-description">Student note: {reviewDetail.notes}</p>}
            <CodeEditor
              value={reviewDetail.code || ""}
              language={languageOf(reviewDetail.language).monaco}
              readOnly
              className="cl-editor-review"
            />
            {reviewDetail.status === "pending" && role === "Teacher" ? (
              <div className="cl-grade">
                <div className="cl-grade-row">
                  <label className="cl-field cl-field-sm">
                    <span>Marks (0â€“100)</span>
                    <input type="number" min="0" max="100" value={reviewForm.marks} onChange={(event) => setReviewForm({ ...reviewForm, marks: event.target.value })} />
                  </label>
                  <label className="cl-field cl-field-sm">
                    <span>Grade</span>
                    <input value={reviewForm.grade} onChange={(event) => setReviewForm({ ...reviewForm, grade: event.target.value })} placeholder="A" />
                  </label>
                  <div className="cl-field cl-field-sm">
                    <span>Decision</span>
                    <div className="cl-segmented cl-segmented-sm">
                      <button type="button" className={reviewForm.decision === "approved" ? "is-active" : ""} onClick={() => setReviewForm({ ...reviewForm, decision: "approved" })}>Accept</button>
                      <button type="button" className={reviewForm.decision === "changes" ? "is-active" : ""} onClick={() => setReviewForm({ ...reviewForm, decision: "changes" })}>Request changes</button>
                    </div>
                  </div>
                </div>
                <label className="cl-field">
                  <span>Feedback</span>
                  <textarea rows={2} value={reviewForm.feedback} onChange={(event) => setReviewForm({ ...reviewForm, feedback: event.target.value })} />
                </label>
                <div className="cl-form-actions">
                  <button type="button" className="cl-btn cl-btn-primary" onClick={saveReview}>
                    <ClipboardCheck size={15} /> Save review
                  </button>
                </div>
              </div>
            ) : (
              <div className="cl-feedback-card">
                <div className="cl-feedback-head">
                  <strong>{reviewDetail.status === "pending" ? "Waiting for review" : "Review"}</strong>
                  {reviewDetail.marks !== null && <span className="cl-marks">{reviewDetail.marks}/100{reviewDetail.grade ? ` Â· ${reviewDetail.grade}` : ""}</span>}
                </div>
                {reviewDetail.feedback && <p>{reviewDetail.feedback}</p>}
                {reviewDetail.reviewedAt && <span className="cl-muted">Reviewed by {reviewDetail.reviewedBy} Â· {formatWhen(reviewDetail.reviewedAt)}</span>}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
