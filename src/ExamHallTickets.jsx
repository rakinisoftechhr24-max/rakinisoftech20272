import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Download,
  FileDown,
  Loader2,
  Printer,
  RefreshCw,
  Ticket,
  Upload,
} from "lucide-react";
import {
  HALL_FIELD_GROUPS,
  HALL_FIELD_LABELS,
  HALL_SAMPLE,
  createHallTicketPdf,
  createTemplateHallTicketsPdf,
} from "./hallTicketPdf.js";
import { downloadBytes, printBlob } from "./resultPdf.js";

const ResultTemplateDesigner = lazy(() => import("./ResultTemplateDesigner.jsx"));

export default function ExamHallTickets({ api, examChoices, initialExamId, onToast }) {
  const [examId, setExamId] = useState(initialExamId || examChoices[0]?.examId || "");
  const [tickets, setTickets] = useState([]);
  const [template, setTemplate] = useState(null);
  const [institution, setInstitution] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [confirmForce, setConfirmForce] = useState(false);
  const [showDesigner, setShowDesigner] = useState(false);

  const load = useCallback(async () => {
    if (!examId) return;
    try {
      const [ticketPayload, templatePayload, overview] = await Promise.all([
        api.hallTickets(examId),
        api.hallTicketTemplate(),
        api.overview(),
      ]);
      setTickets(ticketPayload.tickets || []);
      setTemplate(templatePayload.template || null);
      setInstitution(overview.institution || null);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [api, examId]);

  useEffect(() => { load(); }, [load]);

  const buildBytes = useCallback(async (list) => {
    if (template) return createTemplateHallTicketsPdf(list, template, { institution });
    return createHallTicketPdf(list, { institution });
  }, [template, institution]);

  const generate = async () => {
    setBusy("generate");
    setError("");
    try {
      const payload = await api.generateHallTickets(examId, { force: true });
      setConfirmForce(false);
      await load();
      onToast?.(`${payload.created} hall ticket(s) issued.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const downloadOne = async (ticket) => {
    setBusy(ticket.id);
    try {
      const bytes = await buildBytes([ticket]);
      downloadBytes(bytes, `hall-ticket-${ticket.number}.pdf`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const downloadAll = async () => {
    setBusy("all");
    try {
      const bytes = await buildBytes(tickets);
      downloadBytes(bytes, `hall-tickets-${examChoices.find((choice) => choice.examId === examId)?.classId || "class"}.pdf`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const printAll = async () => {
    setBusy("print");
    try {
      const bytes = await buildBytes(tickets);
      printBlob(new Blob([bytes], { type: "application/pdf" }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const choice = useMemo(() => examChoices.find((entry) => entry.examId === examId) || null, [examChoices, examId]);

  return (
    <div className="ex-stack">
      <div className="rm-panel-head">
        <div>
          <h3>Hall tickets</h3>
          <span className="rm-muted">Issued class-wise, numbered sequentially and only for approved, paid applications.</span>
        </div>
        <div className="rm-inline">
          <select value={examId} onChange={(event) => setExamId(event.target.value)} aria-label="Examination">
            {examChoices.map((entry) => <option key={entry.examId} value={entry.examId}>{entry.label}</option>)}
          </select>
          <button type="button" className="rm-btn rm-btn-ghost" onClick={load}><RefreshCw size={14} /> Refresh</button>
        </div>
      </div>

      {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

      <div className="rm-panel">
        <div className="rm-panel-head">
          <div>
            <h3>{choice ? `${choice.label}` : "Choose an examination"}</h3>
            <span className="rm-muted">
              {tickets.length} ticket(s) issued · {template ? `official template: ${template.fileName}` : "default layout"}
            </span>
          </div>
          <div className="rm-inline">
            <button type="button" className="rm-btn rm-btn-primary" onClick={() => setConfirmForce(true)} disabled={!examId || busy === "generate"}>
              {busy === "generate" ? <Loader2 size={15} className="rm-spin" /> : <Ticket size={15} />} Generate now
            </button>
            <button type="button" className="rm-btn" onClick={downloadAll} disabled={!tickets.length || busy === "all"}>
              {busy === "all" ? <Loader2 size={15} className="rm-spin" /> : <Download size={15} />} Download all
            </button>
            <button type="button" className="rm-btn" onClick={printAll} disabled={!tickets.length || busy === "print"}>
              <Printer size={15} /> Print
            </button>
          </div>
        </div>

        <div className="rm-table-wrap">
          <table className="rm-table">
            <thead><tr><th>Hall ticket no.</th><th>Student</th><th>Enrollment</th><th>Subjects</th><th>Timetable</th><th>Issued</th><th /></tr></thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.id}>
                  <td className="rm-strong">{ticket.number}</td>
                  <td>{ticket.studentName}</td>
                  <td className="rm-muted">{ticket.enrollmentNo}</td>
                  <td>{ticket.subjects.length}{ticket.backlog.length ? ` + ${ticket.backlog.length} backlog` : ""}</td>
                  <td className="rm-muted">{ticket.timetablePublished ? "published" : "pending"}</td>
                  <td className="rm-muted">{new Date(ticket.issuedAt).toLocaleString()}</td>
                  <td>
                    <button type="button" className="rm-link" onClick={() => downloadOne(ticket)} disabled={busy === ticket.id}>
                      <FileDown size={13} /> PDF
                    </button>
                  </td>
                </tr>
              ))}
              {!tickets.length && <tr><td colSpan={7} className="rm-muted">No hall tickets issued for this examination yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rm-panel">
        <div className="rm-panel-head">
          <div>
            <h3>Official hall ticket format</h3>
            <span className="rm-muted">Upload the PDF the examination office uses, then place the student and subject values on it.</span>
          </div>
          <button type="button" className="rm-btn rm-btn-ghost" onClick={() => setShowDesigner((current) => !current)}>
            <Upload size={14} /> {showDesigner ? "Hide designer" : template ? "Edit template" : "Upload template"}
          </button>
        </div>

        {showDesigner && (
          <Suspense fallback={<div className="rm-loading"><Loader2 size={16} className="rm-spin" /> Loading the template designer…</div>}>
            <ResultTemplateDesigner
              template={template}
              fieldGroups={HALL_FIELD_GROUPS}
              fieldLabels={HALL_FIELD_LABELS}
              sample={HALL_SAMPLE}
              saveTemplate={(body) => api.saveHallTicketTemplate(body)}
              buildPdf={(samples, draft) => createTemplateHallTicketsPdf(samples, draft, { institution })}
              heading="Official hall ticket template"
              description="Upload the PDF used by the examination office, then click the page to place the student and examination values."
              emptyTitle="No hall ticket template"
              emptyText="Hall tickets currently use the built-in class-wise layout. Upload the examination office PDF to match their format."
              templateName="hall ticket template"
              onSaved={load}
              onToast={onToast}
            />
          </Suspense>
        )}
      </div>

      {confirmForce && (
        <div className="rm-modal-backdrop" role="dialog" aria-modal="true">
          <div className="rm-modal ex-modal-small">
            <div className="rm-modal-head">
              <h3>Generate hall tickets now</h3>
              <button type="button" className="rm-icon-btn" onClick={() => setConfirmForce(false)} aria-label="Close"><Ticket size={16} /></button>
            </div>
            <p className="rm-muted">
              Hall tickets are generated automatically ten days after the application deadline. Generating now issues them for every approved and paid application in this class.
            </p>
            <div className="rm-actions">
              <button type="button" className="rm-btn rm-btn-primary" onClick={generate} disabled={busy === "generate"}>
                {busy === "generate" ? <Loader2 size={15} className="rm-spin" /> : <Ticket size={15} />} Generate hall tickets
              </button>
              <button type="button" className="rm-btn" onClick={() => setConfirmForce(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
