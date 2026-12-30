import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileText,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { createExamOfficeApi } from "./examOfficeClient.js";
import { classIdOf, createResultsApi } from "./resultsClient.js";
import { formatMark } from "./resultPdf.js";
import ExamHallTickets from "./ExamHallTickets.jsx";
import ExamTimetable from "./ExamTimetable.jsx";
import "./results.css";
import "./examOffice.css";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "forms", label: "Forms & deadlines" },
  { key: "applications", label: "Applications" },
  { key: "fees", label: "Fees" },
  { key: "hall", label: "Hall tickets" },
  { key: "timetable", label: "Timetable" },
  { key: "backlogs", label: "Backlogs" },
  { key: "holidays", label: "Holidays" },
];

const today = () => new Date().toISOString().slice(0, 10);

function stateBadge(state) {
  const map = {
    open: "rm-status-published",
    scheduled: "rm-status-marks_entry",
    closed: "rm-status-verified",
    draft: "rm-status-draft",
  };
  return <span className={`rm-status ${map[state] || "rm-status-draft"}`}>{state}</span>;
}

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function dateLabel(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function OverviewPanel({ api, onGo }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api.overview());
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [api]);

  useEffect(() => { load(); }, [load]);

  if (error) return <div className="rm-alert"><AlertTriangle size={15} /> {error} <button type="button" className="rm-btn rm-btn-ghost" onClick={load}><RefreshCw size={14} /> Refresh</button></div>;
  if (!data) return <div className="rm-loading"><Loader2 size={18} className="rm-spin" /> Loading the examination office…</div>;

  const cards = [
    { label: "Open forms", value: data.counts.openForms, hint: `${data.counts.forms} configured`, tab: "forms" },
    { label: "Applications", value: data.counts.applications, hint: `${data.counts.submitted} awaiting verification`, tab: "applications" },
    { label: "Hall tickets", value: data.counts.hallTickets, hint: data.nextHallTicket ? `next batch ${dateLabel(data.nextHallTicket.due)}` : "class-wise numbering", tab: "hall" },
    { label: "Fees collected", value: money(data.fees.collected), hint: `${money(data.fees.pending)} pending`, tab: "fees" },
  ];

  return (
    <div className="ex-stack">
      <div className="ex-cards">
        {cards.map((card) => (
          <button type="button" key={card.label} className="ex-card" onClick={() => onGo(card.tab)}>
            <span>{card.label}</span>
            <strong>{card.value}</strong>
            <em>{card.hint}</em>
          </button>
        ))}
      </div>

      <div className="rm-grid-two">
        <div className="rm-panel">
          <div className="rm-panel-head">
            <div>
              <h3>Automation</h3>
              <span className="rm-muted">Forms open on their configured date and hall tickets follow ten days after the deadline.</span>
            </div>
          </div>
          <ul className="ex-list">
            <li><BadgeCheck size={15} /> {data.counts.openForms} form(s) open for students right now</li>
            <li><CalendarDays size={15} /> {data.nextHallTicket ? `Hall tickets for ${data.nextHallTicket.formName} generate on ${dateLabel(data.nextHallTicket.due)}` : "No hall ticket batch is pending"}</li>
            <li><ClipboardList size={15} /> {data.counts.publishedTimetables} published timetable(s)</li>
            <li><FileText size={15} /> {data.counts.holidays} holiday(s) excluded from scheduling</li>
          </ul>
        </div>

        <div className="rm-panel">
          <div className="rm-panel-head">
            <div>
              <h3>Verification queue</h3>
              <span className="rm-muted">Approve paid applications to make students eligible for hall tickets.</span>
            </div>
            <button type="button" className="rm-btn rm-btn-ghost" onClick={load}><RefreshCw size={14} /> Refresh</button>
          </div>
          <div className="ex-queue">
            <div><strong>{data.counts.submitted}</strong><span>submitted</span></div>
            <div><strong>{data.counts.approved}</strong><span>approved</span></div>
            <div><strong>{data.counts.rejected}</strong><span>rejected</span></div>
          </div>
          <button type="button" className="rm-btn" onClick={() => onGo("applications")}>Open applications</button>
        </div>
      </div>
    </div>
  );
}

function FormsPanel({ api, resultsApi, classOptions, onToast, onGo }) {
  const [forms, setForms] = useState([]);
  const [registry, setRegistry] = useState(null);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState("");
  const [form, setForm] = useState({
    name: "",
    academicYear: "2026-27",
    examType: "both",
    fee: 500,
    opensAt: today(),
    closesAt: today(),
    classIds: [],
    autoHallTickets: true,
  });

  const load = useCallback(async () => {
    try {
      const [formPayload, registryPayload] = await Promise.all([api.forms(), resultsApi.registry()]);
      setForms(formPayload.forms || []);
      setRegistry(registryPayload);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [api, resultsApi]);

  useEffect(() => { load(); }, [load]);

  const classes = registry?.classes || [];
  const classByName = useMemo(() => new Map(classes.map((entry) => [entry.id, entry])), [classes]);
  const options = useMemo(() => classOptions.map((option) => (
    typeof option === "string" ? { id: classIdOf(option), name: option } : option
  )), [classOptions]);

  const toggleClass = (classId) => setForm((current) => ({
    ...current,
    classIds: current.classIds.includes(classId)
      ? current.classIds.filter((id) => id !== classId)
      : [...current.classIds, classId],
  }));

  const create = async () => {
    setBusy("create");
    setError("");
    try {
      await api.createForm(form);
      setShowCreate(false);
      setForm({ name: "", academicYear: "2026-27", examType: "both", fee: 500, opensAt: today(), closesAt: today(), classIds: [], autoHallTickets: true });
      await load();
      onToast?.("Examination form created. It opens automatically on the configured date.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const remove = async (entry) => {
    setBusy(entry.id);
    try {
      await api.deleteForm(entry.id);
      await load();
      onToast?.(`${entry.name} removed.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const preview = form.classIds.map((id) => classByName.get(id)).filter(Boolean);

  return (
    <div className="ex-stack">
      <div className="rm-panel-head">
        <div>
          <h3>Examination forms</h3>
          <span className="rm-muted">One form per class, with the class subjects fetched from Subject Management.</span>
        </div>
        <button type="button" className="rm-btn rm-btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={15} /> New examination form
        </button>
      </div>

      {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

      <div className="ex-form-list">
        {forms.map((entry) => (
          <article className="ex-form-card" key={entry.id}>
            <header>
              <div>
                <strong>{entry.name}</strong>
                <span>{entry.academicYear} · {entry.examType} · {money(entry.fee)}</span>
              </div>
              {stateBadge(entry.state)}
            </header>
            <div className="ex-form-meta">
              <span><CalendarDays size={13} /> {dateLabel(entry.opensAt)} → {dateLabel(entry.closesAt)}</span>
              <span><FileText size={13} /> {entry.applications} applications · {entry.approved} approved</span>
              <span><ClipboardList size={13} /> {entry.tickets} hall tickets</span>
            </div>
            <div className="ex-chips">
              {entry.classes.map((klass) => (
                <span key={klass.classId} className="ex-chip">
                  {klass.className}
                  <em>{klass.subjects.filter((subject) => subject.hasPractical).length} practical</em>
                </span>
              ))}
            </div>
            <footer>
              <span className="rm-muted">Hall tickets due {dateLabel(entry.hallTicketDue)}</span>
              <div className="rm-inline">
                <button type="button" className="rm-link" onClick={() => onGo("applications", entry.id)}>Applications</button>
                {entry.classes[0]?.examId && (
                  <button type="button" className="rm-link" onClick={() => onGo("timetable", entry.classes[0].examId)}>Timetable</button>
                )}
                {!entry.applications && (
                  <button type="button" className="rm-link rm-link-danger" onClick={() => remove(entry)} disabled={busy === entry.id}>
                    <Trash2 size={13} /> Delete
                  </button>
                )}
              </div>
            </footer>
          </article>
        ))}
        {!forms.length && <p className="rm-muted">No examination forms yet. Create one to open applications for a class.</p>}
      </div>

      {showCreate && (
        <div className="rm-modal-backdrop" role="dialog" aria-modal="true">
          <div className="rm-modal ex-modal">
            <div className="rm-modal-head">
              <h3>New examination form</h3>
              <button type="button" className="rm-icon-btn" onClick={() => setShowCreate(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <div className="rm-form-grid">
              <label><span>Examination name</span><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Mid-Term Examination" /></label>
              <label><span>Academic year</span><input value={form.academicYear} onChange={(event) => setForm({ ...form, academicYear: event.target.value })} /></label>
              <label>
                <span>Examination type</span>
                <select value={form.examType} onChange={(event) => setForm({ ...form, examType: event.target.value })}>
                  <option value="both">Theory and practical</option>
                  <option value="theory">Theory only</option>
                  <option value="practical">Practical only</option>
                </select>
              </label>
              <label><span>Examination fee (₹)</span><input type="number" min="0" value={form.fee} onChange={(event) => setForm({ ...form, fee: event.target.value })} /></label>
              <label><span>Application opens</span><input type="date" value={form.opensAt} onChange={(event) => setForm({ ...form, opensAt: event.target.value })} /></label>
              <label><span>Submission deadline</span><input type="date" value={form.closesAt} onChange={(event) => setForm({ ...form, closesAt: event.target.value })} /></label>
              <label className="rm-check">
                <input type="checkbox" checked={form.autoHallTickets} onChange={(event) => setForm({ ...form, autoHallTickets: event.target.checked })} />
                <span>Generate hall tickets automatically 10 days after the deadline</span>
              </label>
            </div>

            <div className="ex-class-picker">
              <span className="ex-label">Applicable classes</span>
              <div className="ex-class-grid">
                {options.map((option) => {
                  const klass = classes.find((entry) => entry.name === option.name);
                  const subjects = klass?.subjects || [];
                  return (
                    <label key={option.name} className={`ex-class-option ${form.classIds.includes(option.id) ? "is-active" : ""}`}>
                      <input type="checkbox" checked={form.classIds.includes(option.id)} onChange={() => toggleClass(option.id)} />
                      <span>
                        <strong>{option.name}</strong>
                        <em>{subjects.length ? `${subjects.length} subjects · ${subjects.filter((subject) => subject.hasPractical).length} practical` : "no subjects configured"}</em>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {preview.length > 0 && (
              <div className="ex-subject-preview">
                {preview.map((klass) => (
                  <div key={klass.id}>
                    <strong>{klass.name}</strong>
                    <div className="ex-chips">
                      {klass.subjects.map((subject) => (
                        <span key={subject.id} className={`ex-chip ${subject.hasPractical ? "is-practical" : ""}`}>
                          {subject.name}
                          <em>{formatMark(subject.theoryInternalMax)} + {formatMark(subject.theoryExternalMax)}{subject.hasPractical ? " · practical" : ""}</em>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rm-actions">
              <button type="button" className="rm-btn rm-btn-primary" onClick={create} disabled={busy === "create" || !form.name.trim() || !form.classIds.length}>
                {busy === "create" ? <Loader2 size={15} className="rm-spin" /> : <Plus size={15} />} Create examination form
              </button>
              <button type="button" className="rm-btn" onClick={() => setShowCreate(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ApplicationsPanel({ api, forms, initialFormId, onToast }) {
  const [formId, setFormId] = useState(initialFormId || "");
  const [status, setStatus] = useState("");
  const [applications, setApplications] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [reopenFor, setReopenFor] = useState(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    try {
      const payload = await api.applications(formId);
      setApplications(payload.applications || []);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [api, formId]);

  useEffect(() => { load(); }, [load]);

  const decide = async (application, decision) => {
    setBusy(application.id);
    try {
      await api.decideApplication(application.id, { decision });
      await load();
      onToast?.(`${application.studentName} ${decision === "approve" ? "approved" : "rejected"}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const reopen = async () => {
    setBusy(reopenFor.id);
    try {
      await api.reopenApplication(reopenFor.id, { reason });
      setReopenFor(null);
      setReason("");
      await load();
      onToast?.(`${reopenFor.studentName} can correct the form once more.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const visible = applications.filter((application) => !status || application.status === status);

  return (
    <div className="ex-stack">
      <div className="rm-panel-head">
        <div>
          <h3>Student applications</h3>
          <span className="rm-muted">Submitted forms are locked. Approve paid applications to issue hall tickets.</span>
        </div>
        <div className="rm-inline">
          <select value={formId} onChange={(event) => setFormId(event.target.value)} aria-label="Filter by form">
            <option value="">All forms</option>
            {forms.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.academicYear}</option>)}
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="submitted">Submitted</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="correction">Correction</option>
          </select>
        </div>
      </div>

      {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

      <div className="rm-table-wrap">
        <table className="rm-table">
          <thead>
            <tr><th>Student</th><th>Class</th><th>Form</th><th>Fee</th><th>Submitted</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {visible.map((application) => (
              <tr key={application.id}>
                <td>
                  <div className="rm-strong">{application.studentName}</div>
                  <div className="rm-muted">{application.enrollmentNo}</div>
                </td>
                <td>{application.className}</td>
                <td>{application.formName}</td>
                <td>
                  <div>{money(application.fee)}</div>
                  <div className="rm-muted">{application.payment?.status === "paid" ? `${application.payment.method} · ${application.payment.reference}` : "unpaid"}</div>
                </td>
                <td className="rm-muted">{application.submittedAt ? new Date(application.submittedAt).toLocaleString() : "—"}</td>
                <td><span className={`rm-status ${application.status === "approved" ? "rm-status-published" : application.status === "rejected" ? "rm-status-finalized" : "rm-status-marks_entry"}`}>{application.status}</span></td>
                <td>
                  <div className="rm-inline">
                    {application.status !== "approved" && (
                      <button type="button" className="rm-link" onClick={() => decide(application, "approve")} disabled={busy === application.id || application.payment?.status !== "paid"}>
                        <CheckCircle2 size={13} /> Approve
                      </button>
                    )}
                    {application.status === "submitted" && (
                      <button type="button" className="rm-link rm-link-danger" onClick={() => decide(application, "reject")} disabled={busy === application.id}>
                        <X size={13} /> Reject
                      </button>
                    )}
                    {application.status !== "correction" && (
                      <button type="button" className="rm-link" onClick={() => { setReopenFor(application); setReason(""); }}>
                        <Unlock size={13} /> Reopen
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!visible.length && <tr><td colSpan={7} className="rm-muted">No applications match this filter.</td></tr>}
          </tbody>
        </table>
      </div>

      {reopenFor && (
        <div className="rm-modal-backdrop" role="dialog" aria-modal="true">
          <div className="rm-modal ex-modal-small">
            <div className="rm-modal-head">
              <h3>Reopen for correction</h3>
              <button type="button" className="rm-icon-btn" onClick={() => setReopenFor(null)} aria-label="Close"><X size={16} /></button>
            </div>
            <p className="rm-muted">The student can edit and resubmit {reopenFor.studentName}'s form once. The reason is written to the audit trail.</p>
            <label className="rm-field"><span>Reason</span><input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Enrollment number printed incorrectly" /></label>
            <div className="rm-actions">
              <button type="button" className="rm-btn rm-btn-primary" onClick={reopen} disabled={!reason.trim() || busy === reopenFor.id}>
                <Unlock size={14} /> Reopen application
              </button>
              <button type="button" className="rm-btn" onClick={() => setReopenFor(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FeesPanel({ api }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.fees().then(setData).catch((requestError) => setError(requestError.message));
  }, [api]);

  if (error) return <div className="rm-alert"><AlertTriangle size={15} /> {error} <button type="button" className="rm-btn rm-btn-ghost" onClick={load}><RefreshCw size={14} /> Refresh</button></div>;
  if (!data) return <div className="rm-loading"><Loader2 size={18} className="rm-spin" /> Loading fee records…</div>;

  return (
    <div className="ex-stack">
      <div className="rm-panel">
        <div className="rm-panel-head">
          <div>
            <h3>Examination fees</h3>
            <span className="rm-muted">Fees are set per form, so different examinations can charge different amounts.</span>
          </div>
          <span className="rm-status rm-status-published"><CreditCard size={13} /> {money(data.rows.reduce((sum, row) => sum + row.collected, 0))} collected</span>
        </div>
        <div className="rm-table-wrap">
          <table className="rm-table">
            <thead><tr><th>Form</th><th>Academic year</th><th>Fee</th><th>Applications</th><th>Paid</th><th>Collected</th><th>Expected</th><th>State</th></tr></thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.formId}>
                  <td className="rm-strong">{row.formName}</td>
                  <td>{row.academicYear}</td>
                  <td>{money(row.fee)}</td>
                  <td>{row.applications}</td>
                  <td>{row.paid}</td>
                  <td className="rm-strong">{money(row.collected)}</td>
                  <td className="rm-muted">{money(row.expected)}</td>
                  <td>{stateBadge(row.state)}</td>
                </tr>
              ))}
              {!data.rows.length && <tr><td colSpan={8} className="rm-muted">No examination forms yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rm-panel">
        <div className="rm-panel-head">
          <div>
            <h3>Payment records</h3>
            <span className="rm-muted">Every payment carries the reference returned by the payment gateway.</span>
          </div>
        </div>
        <div className="rm-table-wrap">
          <table className="rm-table">
            <thead><tr><th>Student</th><th>Class</th><th>Form</th><th>Fee</th><th>Method</th><th>Reference</th><th>Paid</th><th>Application</th></tr></thead>
            <tbody>
              {data.payments.map((payment) => (
                <tr key={payment.id}>
                  <td><div className="rm-strong">{payment.studentName}</div><div className="rm-muted">{payment.enrollmentNo}</div></td>
                  <td>{payment.className}</td>
                  <td>{payment.formName}</td>
                  <td>{money(payment.fee)}</td>
                  <td>{payment.method || "—"}</td>
                  <td className="rm-muted">{payment.reference || "—"}</td>
                  <td className="rm-muted">{payment.paidAt ? new Date(payment.paidAt).toLocaleString() : "—"}</td>
                  <td>{payment.applicationStatus}</td>
                </tr>
              ))}
              {!data.payments.length && <tr><td colSpan={8} className="rm-muted">No payments recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function BacklogsPanel({ api, examChoices, initialExamId }) {
  const [examId, setExamId] = useState(initialExamId || examChoices[0]?.examId || "");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!examId) return;
    api.backlogs(examId).then(setData).catch((requestError) => setError(requestError.message));
  }, [api, examId]);

  return (
    <div className="ex-stack">
      <div className="rm-panel-head">
        <div>
          <h3>Backlog examinations</h3>
          <span className="rm-muted">Backlog subjects come from earlier published results of the same class.</span>
        </div>
        <select value={examId} onChange={(event) => setExamId(event.target.value)} aria-label="Examination">
          {examChoices.map((choice) => <option key={choice.examId} value={choice.examId}>{choice.label}</option>)}
        </select>
      </div>

      {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

      <div className="rm-table-wrap">
        <table className="rm-table">
          <thead><tr><th>Student</th><th>Enrollment</th><th>Backlog subjects</th></tr></thead>
          <tbody>
            {(data?.rows || []).map((row) => (
              <tr key={row.studentId}>
                <td className="rm-strong">{row.studentName}</td>
                <td className="rm-muted">{row.enrollmentNo}</td>
                <td>
                  <div className="ex-chips">
                    {row.subjects.map((subject) => (
                      <span key={subject.name} className="ex-chip is-backlog">
                        {subject.name}
                        <em>{subject.fromExamName || "earlier examination"}</em>
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
            {data && !data.rows.length && <tr><td colSpan={3} className="rm-muted">No student in this class has a backlog.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function HolidaysPanel({ api, onToast }) {
  const [holidays, setHolidays] = useState([]);
  const [form, setForm] = useState({ date: today(), name: "", type: "public" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const payload = await api.holidays();
      setHolidays(payload.holidays || []);
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [api]);

  useEffect(() => { load(); }, [load]);

  const add = async () => {
    setBusy("add");
    try {
      await api.addHoliday(form);
      setForm({ date: today(), name: "", type: "public" });
      await load();
      onToast?.("Holiday added. Timetable generation skips it.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const remove = async (holiday) => {
    setBusy(holiday.id);
    try {
      await api.removeHoliday(holiday.id);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="ex-stack">
      <div className="rm-panel">
        <div className="rm-panel-head">
          <div>
            <h3>Holidays</h3>
            <span className="rm-muted">Public and institutional holidays are never used for examinations.</span>
          </div>
        </div>

        {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

        <div className="rm-form">
          <label><span>Date</span><input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label>
          <label className="rm-grow"><span>Holiday name</span><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Holi" /></label>
          <label>
            <span>Type</span>
            <select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
              <option value="public">Public holiday</option>
              <option value="institution">Institution holiday</option>
            </select>
          </label>
          <button type="button" className="rm-btn rm-btn-primary" onClick={add} disabled={!form.name.trim() || busy === "add"}>
            <Plus size={15} /> Add holiday
          </button>
        </div>

        <div className="rm-table-wrap">
          <table className="rm-table">
            <thead><tr><th>Date</th><th>Holiday</th><th>Type</th><th /></tr></thead>
            <tbody>
              {holidays.map((holiday) => (
                <tr key={holiday.id}>
                  <td className="rm-strong">{dateLabel(holiday.date)}</td>
                  <td>{holiday.name}</td>
                  <td className="rm-muted">{holiday.type}</td>
                  <td>
                    <button type="button" className="rm-icon-btn" onClick={() => remove(holiday)} disabled={busy === holiday.id} aria-label="Remove holiday">
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
              {!holidays.length && <tr><td colSpan={4} className="rm-muted">No holidays configured.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function ExamManagement({ role, teacher, student, auth, classOptions = [], onToast }) {
  const [tab, setTab] = useState("overview");
  const [focusId, setFocusId] = useState("");
  const [forms, setForms] = useState([]);
  const [error, setError] = useState("");

  const api = useMemo(() => createExamOfficeApi({ role, teacher, student, auth }), [role, teacher, student, auth]);
  const resultsApi = useMemo(() => createResultsApi({ role, teacher, student, auth }), [role, teacher, student, auth]);

  const loadForms = useCallback(async () => {
    try {
      const payload = await api.forms();
      setForms(payload.forms || []);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [api]);

  useEffect(() => { loadForms(); }, [loadForms]);

  const examChoices = useMemo(() => forms.flatMap((entry) => entry.classes
    .filter((klass) => klass.examId)
    .map((klass) => ({
      examId: klass.examId,
      classId: klass.classId,
      formId: entry.id,
      label: `${klass.className} · ${entry.name} · ${entry.academicYear}`,
    }))), [forms]);

  const go = (nextTab, id = "") => {
    setTab(nextTab);
    setFocusId(id);
  };

  if (role !== "Admin") {
    return <div className="rm-page"><div className="rm-alert"><Lock size={15} /> The examination office is available to administrators.</div></div>;
  }

  return (
    <div className="rm-page ex-page">
      <header className="rm-page-head">
        <div>
          <span className="rm-eyebrow">Examination office</span>
          <h1>Examinations</h1>
          <p>Forms, fees, hall tickets, class-wise timetables and backlogs in one place.</p>
        </div>
        <button type="button" className="rm-btn rm-btn-ghost" onClick={loadForms}><RefreshCw size={14} /> Refresh</button>
      </header>

      {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

      <nav className="rm-tabs" aria-label="Examination sections">
        {TABS.map((entry) => (
          <button
            type="button"
            key={entry.key}
            className={tab === entry.key ? "is-active" : ""}
            onClick={() => go(entry.key)}
          >
            {entry.label}
          </button>
        ))}
      </nav>

      {tab === "overview" && <OverviewPanel api={api} onGo={go} />}
      {tab === "forms" && <FormsPanel api={api} resultsApi={resultsApi} classOptions={classOptions} onToast={onToast} onGo={go} />}
      {tab === "applications" && <ApplicationsPanel api={api} forms={forms} initialFormId={focusId} onToast={onToast} />}
      {tab === "fees" && <FeesPanel api={api} />}
      {tab === "hall" && (
        <ExamHallTickets api={api} examChoices={examChoices} initialExamId={focusId} onToast={onToast} />
      )}
      {tab === "timetable" && (
        <ExamTimetable api={api} examChoices={examChoices} initialExamId={focusId} onToast={onToast} />
      )}
      {tab === "backlogs" && <BacklogsPanel api={api} examChoices={examChoices} initialExamId={focusId} />}
      {tab === "holidays" && <HolidaysPanel api={api} onToast={onToast} />}
    </div>
  );
}
