import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  CircleDot,
  ClipboardCheck,
  FolderPlus,
  Loader2,
  Play,
  Send,
  Users,
} from "lucide-react";
import CodeEditor from "./CodeEditor.jsx";
import { LANGUAGES } from "./codeLabData.js";
import { STATUS_LABELS, classIdOf, deadlineState, formatWhen } from "./codeProjectsClient.js";

const emptyForm = {
  theme: "",
  title: "",
  description: "",
  objectives: "",
  requirements: "",
  instructions: "",
  language: "python",
  deadline: "",
  target: "class",
  classes: [],
  students: [],
};

function toLocalInput(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultDeadline() {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(18, 0, 0, 0);
  return toLocalInput(date);
}

function StatusChip({ status }) {
  return <span className={`cl-status cl-status-${status}`}>{STATUS_LABELS[status] || status}</span>;
}

export default function TeacherProjects({ api, teacher, students, onToast }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [activeSubmissionId, setActiveSubmissionId] = useState("");
  const [review, setReview] = useState({ marks: "", grade: "", feedback: "", suggestions: "", decision: "approved" });
  const [runResult, setRunResult] = useState(null);
  const [running, setRunning] = useState(false);

  const classNames = useMemo(() => {
    const map = new Map();
    for (const student of students) {
      const id = classIdOf(student.className);
      if (!map.has(id)) map.set(id, { id, name: student.className, count: 0 });
      map.get(id).count += 1;
    }
    return [...map.values()];
  }, [students]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await api.list();
      setProjects(payload);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const loadDetail = useCallback(async (projectId) => {
    if (!projectId) {
      setDetail(null);
      return;
    }
    setDetailBusy(true);
    try {
      const payload = await api.get(projectId);
      setDetail(payload);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
      setDetail(null);
    } finally {
      setDetailBusy(false);
    }
  }, [api]);

  useEffect(() => {
    loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const activeSubmission = useMemo(() => {
    if (!detail?.submissions?.length) return null;
    return detail.submissions.find((entry) => entry.id === activeSubmissionId) || detail.submissions[0];
  }, [detail, activeSubmissionId]);

  useEffect(() => {
    if (!activeSubmission) {
      setReview({ marks: "", grade: "", feedback: "", suggestions: "", decision: "approved" });
      return;
    }
    setReview({
      marks: activeSubmission.marks ?? "",
      grade: activeSubmission.grade || "",
      feedback: activeSubmission.feedback || "",
      suggestions: activeSubmission.suggestions || "",
      decision: activeSubmission.decision || "approved",
    });
    setRunResult(null);
  }, [activeSubmission]);

  const counts = useMemo(() => {
    const tally = { not_started: 0, in_progress: 0, submitted: 0, graded: 0 };
    for (const participant of detail?.participants || []) {
      tally[participant.status] = (tally[participant.status] || 0) + 1;
    }
    return tally;
  }, [detail]);

  const toggleClass = (classId) => {
    setForm((current) => ({
      ...current,
      classes: current.classes.includes(classId)
        ? current.classes.filter((id) => id !== classId)
        : [...current.classes, classId],
    }));
  };

  const toggleStudent = (studentId) => {
    setForm((current) => ({
      ...current,
      students: current.students.includes(studentId)
        ? current.students.filter((id) => id !== studentId)
        : [...current.students, studentId],
    }));
  };

  const openCreate = () => {
    const ownClasses = (teacher?.classNames || []).map(classIdOf).filter((id) => classNames.some((entry) => entry.id === id));
    setCreating(true);
    setSelectedId("");
    setForm({
      ...emptyForm,
      deadline: defaultDeadline(),
      classes: ownClasses.length ? ownClasses : classNames.map((entry) => entry.id),
    });
  };

  const assignProject = async () => {
    setSaving(true);
    try {
      const chosenClasses = form.target === "class" ? form.classes : [];
      const chosenStudents = form.target === "student"
        ? form.students
        : form.target === "class"
          ? students.filter((student) => chosenClasses.includes(classIdOf(student.className))).map((student) => student.id)
          : students.map((student) => student.id);

      const project = await api.create({
        theme: form.theme,
        title: form.title,
        description: form.description,
        objectives: form.objectives,
        requirements: form.requirements,
        instructions: form.instructions,
        language: form.language,
        deadline: new Date(form.deadline).toISOString(),
        assignees: {
          everyone: form.target === "batch",
          students: chosenStudents,
          classes: form.target === "batch" ? classNames.map((entry) => entry.id) : chosenClasses,
        },
      });
      onToast?.(`Project assigned to ${chosenStudents.length} student${chosenStudents.length === 1 ? "" : "s"}.`);
      setCreating(false);
      setForm(emptyForm);
      await loadProjects();
      setSelectedId(project.id);
    } catch (requestError) {
      onToast?.(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const runSubmission = async () => {
    if (!activeSubmission) return;
    setRunning(true);
    setRunResult(null);
    try {
      const response = await fetch("/api/code/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: activeSubmission.language, code: activeSubmission.code, stdin: "" }),
      });
      const payload = await response.json();
      setRunResult(payload.error ? { ok: false, stderr: payload.error } : payload);
    } catch {
      setRunResult({ ok: false, stderr: "The sandbox could not be reached." });
    } finally {
      setRunning(false);
    }
  };

  const saveReview = async () => {
    if (!activeSubmission) return;
    if (review.marks === "" || Number.isNaN(Number(review.marks))) {
      onToast?.("Enter marks between 0 and 100.");
      return;
    }
    try {
      await api.review(detail.id, activeSubmission.id, review);
      onToast?.(`Review saved for ${activeSubmission.studentName || "the student"}.`);
      await Promise.all([loadDetail(detail.id), loadProjects()]);
    } catch (requestError) {
      onToast?.(requestError.message);
    }
  };

  const toggleClosed = async () => {
    if (!detail) return;
    try {
      await api.update(detail.id, { status: detail.status === "open" ? "closed" : "open" });
      await Promise.all([loadDetail(detail.id), loadProjects()]);
    } catch (requestError) {
      onToast?.(requestError.message);
    }
  };

  return (
    <div className="cl-projects">
      <aside className="cl-project-list">
        <header className="cl-project-list-head">
          <div>
            <strong>Assigned projects</strong>
            <span>{projects.length} total</span>
          </div>
          <button type="button" className="cl-btn cl-btn-primary" onClick={openCreate}>
            <FolderPlus size={15} /> New
          </button>
        </header>
        {loading && <p className="cl-project-empty"><Loader2 size={15} className="cl-spin" /> Loading projects…</p>}
        {!loading && error && <p className="cl-project-empty cl-error-text">{error}</p>}
        {!loading && !projects.length && !error && (
          <p className="cl-project-empty">No projects yet. Create one to assign programming work.</p>
        )}
        <div className="cl-project-cards">
          {projects.map((project) => {
            const due = deadlineState(project.deadline);
            return (
              <button
                key={project.id}
                type="button"
                className={`cl-project-card${selectedId === project.id ? " is-active" : ""}`}
                onClick={() => { setCreating(false); setSelectedId(project.id); }}
              >
                <span className="cl-project-card-top">
                  <strong>{project.title}</strong>
                  <span className={`cl-due cl-due-${due.tone}`}>{due.label}</span>
                </span>
                <span className="cl-project-card-meta">
                  {project.theme || "No theme"} · {LANGUAGES.find((entry) => entry.id === project.language)?.label || project.language}
                  {" · "}{(project.assignees?.students || []).length} students
                </span>
                <span className={`cl-pill ${project.status === "closed" ? "cl-pill-muted" : ""}`}>
                  {project.status === "closed" ? "Closed" : "Open"}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      <section className="cl-project-detail">
        {creating && (
          <div className="cl-project-form">
            <h3>Assign a programming project</h3>
            <p className="cl-muted">Students receive this in their Code Lab with a notification.</p>

            <div className="cl-form-grid">
              <label className="cl-field">
                <span>Project theme</span>
                <input value={form.theme} onChange={(event) => setForm({ ...form, theme: event.target.value })} placeholder="Sustainability, Data, Games…" />
              </label>
              <label className="cl-field">
                <span>Project title</span>
                <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Campus energy tracker" />
              </label>
            </div>

            <label className="cl-field">
              <span>Description</span>
              <textarea rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What the student should build and why it matters." />
            </label>

            <div className="cl-form-grid">
              <label className="cl-field">
                <span>Objectives</span>
                <textarea rows={3} value={form.objectives} onChange={(event) => setForm({ ...form, objectives: event.target.value })} placeholder="One learning objective per line." />
              </label>
              <label className="cl-field">
                <span>Development requirements</span>
                <textarea rows={3} value={form.requirements} onChange={(event) => setForm({ ...form, requirements: event.target.value })} placeholder="Features, inputs, outputs, constraints." />
              </label>
            </div>

            <label className="cl-field">
              <span>Instructions</span>
              <textarea rows={2} value={form.instructions} onChange={(event) => setForm({ ...form, instructions: event.target.value })} placeholder="How to start, what to submit, naming rules." />
            </label>

            <div className="cl-form-grid">
              <label className="cl-field">
                <span>Programming language</span>
                <select value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value })}>
                  {LANGUAGES.map((language) => (
                    <option key={language.id} value={language.id}>{language.label}</option>
                  ))}
                </select>
              </label>
              <label className="cl-field">
                <span>Submission deadline</span>
                <input type="datetime-local" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} />
              </label>
            </div>

            <div className="cl-field">
              <span>Assign to</span>
              <div className="cl-segmented cl-segmented-sm">
                {[
                  ["batch", "Entire batch"],
                  ["class", "Selected classes"],
                  ["student", "Individual students"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={form.target === value ? "is-active" : ""}
                    onClick={() => setForm({ ...form, target: value })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {form.target === "class" && (
              <div className="cl-choice-grid">
                {classNames.map((entry) => (
                  <label key={entry.id} className={`cl-choice${form.classes.includes(entry.id) ? " is-checked" : ""}`}>
                    <input type="checkbox" checked={form.classes.includes(entry.id)} onChange={() => toggleClass(entry.id)} />
                    <span>{entry.name}</span>
                    <em>{entry.count}</em>
                  </label>
                ))}
              </div>
            )}

            {form.target === "student" && (
              <div className="cl-choice-grid">
                {students.map((student) => (
                  <label key={student.id} className={`cl-choice${form.students.includes(student.id) ? " is-checked" : ""}`}>
                    <input type="checkbox" checked={form.students.includes(student.id)} onChange={() => toggleStudent(student.id)} />
                    <span>{student.name}</span>
                    <em>{student.className}</em>
                  </label>
                ))}
              </div>
            )}

            {form.target === "batch" && (
              <p className="cl-muted">Every student in {teacher?.classNames?.join(", ") || "the college"} receives this project.</p>
            )}

            <div className="cl-form-actions">
              <button type="button" className="cl-btn cl-btn-primary" onClick={assignProject} disabled={saving}>
                {saving ? <Loader2 size={15} className="cl-spin" /> : <Send size={15} />} Assign project
              </button>
              <button type="button" className="cl-btn cl-btn-ghost" onClick={() => setCreating(false)}>Cancel</button>
            </div>
          </div>
        )}

        {!creating && !selectedId && (
          <div className="cl-project-placeholder">
            <ClipboardCheck size={22} />
            <strong>Select a project</strong>
            <p>Review submissions, run student code, and record marks and feedback.</p>
          </div>
        )}

        {!creating && selectedId && detailBusy && !detail && (
          <p className="cl-project-empty"><Loader2 size={15} className="cl-spin" /> Loading project…</p>
        )}

        {!creating && detail && (
          <div className="cl-review">
            <header className="cl-review-head">
              <div>
                <span className="cl-eyebrow">{detail.theme || "Project"}</span>
                <h3>{detail.title}</h3>
                <p className="cl-muted">
                  {detail.teacherName} · {LANGUAGES.find((entry) => entry.id === detail.language)?.label || detail.language} ·{" "}
                  <CalendarClock size={12} /> {formatWhen(detail.deadline)}
                </p>
              </div>
              <button type="button" className="cl-btn cl-btn-ghost" onClick={toggleClosed}>
                {detail.status === "open" ? "Close submissions" : "Reopen submissions"}
              </button>
            </header>

            <div className="cl-review-stats">
              {Object.entries(counts).map(([status, value]) => (
                <span key={status} className={`cl-status cl-status-${status}`}>
                  {STATUS_LABELS[status]} <strong>{value}</strong>
                </span>
              ))}
            </div>

            <div className="cl-participants">
              {(detail.participants || []).map((participant) => {
                const student = students.find((entry) => entry.id === participant.studentId);
                return (
                  <div key={participant.studentId} className="cl-participant">
                    <div>
                      <strong>{student?.name || participant.studentName || participant.studentId}</strong>
                      <span className="cl-muted">{student?.className || ""}</span>
                    </div>
                    <StatusChip status={participant.status} />
                    <span className="cl-muted">
                      {participant.submission
                        ? `v${participant.submission.version} · ${formatWhen(participant.submission.submittedAt)}`
                        : participant.draftSavedAt ? `Draft ${formatWhen(participant.draftSavedAt)}` : "—"}
                    </span>
                    {participant.submission ? (
                      <button
                        type="button"
                        className="cl-btn cl-btn-ghost cl-btn-sm"
                        onClick={() => setActiveSubmissionId(participant.submission.id)}
                      >
                        Open
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                );
              })}
              {!detail.participants?.length && <p className="cl-project-empty">No students assigned yet.</p>}
            </div>

            {activeSubmission && (
              <div className="cl-submission">
                <div className="cl-submission-head">
                  <div>
                    <strong>{activeSubmission.studentName}</strong>
                    <span className="cl-muted">Submission {activeSubmission.version} · {formatWhen(activeSubmission.submittedAt)}</span>
                  </div>
                  <button type="button" className="cl-btn cl-btn-ghost cl-btn-sm" onClick={runSubmission} disabled={running}>
                    {running ? <Loader2 size={14} className="cl-spin" /> : <Play size={14} />} Run code
                  </button>
                </div>
                <CodeEditor value={activeSubmission.code} language={activeSubmission.language} readOnly className="cl-editor-review" />
                {activeSubmission.notes && <p className="cl-submission-notes">Student note: {activeSubmission.notes}</p>}
                {runResult && (
                  <pre className={`cl-stream${runResult.ok ? "" : " cl-stream-error"}`}>
                    {(runResult.stdout || "") + (runResult.stderr ? `\n${runResult.stderr}` : "") || "No output."}
                  </pre>
                )}

                <div className="cl-grade">
                  <div className="cl-grade-row">
                    <label className="cl-field cl-field-sm">
                      <span>Marks (0–100)</span>
                      <input type="number" min="0" max="100" value={review.marks} onChange={(event) => setReview({ ...review, marks: event.target.value })} />
                    </label>
                    <label className="cl-field cl-field-sm">
                      <span>Grade</span>
                      <input value={review.grade} onChange={(event) => setReview({ ...review, grade: event.target.value })} placeholder="A / 8.5" />
                    </label>
                    <div className="cl-field cl-field-sm">
                      <span>Decision</span>
                      <div className="cl-segmented cl-segmented-sm">
                        <button type="button" className={review.decision === "approved" ? "is-active" : ""} onClick={() => setReview({ ...review, decision: "approved" })}>
                          <CheckCircle2 size={13} /> Accept
                        </button>
                        <button type="button" className={review.decision === "changes" ? "is-active" : ""} onClick={() => setReview({ ...review, decision: "changes" })}>
                          <CircleDot size={13} /> Request changes
                        </button>
                      </div>
                    </div>
                  </div>
                  <label className="cl-field">
                    <span>Feedback</span>
                    <textarea rows={2} value={review.feedback} onChange={(event) => setReview({ ...review, feedback: event.target.value })} placeholder="What worked well?" />
                  </label>
                  <label className="cl-field">
                    <span>Improvement suggestions</span>
                    <textarea rows={2} value={review.suggestions} onChange={(event) => setReview({ ...review, suggestions: event.target.value })} placeholder="What should the next revision change?" />
                  </label>
                  <div className="cl-form-actions">
                    <button type="button" className="cl-btn cl-btn-primary" onClick={saveReview}>
                      <ClipboardCheck size={15} /> Save review
                    </button>
                    {activeSubmission.status === "graded" && (
                      <span className="cl-muted">Reviewed by {activeSubmission.reviewedBy} · {formatWhen(activeSubmission.reviewedAt)}</span>
                    )}
                  </div>
                </div>

                {detail.submissions.filter((entry) => entry.studentId === activeSubmission.studentId).length > 1 && (
                  <div className="cl-history">
                    <span className="cl-eyebrow">Submission history</span>
                    {detail.submissions
                      .filter((entry) => entry.studentId === activeSubmission.studentId)
                      .map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          className={`cl-history-item${entry.id === activeSubmission.id ? " is-active" : ""}`}
                          onClick={() => setActiveSubmissionId(entry.id)}
                        >
                          v{entry.version} · {formatWhen(entry.submittedAt)} · {entry.marks === null ? "not graded" : `${entry.marks}/100`}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            )}

            {!activeSubmission && (detail.participants || []).length > 0 && (
              <p className="cl-project-empty"><Users size={14} /> No submissions yet. Drafts appear as students work.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
