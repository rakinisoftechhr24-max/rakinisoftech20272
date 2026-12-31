import { useCallback, useEffect, useRef, useState } from "react";
import {
  BadgeCheck, BookOpenCheck, CheckCircle2, ClipboardCheck, Download, FileSpreadsheet, FileText, Loader2, Mic, MicOff,
  Send, ShieldCheck, Sparkles, Undo2, Users, Volume2, WalletCards,
} from "lucide-react";
import { createAiApi } from "./aiClient";
import { RichText } from "./aiRichText";
import { useSpeech } from "./useSpeech";
import "./aiAdmin.css";

const FRAMEWORKS = [
  { id: "naac", label: "NAAC" },
  { id: "nba", label: "NBA" },
  { id: "nirf", label: "NIRF" },
  { id: "aicte", label: "AICTE" },
  { id: "ugc", label: "UGC" },
];

const EXAMPLES = [
  "How many admission applications are pending?",
  "Which students have outstanding fees in Grade 10?",
  "Which students have not submitted the examination form?",
  "Show attendance shortages below 75%.",
  "What is our NAAC readiness and what evidence is missing?",
];

const STATUS_TONE = {
  ready: "ok",
  "data-only": "warn",
  missing: "bad",
  validated: "ok",
  pending: "warn",
  expired: "bad",
  rejected: "bad",
};

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function reportTone(status = "") {
  if (/APPROVED/.test(status)) return "ok";
  if (/changed after approval/.test(status)) return "bad";
  return "warn";
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function Card({ icon: Icon, label, value, detail }) {
  return (
    <div className="ai-admin-card">
      <span className="ai-admin-card-icon"><Icon size={16} /></span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
        {detail && <span className="ai-admin-card-detail">{detail}</span>}
      </div>
    </div>
  );
}

export default function AdminAI({ role, teacher, student, auth, onToast }) {
  const [api] = useState(() => createAiApi({ role, teacher, student, auth }));
  const [tools, setTools] = useState({ allowed: false, tools: [], role: "" });
  const [question, setQuestion] = useState("");
  const [thread, setThread] = useState([]);
  const [busy, setBusy] = useState(false);
  const [overview, setOverview] = useState(null);
  const [framework, setFramework] = useState("naac");
  const [readiness, setReadiness] = useState(null);
  const [evidence, setEvidence] = useState([]);
  const [reports, setReports] = useState([]);
  const [newEvidence, setNewEvidence] = useState({ title: "", criteria: "", academicYear: "" });
  const [audit, setAudit] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [template, setTemplate] = useState("");
  const [canApprove, setCanApprove] = useState(false);
  const [statuses, setStatuses] = useState({});
  const [speakingIndex, setSpeakingIndex] = useState(null);
  const audioRef = useRef(null);

  const speech = useSpeech({
    language: "en-IN",
    onText: (text) => setQuestion((current) => `${current}${current ? " " : ""}${text}`.trim()),
    onError: (message) => onToast?.(message),
  });

  const loadOverview = useCallback(async () => {
    try {
      const payload = await api.erp.overview();
      setOverview(payload.overview || null);
    } catch (error) {
      setOverview({ error: error.message });
    }
  }, [api]);

  const loadReadiness = useCallback(async (id) => {
    try {
      const payload = await api.erp.readiness(id);
      setReadiness(payload.readiness);
    } catch (error) {
      setReadiness({ error: error.message });
    }
  }, [api]);

  const loadEvidence = useCallback(async () => {
    try {
      const payload = await api.erp.evidence();
      setEvidence(payload.evidence || []);
    } catch {
      setEvidence([]);
    }
  }, [api]);

  useEffect(() => {
    let active = true;
    api.adminAssistant.tools().then((payload) => { if (active) setTools(payload); }).catch(() => {});
    api.adminAssistant.reports().then((payload) => { if (active) setReports(payload.reports || []); }).catch(() => {});
    api.erp.audit().then((payload) => { if (active) setAudit((payload.audit || []).slice(0, 8)); }).catch(() => {});
    api.adminAssistant.templates().then((payload) => { if (active) setTemplates(payload.templates || []); }).catch(() => {});
    api.adminAssistant.approvals().then((payload) => { if (active) setCanApprove(Boolean(payload.canApprove)); }).catch(() => {});
    loadOverview();
    loadReadiness("naac");
    loadEvidence();
    return () => { active = false; };
  }, [api, loadOverview, loadReadiness, loadEvidence]);

  const ask = async (text) => {
    const prompt = (text ?? question).trim();
    if (!prompt) return;
    setBusy(true);
    setQuestion("");
    setThread((current) => [...current, { role: "user", content: prompt }]);
    try {
      const payload = await api.adminAssistant.ask({ question: prompt });
      setThread((current) => [...current, {
        role: "assistant",
        content: payload.answer,
        tool: payload.meta?.tool,
        totals: payload.meta?.totals,
      }]);
    } catch (error) {
      setThread((current) => [...current, { role: "assistant", content: error.message, error: true }]);
    } finally {
      setBusy(false);
    }
  };

  const refreshStatus = useCallback(async (reportId, templateId = template) => {
    try {
      const payload = await api.adminAssistant.status(reportId, { template: templateId });
      setStatuses((current) => ({ ...current, [reportId]: payload }));
    } catch {
      setStatuses((current) => ({ ...current, [reportId]: null }));
    }
  }, [api, template]);

  useEffect(() => {
    if (!reports.length) return;
    reports.slice(0, 12).forEach((report) => { refreshStatus(report.id); });
  }, [reports, refreshStatus]);

  const exportReport = async (report, format) => {
    try {
      const { blob, status } = await api.adminAssistant.downloadReport(report.id, format, { template });
      const prefix = template ? `${template}-` : "";
      downloadBlob(blob, `${prefix}${report.id}.${format}`);
      onToast(`${report.label} exported as ${format.toUpperCase()}${status ? ` · ${status}` : ""}.`);
    } catch (error) {
      onToast(error.message);
    }
  };

  const approveReport = async (report) => {
    const typed = window.prompt(`Approving "${report.label}" makes it an official document. Type CONFIRM to approve.`);
    if (typed === null) return;
    try {
      await api.adminAssistant.approve(report.id, { confirm: typed, note: "Approved from the administrator workspace" });
      await refreshStatus(report.id);
      onToast(`${report.label} approved.`);
    } catch (error) {
      onToast(error.message);
    }
  };

  const withdrawApproval = async (report) => {
    const typed = window.prompt(`Type CONFIRM to withdraw the approval of "${report.label}".`);
    if (typed === null) return;
    try {
      await api.adminAssistant.revokeApproval(report.id, { confirm: typed, note: "Withdrawn from the administrator workspace" });
      await refreshStatus(report.id);
      onToast(`${report.label} is a draft again.`);
    } catch (error) {
      onToast(error.message);
    }
  };

  // Server voice first; the browser voice is used only when the server has no neural
  // voice for the language, and the toast says which one was used.
  const speakAnswer = async (text, index) => {
    if (!text) return;
    if (speakingIndex === index) {
      audioRef.current?.pause();
      speech.stopSpeaking();
      setSpeakingIndex(null);
      return;
    }
    setSpeakingIndex(index);
    try {
      const payload = await api.announce({ text: text.replace(/[#*_>`]/g, "").slice(0, 1200), language: "en" });
      if (payload?.audio) {
        const audio = new Audio(`data:${payload.mime || "audio/mpeg"};base64,${payload.audio}`);
        audioRef.current = audio;
        audio.onended = () => setSpeakingIndex(null);
        await audio.play();
        return;
      }
      throw new Error("no audio");
    } catch {
      speech.speak(text);
      setSpeakingIndex(index);
      const timer = setInterval(() => {
        if (!window.speechSynthesis?.speaking) { clearInterval(timer); setSpeakingIndex(null); }
      }, 700);
    }
  };

  const addEvidence = async () => {
    if (!newEvidence.title.trim()) { onToast("Give the evidence a title."); return; }
    try {
      await api.erp.addEvidence({
        title: newEvidence.title,
        framework,
        criteria: newEvidence.criteria.split(",").map((entry) => entry.trim()).filter(Boolean),
        academicYear: newEvidence.academicYear || undefined,
      });
      setNewEvidence({ title: "", criteria: "", academicYear: "" });
      await loadEvidence();
      await loadReadiness(framework);
      onToast("Evidence recorded as pending review.");
    } catch (error) {
      onToast(error.message);
    }
  };

  const validate = async (item) => {
    try {
      await api.erp.validateEvidence(item.id, { status: "validated" });
      await loadEvidence();
      await loadReadiness(framework);
      onToast("Evidence marked as validated.");
    } catch (error) {
      onToast(error.message);
    }
  };

  const metrics = readiness?.metrics || [];
  const score = readiness?.score;

  return (
    <section className="ai-admin-page">
      <header className="ai-admin-header">
        <div>
          <span className="ai-eyebrow">Institution AI</span>
          <h1>Administrator assistant</h1>
          <p className="ai-hint">
            Answers are computed from this college's own records: admissions, fees, examination forms, attendance, faculty and accreditation evidence. Every question is written to the audit trail.
          </p>
        </div>
        <span className="ai-admin-role"><ShieldCheck size={14} /> {tools.role || role}</span>
      </header>

      <div className="ai-admin-cards">
        <Card icon={Users} label="Students on roll" value={overview?.students?.total ?? "—"} detail={overview?.students?.attendanceShortage ? `${overview.students.attendanceShortage} below 75% attendance` : null} />
        <Card icon={WalletCards} label="Fees outstanding" value={overview?.fees ? money(overview.fees.outstanding) : "—"} detail={overview?.fees ? `${money(overview.fees.collected)} collected` : null} />
        <Card icon={ClipboardCheck} label="Pending admissions" value={overview?.admissions?.pending ?? "—"} detail={overview?.admissions?.documentsPending ? `${overview.admissions.documentsPending} documents to verify` : null} />
        <Card icon={BadgeCheck} label={`${framework.toUpperCase()} readiness`} value={score === undefined ? "—" : `${score}%`} detail={readiness?.metrics ? `${metrics.filter((metric) => metric.status === "ready").length} of ${metrics.length} requirements` : null} />
      </div>

      {overview && !overview.error && !overview.students?.total && !overview.admissions?.total && !overview.fees?.students && (
        <div className="ai-admin-notice">
          <BookOpenCheck size={15} /> No institutional records exist for this college yet. Admissions, fees, attendance and examination forms appear here once the college office records them; accreditation checks already run against the register and evidence you add below.
        </div>
      )}

      {!tools.allowed && (
        <div className="ai-admin-notice">
          <ShieldCheck size={15} /> This workspace is limited to administrators, principals, accreditation coordinators and management. Ask your college administrator for access.
        </div>
      )}

      <div className="ai-admin-grid">
        <div className="ai-admin-panel">
          <div className="ai-admin-panel-head">
            <h2><Sparkles size={16} /> Ask the institution</h2>
          </div>
          <div className="ai-admin-thread">
            {thread.length === 0 && (
              <div className="ai-admin-examples">
                {EXAMPLES.map((example) => (
                  <button key={example} className="ai-admin-example" onClick={() => ask(example)} disabled={busy || !tools.allowed}>{example}</button>
                ))}
              </div>
            )}
            {thread.map((message, index) => (
              <article key={index} className={`ai-admin-message ai-admin-message-${message.role}`}>
                <div className="ai-admin-message-head">
                  <strong>{message.role === "user" ? "You" : "Institution assistant"}</strong>
                  {message.tool && <small>report: {message.tool}</small>}
                  {message.role === "assistant" && !message.error && (
                    <button
                      type="button"
                      className="ai-admin-speak"
                      title={speakingIndex === index ? "Stop reading" : "Read this answer aloud"}
                      onClick={() => speakAnswer(message.content, index)}
                    >
                      <Volume2 size={13} /> {speakingIndex === index ? "Stop" : "Listen"}
                    </button>
                  )}
                </div>
                {message.error
                  ? <p className="ai-admin-error">{message.content}</p>
                  : <RichText text={message.content} />}
                {message.totals && (
                  <div className="ai-admin-totals">
                    {Object.entries(message.totals).map(([key, value]) => (
                      <span key={key}><small>{key}</small><strong>{typeof value === "number" ? value.toLocaleString("en-IN") : String(value)}</strong></span>
                    ))}
                  </div>
                )}
              </article>
            ))}
            {busy && <p className="ai-thinking"><Loader2 size={15} className="ai-spin" /> Reading the college records…</p>}
          </div>
          <form
            className="ai-admin-ask"
            onSubmit={(event) => { event.preventDefault(); ask(); }}
          >
            <input
              className="ai-input"
              placeholder="Ask about admissions, fees, exams, attendance or accreditation"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              disabled={!tools.allowed}
            />
            {speech.recognitionSupported && (
              <button
                type="button"
                className={`ai-admin-mic${speech.listening ? " is-listening" : ""}`}
                title={speech.listening ? "Stop dictation" : "Dictate the question"}
                onClick={() => (speech.listening ? speech.stopListening() : speech.startListening())}
                disabled={!tools.allowed}
              >
                {speech.listening ? <MicOff size={15} /> : <Mic size={15} />}
              </button>
            )}
            <button className="ai-button" type="submit" disabled={busy || !question.trim() || !tools.allowed}>
              {busy ? <Loader2 size={15} className="ai-spin" /> : <Send size={15} />} Ask
            </button>
          </form>
          {tools.tools?.length > 0 && (
            <details className="ai-admin-tool-list">
              <summary>{tools.tools.length} reports this role can run</summary>
              <ul>
                {tools.tools.map((tool) => <li key={tool.id}><strong>{tool.label}</strong><small>{tool.description}</small></li>)}
              </ul>
            </details>
          )}
        </div>

        <div className="ai-admin-panel">
          <div className="ai-admin-panel-head">
            <h2><FileSpreadsheet size={16} /> Reports and exports</h2>
            {templates.length > 0 && (
              <select
                className="ai-input ai-admin-framework"
                value={template}
                onChange={(event) => { setTemplate(event.target.value); }}
                title="University or board format applied to the export"
              >
                <option value="">No template</option>
                {templates.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
              </select>
            )}
          </div>
          {template && (
            <p className="ai-hint">
              {templates.find((entry) => entry.id === template)?.subtitle}
              {templates.find((entry) => entry.id === template)?.dataGaps?.length
                ? ` · Missing from this system: ${templates.find((entry) => entry.id === template).dataGaps.join("; ")}`
                : ""}
            </p>
          )}
          {reports.length === 0 && <p className="ai-hint">No reports are available for this role.</p>}
          <ul className="ai-admin-reports">
            {reports.map((report) => (
              <li key={report.id}>
                <div>
                  <strong>{report.label}</strong>
                  <small>{report.description}</small>
                  {statuses[report.id]?.status && (
                    <span className={`ai-admin-chip ai-admin-chip-${reportTone(statuses[report.id].status)}`}>{statuses[report.id].status.replace("STATUS: ", "")}</span>
                  )}
                </div>
                <div className="ai-admin-export">
                  {["csv", "xlsx", "pdf", "docx"].map((format) => (
                    <button key={format} className="ai-admin-export-button" title={`Download ${format.toUpperCase()}`} onClick={() => exportReport(report, format)}>
                      {format === "docx" ? <FileText size={12} /> : <Download size={12} />} {format.toUpperCase()}
                    </button>
                  ))}
                  {canApprove && (
                    /APPROVED/.test(statuses[report.id]?.status || "")
                      ? (
                        <button className="ai-admin-export-button" title="Withdraw approval" onClick={() => withdrawApproval(report)}>
                          <Undo2 size={12} /> Withdraw
                        </button>
                      )
                      : (
                        <button className="ai-admin-export-button" title="Approve this report" onClick={() => approveReport(report)}>
                          <CheckCircle2 size={12} /> Approve
                        </button>
                      )
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="ai-admin-panel ai-admin-panel-wide">
          <div className="ai-admin-panel-head">
            <h2><BookOpenCheck size={16} /> Accreditation readiness</h2>
            <select className="ai-input ai-admin-framework" value={framework} onChange={(event) => { setFramework(event.target.value); loadReadiness(event.target.value); }}>
              {FRAMEWORKS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </select>
          </div>
          {readiness?.error && <p className="ai-admin-error">{readiness.error}</p>}
          {readiness && !readiness.error && (
            <>
              <div className="ai-admin-score">
                <div className="ai-progress-bar"><span style={{ width: `${score}%` }} /></div>
                <small>{score}% of requirements have both data and validated evidence</small>
              </div>
              <div className="ai-table-wrap">
                <table>
                  <thead>
                    <tr><th>Criterion</th><th>Requirement</th><th>Value held</th><th>Status</th><th>Evidence needed</th></tr>
                  </thead>
                  <tbody>
                    {metrics.map((metric) => (
                      <tr key={metric.id}>
                        <td>{metric.criterion}</td>
                        <td>{metric.title}</td>
                        <td>{metric.value === null || metric.value === undefined ? "—" : String(metric.value)}</td>
                        <td><span className={`ai-admin-chip ai-admin-chip-${STATUS_TONE[metric.status] || "warn"}`}>{metric.status}</span></td>
                        <td>{(metric.evidenceRequired || []).join(", ") || (metric.evidence?.length ? `${metric.evidence.length} uploaded` : "—")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="ai-admin-evidence">
            <h3>Evidence register</h3>
            <div className="ai-admin-evidence-form">
              <input className="ai-input" placeholder="Evidence title" value={newEvidence.title} onChange={(event) => setNewEvidence((current) => ({ ...current, title: event.target.value }))} />
              <input className="ai-input" placeholder="Criteria, e.g. 2, 3" value={newEvidence.criteria} onChange={(event) => setNewEvidence((current) => ({ ...current, criteria: event.target.value }))} />
              <input className="ai-input" placeholder="Academic year" value={newEvidence.academicYear} onChange={(event) => setNewEvidence((current) => ({ ...current, academicYear: event.target.value }))} />
              <button className="ai-button" onClick={addEvidence}>Add evidence</button>
            </div>
            <ul className="ai-admin-evidence-list">
              {evidence.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <small>{item.frameworks?.join(", ")} · {item.academicYear || "no year"} · {item.docType}</small>
                  </div>
                  <span className={`ai-admin-chip ai-admin-chip-${STATUS_TONE[item.status] || "warn"}`}>{item.status}</span>
                  {item.status !== "validated" && <button className="ai-button ai-button-ghost" onClick={() => validate(item)}>Validate</button>}
                </li>
              ))}
              {evidence.length === 0 && <li className="ai-empty">No evidence recorded yet.</li>}
            </ul>
          </div>
        </div>

        <div className="ai-admin-panel ai-admin-panel-wide">
          <div className="ai-admin-panel-head">
            <h2><ShieldCheck size={16} /> Recent audit trail</h2>
          </div>
          <ul className="ai-admin-audit">
            {audit.map((entry) => (
              <li key={entry.id}>
                <span>{new Date(entry.at).toLocaleString()}</span>
                <strong>{entry.action}</strong>
                <small>{entry.detail || `${entry.role || "member"} · ${entry.userId || ""}`}</small>
              </li>
            ))}
            {audit.length === 0 && <li className="ai-empty">No institutional actions recorded yet.</li>}
          </ul>
        </div>
      </div>
    </section>
  );
}
