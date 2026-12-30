import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  CheckCircle2,
  CreditCard,
  FileDown,
  Loader2,
  Lock,
  Printer,
  Ticket,
  X,
} from "lucide-react";
import { createExamOfficeApi } from "./examOfficeClient.js";
import { createHallTicketPdf, createTemplateHallTicketsPdf } from "./hallTicketPdf.js";
import { downloadBytes, printBlob } from "./resultPdf.js";
import "./results.css";
import "./examOffice.css";

const PAYMENT_METHODS = [
  ["upi", "UPI"],
  ["card", "Debit / credit card"],
  ["netbanking", "Net banking"],
  ["counter", "Pay at the counter"],
];

function dateLabel(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

export default function StudentExams({ role, teacher, student, auth, onToast }) {
  const [data, setData] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [template, setTemplate] = useState(null);
  const [institution, setInstitution] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [applying, setApplying] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("upi");
  const [confirmed, setConfirmed] = useState(false);

  const api = useMemo(() => createExamOfficeApi({ role, teacher, student, auth }), [role, teacher, student, auth]);

  const load = useCallback(async () => {
    try {
      const [formsPayload, ticketPayload, templatePayload] = await Promise.all([
        api.studentForms(),
        api.studentHallTickets(),
        api.hallTicketTemplate(),
      ]);
      setData(formsPayload);
      setTickets(ticketPayload.tickets || []);
      setTemplate(templatePayload.template || null);
      setInstitution(formsPayload.institution || ticketPayload.institution || null);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [api]);

  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    if (!applying) return;
    setBusy("apply");
    setError("");
    try {
      await api.apply(applying.id, { paymentMethod, confirm: confirmed });
      setApplying(null);
      setConfirmed(false);
      await load();
      onToast?.("Examination form submitted and locked. Your hall ticket follows after verification.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const downloadTicket = async (ticket) => {
    setBusy(ticket.id);
    try {
      const bytes = template
        ? await createTemplateHallTicketsPdf([ticket], template, { institution })
        : await createHallTicketPdf([ticket], { institution });
      downloadBytes(bytes, `hall-ticket-${ticket.number}.pdf`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const printTicket = async (ticket) => {
    setBusy(`print-${ticket.id}`);
    try {
      const bytes = template
        ? await createTemplateHallTicketsPdf([ticket], template, { institution })
        : await createHallTicketPdf([ticket], { institution });
      printBlob(new Blob([bytes], { type: "application/pdf" }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const markRead = async (notification) => {
    try {
      await api.readNotification(notification.id);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const unread = (data?.notifications || []).filter((notification) => !notification.readAt);

  return (
    <div className="rm-page ex-page">
      <header className="rm-page-head">
        <div>
          <span className="rm-eyebrow">Student workspace</span>
          <h1>Examinations</h1>
          <p>Your examination forms, fees, hall tickets and class timetable.</p>
        </div>
      </header>

      {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

      {!data && !error && <div className="rm-loading"><Loader2 size={18} className="rm-spin" /> Loading your examination details…</div>}

      {data && (
        <div className="ex-stack">
          <div className="st-hero">
            <strong>{data.student.name} · {data.student.className}</strong>
            <span>Enrollment {data.student.enrollmentNo} · {unread.length} unread notification(s)</span>
          </div>

          {unread.length > 0 && (
            <div className="rm-panel">
              <div className="rm-panel-head">
                <div>
                  <h3>Notifications</h3>
                  <span className="rm-muted">Sent class-wise when a form opens.</span>
                </div>
              </div>
              <div className="ex-stack">
                {unread.map((notification) => (
                  <div key={notification.id} className="st-notice">
                    <Bell size={15} />
                    <div>
                      <strong>{notification.title}</strong>
                      <div>{notification.body}</div>
                      <button type="button" className="rm-link" onClick={() => markRead(notification)}>Mark as read</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rm-panel">
            <div className="rm-panel-head">
              <div>
                <h3>Examination forms</h3>
                <span className="rm-muted">Only the forms for {data.student.className} are shown here.</span>
              </div>
            </div>

            <div className="ex-stack">
              {data.forms.map((form) => {
                const application = form.application;
                const locked = application && application.status !== "correction";
                return (
                  <article key={form.id} className={`st-form-card ${locked ? "is-locked" : ""}`}>
                    <header>
                      <div>
                        <strong>{form.name}</strong>
                        <span>{form.academicYear} · {form.examType} · fee {money(form.fee)}</span>
                      </div>
                      <span className={`rm-status ${form.state === "open" ? "rm-status-published" : form.state === "closed" ? "rm-status-verified" : "rm-status-marks_entry"}`}>
                        {form.state}
                      </span>
                    </header>

                    <div className="st-meta">
                      <span>Opens {dateLabel(form.opensAt)}</span>
                      <span>Deadline {dateLabel(form.closesAt)}</span>
                      <span>Hall tickets {dateLabel(form.hallTicketDue)}</span>
                    </div>

                    <div className="st-subjects">
                      <div className="st-subject-group">
                        <h4>Theory subjects</h4>
                        <ul>{form.subjects.map((subject) => <li key={subject.id}>{subject.name} · {subject.theoryInternalMax + subject.theoryExternalMax} marks</li>)}</ul>
                      </div>
                      <div className="st-subject-group">
                        <h4>Practical subjects</h4>
                        <ul>
                          {form.subjects.filter((subject) => subject.hasPractical).map((subject) => (
                            <li key={subject.id}>{subject.name} · {subject.practicalInternalMax + subject.practicalExternalMax} marks</li>
                          ))}
                          {!form.subjects.some((subject) => subject.hasPractical) && <li>No practical examination for this class.</li>}
                        </ul>
                      </div>
                    </div>

                    {application ? (
                      <div className="rm-inline" style={{ justifyContent: "space-between" }}>
                        <span className="st-lock-note"><Lock size={13} /> Submitted {dateLabel(application.submittedAt)} · {application.status}{application.hallTicketNumber ? ` · ${application.hallTicketNumber}` : ""}</span>
                        <span className="rm-muted">Paid {money(application.fee)} via {application.payment?.method} · {application.payment?.reference}</span>
                      </div>
                    ) : (
                      <div className="rm-inline" style={{ justifyContent: "space-between" }}>
                        <span className="rm-muted">{form.state === "open" ? "Fill the form and pay the examination fee to apply." : form.state === "closed" ? "The submission window has closed." : "The form opens on the configured date."}</span>
                        <button type="button" className="rm-btn rm-btn-primary" disabled={form.state !== "open"} onClick={() => { setApplying(form); setConfirmed(false); setPaymentMethod("upi"); }}>
                          <CreditCard size={15} /> Open examination form
                        </button>
                      </div>
                    )}

                    {application?.status === "correction" && (
                      <div className="rm-alert"><AlertTriangle size={14} /> The examination office reopened this form: {application.correction?.reason}. Submit again after correcting the details.</div>
                    )}
                  </article>
                );
              })}
              {!data.forms.length && <p className="rm-muted">No examination form has been published for your class yet.</p>}
            </div>
          </div>

          <div className="rm-panel">
            <div className="rm-panel-head">
              <div>
                <h3>Hall tickets</h3>
                <span className="rm-muted">Only your own hall tickets, with the papers you are registered for.</span>
              </div>
            </div>

            <div className="ex-stack">
              {tickets.map((ticket) => (
                <article key={ticket.id} className="st-ticket">
                  <header>
                    <div>
                      <div className="st-number">{ticket.number}</div>
                      <strong>{ticket.examName}</strong>
                      <div className="rm-muted">{ticket.className} · {ticket.academicYear}</div>
                    </div>
                    <div className="rm-inline">
                      <button type="button" className="rm-btn" onClick={() => downloadTicket(ticket)} disabled={busy === ticket.id}>
                        {busy === ticket.id ? <Loader2 size={14} className="rm-spin" /> : <FileDown size={14} />} PDF
                      </button>
                      <button type="button" className="rm-btn rm-btn-ghost" onClick={() => printTicket(ticket)} disabled={busy === `print-${ticket.id}`}>
                        <Printer size={14} /> Print
                      </button>
                    </div>
                  </header>

                  <table>
                    <thead><tr><th>Subject</th><th>Paper</th><th>Date</th><th>Time</th><th>Room</th></tr></thead>
                    <tbody>
                      {ticket.subjects.flatMap((subject) => {
                        const rows = [];
                        if (subject.theory) rows.push({ key: `${subject.subjectId}-t`, name: subject.name, type: "Theory", slot: subject.theory });
                        if (subject.practical) rows.push({ key: `${subject.subjectId}-p`, name: subject.name, type: "Practical", slot: subject.practical });
                        return rows;
                      }).map((row) => (
                        <tr key={row.key}>
                          <td>{row.name}</td>
                          <td>{row.type}</td>
                          <td>{dateLabel(row.slot.date)}</td>
                          <td>{row.slot.startTime}–{row.slot.endTime}</td>
                          <td>{row.slot.room || "—"}</td>
                        </tr>
                      ))}
                      {ticket.backlog.filter((subject) => subject.backlog).map((subject) => (
                        <tr key={`${subject.subjectId}-b`} className="is-backlog">
                          <td>{subject.name}</td>
                          <td>Backlog</td>
                          <td>{dateLabel(subject.backlog.date)}</td>
                          <td>{subject.backlog.startTime}–{subject.backlog.endTime}</td>
                          <td>{subject.backlog.room || "—"}</td>
                        </tr>
                      ))}
                      {!ticket.subjects.length && !ticket.backlog.length && (
                        <tr><td colSpan={5} className="rm-muted">The timetable is not published yet.</td></tr>
                      )}
                    </tbody>
                  </table>

                  <span className="rm-muted">
                    <BadgeCheck size={13} /> {ticket.timetablePublished ? "Timetable published" : "Timetable pending"} · Issued {dateLabel(ticket.issuedAt)}
                  </span>
                </article>
              ))}
              {!tickets.length && <p className="rm-muted">Hall tickets appear here after your application is approved and the examination office generates them.</p>}
            </div>
          </div>
        </div>
      )}

      {applying && (
        <div className="rm-modal-backdrop" role="dialog" aria-modal="true">
          <div className="rm-modal ex-modal">
            <div className="rm-modal-head">
              <h3>{applying.name} examination form</h3>
              <button type="button" className="rm-icon-btn" onClick={() => setApplying(null)} aria-label="Close"><X size={16} /></button>
            </div>

            <div className="rm-form-grid">
              <label><span>Student</span><input value={data.student.name} readOnly /></label>
              <label><span>Enrollment</span><input value={data.student.enrollmentNo} readOnly /></label>
              <label><span>Class</span><input value={data.student.className} readOnly /></label>
              <label><span>Academic year</span><input value={applying.academicYear} readOnly /></label>
              <label><span>Examination</span><input value={applying.name} readOnly /></label>
              <label><span>Examination fee</span><input value={money(applying.fee)} readOnly /></label>
            </div>

            <div className="st-subjects">
              <div className="st-subject-group">
                <h4>Theory subjects</h4>
                <ul>{applying.subjects.map((subject) => <li key={subject.id}>{subject.name}</li>)}</ul>
              </div>
              <div className="st-subject-group">
                <h4>Practical subjects</h4>
                <ul>
                  {applying.subjects.filter((subject) => subject.hasPractical).map((subject) => <li key={subject.id}>{subject.name}</li>)}
                  {!applying.subjects.some((subject) => subject.hasPractical) && <li>None for this class.</li>}
                </ul>
              </div>
            </div>

            <div className="rm-form-grid">
              <label>
                <span>Payment method</span>
                <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                  {PAYMENT_METHODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="rm-check">
                <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                <span>I verified my details. I understand the form locks after submission.</span>
              </label>
            </div>

            <div className="rm-actions">
              <button type="button" className="rm-btn rm-btn-primary" onClick={submit} disabled={!confirmed || busy === "apply"}>
                {busy === "apply" ? <Loader2 size={15} className="rm-spin" /> : <CheckCircle2 size={15} />} Pay {money(applying.fee)} and submit
              </button>
              <button type="button" className="rm-btn" onClick={() => setApplying(null)}>Cancel</button>
            </div>
            <p className="rm-muted" style={{ fontSize: 11.5 }}>
              <Ticket size={12} /> A hall ticket is generated after the deadline once the examination office approves your application.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
