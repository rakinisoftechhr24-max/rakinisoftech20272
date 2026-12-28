import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellRing,
  BookOpenCheck,
  CalendarClock,
  ChevronRight,
  CloudOff,
  Code2,
  Loader2,
  RefreshCw,
  Send,
  Target,
  WifiOff,
} from "lucide-react";
import { LANGUAGES } from "./codeLabData.js";
import {
  STATUS_LABELS,
  deadlineState,
  formatWhen,
  projectDrafts,
} from "./codeProjectsClient.js";

function StatusChip({ status }) {
  return <span className={`cl-status cl-status-${status}`}>{STATUS_LABELS[status] || status}</span>;
}

function Section({ icon, title, children }) {
  if (!children) return null;
  return (
    <div className="cl-detail-section">
      <span className="cl-detail-section-title">{icon}{title}</span>
      <div className="cl-detail-section-body">{children}</div>
    </div>
  );
}

export default function StudentProjects({ api, student, notifications, onReadNotifications, onStartProject, onToast, online, onRefreshNotifications }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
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
    load();
  }, [load]);

  const openProject = useCallback(async (projectId) => {
    setSelectedId(projectId);
    setBusy(true);
    try {
      setDetail(await api.get(projectId));
      setError("");
    } catch (requestError) {
      setError(requestError.message);
      setDetail(projects.find((entry) => entry.id === projectId) || null);
    } finally {
      setBusy(false);
    }
  }, [api, projects]);

  const openFromNotification = async (notification) => {
    if (!notification.read) {
      onReadNotifications?.([notification.id]);
    }
    if (notification.projectId) await openProject(notification.projectId);
  };

  const draft = useMemo(() => (detail ? projectDrafts.load(detail.id) : null), [detail]);

  const submitDraft = async () => {
    if (!detail || !draft) return;
    setSubmitting(true);
    try {
      await api.submit(detail.id, { code: draft.code, language: draft.language || detail.language, notes: "" });
      onToast?.(`${detail.title} submitted to ${detail.teacherName}.`);
      await Promise.all([load(), openProject(detail.id), onRefreshNotifications?.()]);
    } catch (requestError) {
      onToast?.(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const unread = notifications.filter((entry) => !entry.read);

  return (
    <div className="cl-projects">
      <aside className="cl-project-list">
        <header className="cl-project-list-head">
          <div>
            <strong>My projects</strong>
            <span>{projects.length} assigned</span>
          </div>
          <button type="button" className="cl-btn cl-btn-ghost cl-btn-sm" onClick={() => { load(); onRefreshNotifications?.(); }}>
            <RefreshCw size={14} />
          </button>
        </header>

        {!online && (
          <p className="cl-offline-note"><WifiOff size={13} /> Offline — showing saved projects. Drafts stay on this device.</p>
        )}

        {unread.length > 0 && (
          <div className="cl-notifications">
            <span className="cl-notifications-title"><BellRing size={13} /> {unread.length} new</span>
            {unread.slice(0, 4).map((notification) => (
              <button key={notification.id} type="button" className="cl-notification" onClick={() => openFromNotification(notification)}>
                <span className="cl-notification-dot" />
                <span>
                  <strong>{notification.title}</strong>
                  <em>{notification.body}</em>
                </span>
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
        )}

        {loading && <p className="cl-project-empty"><Loader2 size={15} className="cl-spin" /> Loading projects…</p>}
        {!loading && error && <p className="cl-project-empty cl-error-text">{error}</p>}
        {!loading && !projects.length && !error && (
          <p className="cl-project-empty">No projects yet. Your teacher's assignments appear here automatically.</p>
        )}

        <div className="cl-project-cards">
          {projects.map((project) => {
            const due = deadlineState(project.deadline);
            return (
              <button
                key={project.id}
                type="button"
                className={`cl-project-card${selectedId === project.id ? " is-active" : ""}`}
                onClick={() => openProject(project.id)}
              >
                <span className="cl-project-card-top">
                  <strong>{project.title}</strong>
                  <StatusChip status={project.myStatus || "not_started"} />
                </span>
                <span className="cl-project-card-meta">
                  {project.theme || "Project"} · {LANGUAGES.find((entry) => entry.id === project.language)?.label || project.language}
                </span>
                <span className={`cl-due cl-due-${due.tone}`}>{due.label}</span>
              </button>
            );
          })}
        </div>
      </aside>

      <section className="cl-project-detail">
        {!selectedId && (
          <div className="cl-project-placeholder">
            <BookOpenCheck size={22} />
            <strong>Pick a project to begin</strong>
            <p>Open it in the compiler, test your code, then submit it to your teacher.</p>
          </div>
        )}

        {selectedId && busy && !detail && <p className="cl-project-empty"><Loader2 size={15} className="cl-spin" /> Loading project…</p>}

        {detail && (
          <div className="cl-student-project">
            <header className="cl-review-head">
              <div>
                <span className="cl-eyebrow">{detail.theme || "Project"}</span>
                <h3>{detail.title}</h3>
                <p className="cl-muted">
                  {detail.teacherName} · <CalendarClock size={12} /> {formatWhen(detail.deadline)}
                </p>
              </div>
              <div className="cl-student-actions">
                <button
                  type="button"
                  className="cl-btn cl-btn-primary"
                  onClick={() => onStartProject(detail)}
                >
                  <Code2 size={15} /> {detail.mySubmission ? "Continue in compiler" : "Start in compiler"}
                </button>
                {draft && (
                  <button type="button" className="cl-btn cl-btn-ghost" onClick={submitDraft} disabled={submitting}>
                    {submitting ? <Loader2 size={15} className="cl-spin" /> : <Send size={15} />}
                    Submit saved draft
                  </button>
                )}
              </div>
            </header>

            <div className="cl-review-stats">
              <StatusChip status={detail.myStatus || (detail.mySubmission ? detail.mySubmission.status : "not_started")} />
              <span className="cl-pill">{LANGUAGES.find((entry) => entry.id === detail.language)?.label || detail.language}</span>
              {detail.myDraft && <span className="cl-muted">Draft saved {formatWhen(detail.myDraft.updatedAt)}</span>}
              {!online && <span className="cl-muted"><CloudOff size={12} /> saved on this device</span>}
            </div>

            <Section icon={<BookOpenCheck size={13} />} title="Description">{detail.description}</Section>
            <Section icon={<Target size={13} />} title="Objectives">{detail.objectives}</Section>
            <Section icon={<Target size={13} />} title="Development requirements">{detail.requirements}</Section>
            <Section icon={<Bell size={13} />} title="Instructions">{detail.instructions}</Section>

            {detail.mySubmission && (
              <div className="cl-feedback-card">
                <div className="cl-feedback-head">
                  <strong>Submission {detail.mySubmission.version}</strong>
                  <span className="cl-muted">{formatWhen(detail.mySubmission.submittedAt)}</span>
                  {detail.mySubmission.status === "graded" && (
                    <span className="cl-marks">{detail.mySubmission.marks}/100{detail.mySubmission.grade ? ` · ${detail.mySubmission.grade}` : ""}</span>
                  )}
                </div>
                {detail.mySubmission.status === "graded" ? (
                  <>
                    {detail.mySubmission.feedback && <p><strong>Feedback:</strong> {detail.mySubmission.feedback}</p>}
                    {detail.mySubmission.suggestions && <p><strong>Next revision:</strong> {detail.mySubmission.suggestions}</p>}
                    {detail.mySubmission.decision === "changes" && (
                      <p className="cl-muted">Your teacher asked for another revision. Update the code and submit again.</p>
                    )}
                    <span className="cl-muted">Reviewed by {detail.mySubmission.reviewedBy} · {formatWhen(detail.mySubmission.reviewedAt)}</span>
                  </>
                ) : (
                  <p className="cl-muted">Waiting for {detail.teacherName} to review this submission.</p>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
