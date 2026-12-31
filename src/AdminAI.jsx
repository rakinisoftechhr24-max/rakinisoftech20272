import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck, BookOpenCheck, ClipboardCheck, Download, FileSpreadsheet, Loader2, Send, ShieldCheck, Sparkles, Users,
  WalletCards,
} from "lucide-react";
import { createAiApi } from "./aiClient";
import { RichText } from "./aiRichText";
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

  const exportReport = async (report, format) => {
    try {
      const blob = await api.adminAssistant.downloadReport(report.id, format);
      downloadBlob(blob, `${report.id}.${format}`);
      onToast(`${report.label} exported as ${format.toUpperCase()}.`);
    } catch (error) {
      onToast(error.message);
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
          </div>
          {reports.length === 0 && <p className="ai-hint">No reports are available for this role.</p>}
          <ul className="ai-admin-reports">
            {reports.map((report) => (
              <li key={report.id}>
                <div>
                  <strong>{report.label}</strong>
                  <small>{report.description}</small>
                </div>
                <div className="ai-admin-export">
                  {["csv", "xlsx", "pdf"].map((format) => (
                    <button key={format} className="ai-admin-export-button" title={`Download ${format.toUpperCase()}`} onClick={() => exportReport(report, format)}>
                      <Download size={12} /> {format.toUpperCase()}
                    </button>
                  ))}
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
                        <td>{metric.evidenceNeeded || "—"}</td>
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
