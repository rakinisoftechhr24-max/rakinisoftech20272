import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { buildRegistryPayload, classIdOf, seedSubjectsForClass } from "./resultsClient.js";
import {
  createAnalysisPdf,
  createConsolidatedResultsPdf,
  createLedgerPdf,
  createStudentResultPdf,
  createTemplateResultsPdf,
  downloadBytes,
  formatMark,
  safeFileName,
} from "./resultPdf.js";
import "./results.css";

const ResultTemplateDesigner = lazy(() => import("./ResultTemplateDesigner.jsx"));

const STATUS_LABELS = {
  draft: "Draft",
  marks_entry: "Marks entry",
  verified: "Verified",
  finalized: "Finalized",
  generated: "Generated",
  published: "Published",
};

const TABS = [
  { key: "stages", label: "Stages", icon: ClipboardList },
  { key: "marks", label: "Marks entry", icon: BookOpenCheck },
  { key: "verify", label: "Verify & finalize", icon: ShieldCheck },
  { key: "results", label: "Results", icon: FileText },
  { key: "ledger", label: "Marks ledger", icon: ClipboardList },
  { key: "analysis", label: "Analysis", icon: BarChart3 },
  { key: "corrections", label: "Corrections", icon: History },
];

export default function ResultManagement({ api, teachers, students, classOptions, timetableEntries, courses, onToast }) {
  const [view, setView] = useState("exams");
  const [exams, setExams] = useState([]);
  const [registry, setRegistry] = useState({ classes: [], students: [], teachers: [] });
  const [config, setConfig] = useState(null);
  const [selectedId, setSelectedId] = useState("");
  const [tab, setTab] = useState("stages");
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const loadExams = useCallback(async () => {
    const [examList, registryData, configData] = await Promise.all([api.exams(), api.registry(), api.config()]);
    setExams(examList.exams || []);
    setRegistry(registryData);
    setConfig(configData);
    setSelectedId((current) => current || examList.exams?.[0]?.id || "");
  }, [api]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await loadExams();
      } catch (requestError) {
        if (alive) setError(requestError.message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [loadExams]);

  const loadDetail = useCallback(async (examId) => {
    if (!examId) {
      setDetail(null);
      return;
    }
    try {
      const data = await api.exam(examId);
      setDetail(data);
    } catch (requestError) {
      setDetail(null);
      setError(requestError.message);
    }
  }, [api]);

  useEffect(() => {
    loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const refreshAll = useCallback(async () => {
    await loadExams();
    await loadDetail(selectedId);
  }, [loadExams, loadDetail, selectedId]);

  const run = async (label, action) => {
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (requestError) {
      setError(requestError.message);
      onToast?.(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const syncRegister = () => run("sync", async () => {
    const payload = buildRegistryPayload({
      students,
      teachers,
      classes: [
        ...(registry.classes || []).map((entry) => ({ name: entry.name, academicYear: entry.academicYear, subjects: entry.subjects })),
        ...classOptions.filter((name) => !(registry.classes || []).some((entry) => entry.name === name)).map((name) => ({ name })),
      ],
    });
    const data = await api.syncRegistry(payload);
    setRegistry(data);
    onToast?.(`Register synced: ${data.classes.length} classes, ${data.students.length} students.`);
  });

  // A store that has never been synced holds no students, which leaves the
  // teacher and student apps scoped to nothing, so seed it on the first visit.
  const autoSynced = useRef(false);
  useEffect(() => {
    if (loading || autoSynced.current) return;
    if ((registry.students || []).length || !students.length) return;
    autoSynced.current = true;
    syncRegister();
  });

  const selectedExam = exams.find((exam) => exam.id === selectedId) || null;

  if (loading) {
    return <div className="rm-page"><div className="rm-loading"><Loader2 className="rm-spin" /> Loading result workspace…</div></div>;
  }

  return (
    <div className="rm-page">
      <div className="page-heading rm-heading">
        <div>
          <span className="eyebrow">EXAMINATION OFFICE</span>
          <h1>Results</h1>
          <p>Generate official result statements, class-wise marks ledgers and subject analysis, then publish to students and teachers.</p>
        </div>
        <div className="rm-heading-actions">
          <button type="button" className="rm-btn rm-btn-ghost" onClick={syncRegister} disabled={busy === "sync"}>
            {busy === "sync" ? <Loader2 size={15} className="rm-spin" /> : <RefreshCw size={15} />} Sync register
          </button>
          <button type="button" className="rm-btn rm-btn-primary" onClick={() => setShowCreate(true)}>
            <Plus size={15} /> New examination
          </button>
        </div>
      </div>

      <div className="rm-viewbar">
        {[
          ["exams", "Examinations", FileText],
          ["classes", "Classes & subjects", Settings2],
          ["template", "Result template", FileDown],
          ["audit", "Audit trail", History],
        ].map(([key, label, Icon]) => (
          <button key={key} type="button" className={view === key ? "is-active" : ""} onClick={() => setView(key)}>
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

      {view === "classes" && (
        <ClassesPanel api={api} registry={registry} teachers={teachers} config={config} onReload={refreshAll} onToast={onToast} timetableEntries={timetableEntries} courses={courses} classOptions={classOptions} />
      )}
      {view === "template" && (
        <Suspense fallback={<div className="rm-panel rm-loading"><Loader2 className="rm-spin" /> Loading the template designer…</div>}>
          <ResultTemplateDesigner api={api} config={config} onSaved={loadExams} onToast={onToast} />
        </Suspense>
      )}
      {view === "audit" && <AuditPanel api={api} exams={exams} />}

      {view === "exams" && (
        <div className="rm-layout">
          <aside className="rm-exam-list">
            <div className="rm-exam-list-head">
              <strong>Examinations</strong>
              <span>{exams.length}</span>
            </div>
            {!exams.length && <p className="rm-empty">Create an examination after syncing the register.</p>}
            {exams.map((exam) => (
              <button
                key={exam.id}
                type="button"
                className={`rm-exam-card ${exam.id === selectedId ? "is-active" : ""}`}
                onClick={() => setSelectedId(exam.id)}
              >
                <div className="rm-exam-card-top">
                  <strong>{exam.name}</strong>
                  <span className={`rm-status rm-status-${exam.status}`}>{STATUS_LABELS[exam.status] || exam.status}</span>
                </div>
                <span className="rm-muted">{exam.className} · {exam.academicYear || "—"}</span>
                <div className="rm-progress"><i style={{ width: `${exam.progress}%` }} /></div>
                <span className="rm-exam-card-meta">
                  {exam.stageCount ?? ""}
                  {exam.deadline ? (exam.daysLeft >= 0 ? `${exam.daysLeft} day${exam.daysLeft === 1 ? "" : "s"} left` : `${Math.abs(exam.daysLeft)} day${Math.abs(exam.daysLeft) === 1 ? "" : "s"} overdue`) : "Completion date not set"}
                </span>
              </button>
            ))}
          </aside>

          <main className="rm-workspace">
            {!selectedExam && <div className="rm-empty-panel">Select an examination to begin.</div>}
            {selectedExam && (
              <>
                <header className="rm-exam-head">
                  <div>
                    <span className="rm-eyebrow">{selectedExam.className}</span>
                    <h2>{selectedExam.name}</h2>
                    <p className="rm-muted">
                      {selectedExam.subjects.length} subjects · max {formatMark(selectedExam.maxMarks)} marks · academic year {selectedExam.academicYear || "—"}
                    </p>
                  </div>
                  <span className={`rm-status rm-status-${selectedExam.status}`}>{STATUS_LABELS[selectedExam.status] || selectedExam.status}</span>
                </header>

                <div className="rm-tabs">
                  {TABS.map(({ key, label, icon: Icon }) => (
                    <button key={key} type="button" className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}>
                      <Icon size={14} /> {label}
                    </button>
                  ))}
                </div>

                {tab === "stages" && <StagesPanel exam={selectedExam} detail={detail} />}
                {tab === "marks" && <MarksPanel api={api} examId={selectedExam.id} onSaved={refreshAll} onToast={onToast} />}
                {tab === "verify" && (
                  <VerifyPanel
                    api={api}
                    exam={selectedExam}
                    detail={detail}
                    busy={busy}
                    onRun={run}
                    onDone={refreshAll}
                    onToast={onToast}
                  />
                )}
                {tab === "results" && (
                  <ResultsPanel api={api} exam={selectedExam} config={config} busy={busy} onRun={run} onDone={refreshAll} onToast={onToast} />
                )}
                {tab === "ledger" && <LedgerPanel api={api} exam={selectedExam} onToast={onToast} />}
                {tab === "analysis" && <AnalysisPanel api={api} exam={selectedExam} onToast={onToast} />}
                {tab === "corrections" && (
                  <CorrectionsPanel api={api} exam={selectedExam} busy={busy} onRun={run} onDone={refreshAll} onToast={onToast} />
                )}
              </>
            )}
          </main>
        </div>
      )}

      {showCreate && (
        <CreateExamDialog
          api={api}
          registry={registry}
          classOptions={classOptions}
          onClose={() => setShowCreate(false)}
          onCreated={async (created) => {
            setShowCreate(false);
            setView("exams");
            await loadExams();
            setSelectedId(created[0]?.id || "");
            setTab("stages");
            onToast?.(`${created.length} examination${created.length === 1 ? "" : "s"} created.`);
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function StagesPanel({ exam, detail }) {
  const readiness = detail?.readiness;
  return (
    <div className="rm-panel">
      <div className="rm-panel-head">
        <h3>Result preparation timeline</h3>
        <span className="rm-muted">
          {exam.deadline ? `Target: ${new Date(exam.deadline).toLocaleDateString()} · ${exam.daysLeft >= 0 ? `${exam.daysLeft} day${exam.daysLeft === 1 ? "" : "s"} left` : `${Math.abs(exam.daysLeft)} day${Math.abs(exam.daysLeft) === 1 ? "" : "s"} overdue`}` : "Set the completion date to start the 15-day clock"}
        </span>
      </div>
      <ol className="rm-stages">
        {(detail?.exam?.stages || exam.stages || []).map((stage, index) => (
          <li key={stage.key} className={`rm-stage rm-stage-${stage.status}`}>
            <span className="rm-stage-index">{stage.status === "done" ? <CheckCircle2 size={15} /> : index + 1}</span>
            <div>
              <strong>{stage.label}</strong>
              <small>{stage.at ? new Date(stage.at).toLocaleString() : "Pending"}</small>
            </div>
          </li>
        ))}
      </ol>
      {readiness && (
        <div className="rm-readiness">
          <div>
            <strong>{readiness.filled}</strong>
            <span>marks entered</span>
          </div>
          <div>
            <strong>{readiness.missing.length}</strong>
            <span>still missing</span>
          </div>
          <div>
            <strong>{readiness.percent}%</strong>
            <span>complete</span>
          </div>
        </div>
      )}
    </div>
  );
}

function MarksPanel({ api, examId, onSaved, onToast }) {
  const [data, setData] = useState(null);
  const [subjectId, setSubjectId] = useState("");
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const payload = await api.marks(examId);
      setData(payload);
      setSubjectId((current) => current || payload.exam.subjects[0]?.id || "");
      const next = {};
      for (const mark of payload.marks) {
        next[`${mark.studentId}:${mark.subjectId}`] = {
          internal: mark.internal ?? "",
          external: mark.external ?? "",
          practicalInternal: mark.practicalInternal ?? "",
          practicalExternal: mark.practicalExternal ?? "",
          absent: Boolean(mark.absent),
        };
      }
      setDraft(next);
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [api, examId]);

  useEffect(() => {
    setSubjectId("");
    load();
  }, [load]);

  const subject = data?.exam.subjects.find((entry) => entry.id === subjectId) || null;
  const locked = data && !data.editable;

  const cell = (studentId, key) => draft[`${studentId}:${subjectId}`]?.[key] ?? "";
  const setCell = (studentId, key, value) => setDraft((current) => ({
    ...current,
    [`${studentId}:${subjectId}`]: { ...(current[`${studentId}:${subjectId}`] || {}), [key]: value },
  }));

  const save = async () => {
    if (!subject) return;
    setSaving(true);
    setError("");
    try {
      const marks = (data.students || []).map((student) => {
        const entry = draft[`${student.id}:${subject.id}`] || {};
        return {
          studentId: student.id,
          subjectId: subject.id,
          internal: entry.internal === "" ? null : Number(entry.internal),
          external: entry.external === "" ? null : Number(entry.external),
          practicalInternal: subject.hasPractical && entry.practicalInternal !== "" ? Number(entry.practicalInternal) : null,
          practicalExternal: subject.hasPractical && entry.practicalExternal !== "" ? Number(entry.practicalExternal) : null,
          absent: Boolean(entry.absent),
        };
      });
      const result = await api.saveMarks(examId, marks);
      onToast?.(`${result.saved} ${subject.name} marks saved.`);
      await load();
      await onSaved?.();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (!data) return <div className="rm-panel rm-loading"><Loader2 className="rm-spin" /> Loading marks…</div>;

  return (
    <div className="rm-panel">
      <div className="rm-panel-head">
        <div>
          <h3>Marks entry</h3>
          <span className="rm-muted">
            Internal and external marks are validated against the configured subject structure before saving.
          </span>
        </div>
        <div className="rm-inline">
          <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)} aria-label="Subject">
            {data.exam.subjects.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}{entry.hasPractical ? " · theory + practical" : ""}
              </option>
            ))}
          </select>
          <button type="button" className="rm-btn rm-btn-primary" onClick={save} disabled={saving || locked}>
            {saving ? <Loader2 size={15} className="rm-spin" /> : <BadgeCheck size={15} />} Save marks
          </button>
        </div>
      </div>

      {locked && (
        <div className="rm-note"><Lock size={14} /> Marks are locked for this examination. Ask for an approved correction to reopen them.</div>
      )}
      {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

      {subject && (
        <div className="rm-maxline">
          <span>Internal max <strong>{subject.theoryInternalMax}</strong></span>
          <span>External max <strong>{subject.theoryExternalMax}</strong></span>
          {subject.hasPractical && <span>Practical internal max <strong>{subject.practicalInternalMax}</strong></span>}
          {subject.hasPractical && <span>Practical external max <strong>{subject.practicalExternalMax}</strong></span>}
        </div>
      )}

      <div className="rm-table-wrap">
        <table className="rm-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Student</th>
              <th>Enrollment</th>
              <th>Internal</th>
              <th>External</th>
              {subject?.hasPractical && <th>Practical int.</th>}
              {subject?.hasPractical && <th>Practical ext.</th>}
              <th>Absent</th>
            </tr>
          </thead>
          <tbody>
            {(data.students || []).map((student, index) => (
              <tr key={student.id}>
                <td>{index + 1}</td>
                <td className="rm-strong">{student.name}</td>
                <td className="rm-muted">{student.enrollmentNo}</td>
                <td>
                  <input
                    type="number"
                    min="0"
                    max={subject?.theoryInternalMax}
                    value={cell(student.id, "internal")}
                    disabled={locked || cell(student.id, "absent")}
                    onChange={(event) => setCell(student.id, "internal", event.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    max={subject?.theoryExternalMax}
                    value={cell(student.id, "external")}
                    disabled={locked || cell(student.id, "absent")}
                    onChange={(event) => setCell(student.id, "external", event.target.value)}
                  />
                </td>
                {subject?.hasPractical && (
                  <td>
                    <input
                      type="number"
                      min="0"
                      max={subject?.practicalInternalMax}
                      value={cell(student.id, "practicalInternal")}
                      disabled={locked || cell(student.id, "absent")}
                      onChange={(event) => setCell(student.id, "practicalInternal", event.target.value)}
                    />
                  </td>
                )}
                {subject?.hasPractical && (
                  <td>
                    <input
                      type="number"
                      min="0"
                      max={subject?.practicalExternalMax}
                      value={cell(student.id, "practicalExternal")}
                      disabled={locked || cell(student.id, "absent")}
                      onChange={(event) => setCell(student.id, "practicalExternal", event.target.value)}
                    />
                  </td>
                )}
                <td>
                  <input
                    type="checkbox"
                    checked={Boolean(cell(student.id, "absent"))}
                    disabled={locked}
                    onChange={(event) => setCell(student.id, "absent", event.target.checked)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function VerifyPanel({ api, exam, detail, busy, onRun, onDone, onToast }) {
  const readiness = detail?.readiness;
  const canVerify = readiness?.complete && ["marks_entry", "verified"].includes(exam.status);
  return (
    <div className="rm-panel">
      <div className="rm-panel-head">
        <h3>Verify and finalize marks</h3>
        <span className="rm-muted">Marks become read-only after finalization.</span>
      </div>

      {readiness ? (
        <div className="rm-verify-grid">
          <div className="rm-verify-card">
            <span>Entries</span>
            <strong>{readiness.filled} / {readiness.total}</strong>
          </div>
          <div className="rm-verify-card">
            <span>Students</span>
            <strong>{readiness.students}</strong>
          </div>
          <div className="rm-verify-card">
            <span>Missing</span>
            <strong className={readiness.missing.length ? "rm-bad" : "rm-good"}>{readiness.missing.length}</strong>
          </div>
          <div className="rm-verify-card">
            <span>Status</span>
            <strong>{STATUS_LABELS[exam.status]}</strong>
          </div>
        </div>
      ) : <div className="rm-loading"><Loader2 className="rm-spin" /> Checking readiness…</div>}

      {readiness?.missing?.length > 0 && (
        <div className="rm-missing">
          <strong>Missing entries</strong>
          <ul>
            {readiness.missing.slice(0, 12).map((entry) => (
              <li key={`${entry.studentId}-${entry.subjectId}`}>{entry.studentName} · {entry.subjectName}</li>
            ))}
          </ul>
          {readiness.missing.length > 12 && <span className="rm-muted">…and {readiness.missing.length - 12} more</span>}
        </div>
      )}

      <div className="rm-actions">
        <button
          type="button"
          className="rm-btn"
          disabled={!canVerify || busy === "verify"}
          onClick={() => onRun("verify", async () => {
            await api.verify(exam.id);
            await onDone();
            onToast?.("Marks verified. You can finalize them now.");
          })}
        >
          {busy === "verify" ? <Loader2 size={15} className="rm-spin" /> : <ShieldCheck size={15} />} Verify marks
        </button>
        <button
          type="button"
          className="rm-btn rm-btn-primary"
          disabled={exam.status !== "verified" || busy === "finalize"}
          onClick={() => onRun("finalize", async () => {
            await api.finalize(exam.id);
            await onDone();
            onToast?.("Marks finalized and locked.");
          })}
        >
          {busy === "finalize" ? <Loader2 size={15} className="rm-spin" /> : <Lock size={15} />} Finalize marks
        </button>
      </div>
    </div>
  );
}

function ResultsPanel({ api, exam, config, busy, onRun, onDone, onToast }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    try {
      const payload = await api.results(exam.id);
      setData(payload);
      setError("");
    } catch (requestError) {
      setData(null);
      setError(requestError.message);
    }
  }, [api, exam.id]);

  useEffect(() => { load(); }, [load, exam.status]);

  const template = config?.template || null;
  const results = data?.results || [];

  const downloadStudent = async (result) => {
    try {
      if (template?.dataUrl && template.fields?.length) {
        const bytes = await createTemplateResultsPdf([result], template);
        downloadBytes(bytes, `${safeFileName(result.studentName)}-result.pdf`);
        return;
      }
      const doc = await createStudentResultPdf(result);
      doc.save(`${safeFileName(result.studentName)}-result.pdf`);
    } catch (requestError) {
      onToast?.(requestError.message);
    }
  };

  const downloadAll = async () => {
    try {
      const output = await createConsolidatedResultsPdf(results, { template, title: "Statement of Marks" });
      if (output.kind === "bytes") downloadBytes(output.bytes, `${safeFileName(exam.className)}-results.pdf`);
      else output.doc.save(`${safeFileName(exam.className)}-results.pdf`);
    } catch (requestError) {
      onToast?.(requestError.message);
    }
  };

  return (
    <div className="rm-panel">
      <div className="rm-panel-head">
        <div>
          <h3>Student results</h3>
          <span className="rm-muted">
            {template?.dataUrl ? `Using the official template · ${template.fileName}` : "Default official statement layout"}
          </span>
        </div>
        <div className="rm-inline">
          <button
            type="button"
            className="rm-btn"
            disabled={exam.status !== "finalized" || generating}
            onClick={async () => {
              setGenerating(true);
              try {
                await api.generate(exam.id);
                await onDone();
                await load();
                onToast?.("Results, ledger and analysis generated for this class.");
              } catch (requestError) {
                onToast?.(requestError.message);
              } finally {
                setGenerating(false);
              }
            }}
          >
            {generating ? <Loader2 size={15} className="rm-spin" /> : <BarChart3 size={15} />} Generate results
          </button>
          <button
            type="button"
            className="rm-btn rm-btn-primary"
            disabled={exam.status !== "generated" || busy === "publish"}
            onClick={() => onRun("publish", async () => {
              await api.publish(exam.id);
              await onDone();
              await load();
              onToast?.("Results published. Students can now download their statements.");
            })}
          >
            {busy === "publish" ? <Loader2 size={15} className="rm-spin" /> : <Send size={15} />} Publish results
          </button>
        </div>
      </div>

      {error && <div className="rm-note">{error}</div>}

      {results.length > 0 && (
        <>
          <div className="rm-actions rm-actions-spread">
            <button type="button" className="rm-btn" onClick={downloadAll}><FileDown size={15} /> Download all statements</button>
            <button
              type="button"
              className="rm-btn rm-btn-ghost"
              onClick={() => api.downloadLedgerXlsx(exam.id, `${safeFileName(exam.className)}-ledger.xlsx`).catch((requestError) => onToast?.(requestError.message))}
            >
              <FileSpreadsheet size={15} /> Excel ledger
            </button>
          </div>
          <div className="rm-table-wrap">
            <table className="rm-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Student</th>
                  <th>Enrollment</th>
                  <th>Total</th>
                  <th>Max</th>
                  <th>%</th>
                  <th>Grade</th>
                  <th>Class</th>
                  <th>Result</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {results.map((result, index) => (
                  <tr key={result.studentId}>
                    <td>{index + 1}</td>
                    <td className="rm-strong">{result.studentName}</td>
                    <td className="rm-muted">{result.enrollmentNo}</td>
                    <td>{formatMark(result.total)}</td>
                    <td>{formatMark(result.maxTotal)}</td>
                    <td>{formatMark(result.percentage)}%</td>
                    <td>{result.grade}</td>
                    <td>{result.division}</td>
                    <td className={result.resultStatus === "PASS" ? "rm-good" : "rm-bad"}>{result.resultStatus}</td>
                    <td>
                      <button type="button" className="rm-link" onClick={() => downloadStudent(result)}>
                        <Download size={13} /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function LedgerPanel({ api, exam, onToast }) {
  const [ledger, setLedger] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api.ledger(exam.id)
      .then((payload) => { if (alive) setLedger(payload); })
      .catch((requestError) => { if (alive) setError(requestError.message); });
    return () => { alive = false; };
  }, [api, exam.id, exam.status]);

  if (error) return <div className="rm-panel rm-note">{error}</div>;
  if (!ledger) return <div className="rm-panel rm-loading"><Loader2 className="rm-spin" /> Building ledger…</div>;

  const subjects = ledger.exam.subjects;

  return (
    <div className="rm-panel">
      <div className="rm-panel-head">
        <div>
          <h3>Marks ledger · {ledger.exam.className}</h3>
          <span className="rm-muted">{ledger.rows.length} students · identical marks to the generated result statements</span>
        </div>
        <div className="rm-inline">
          <button type="button" className="rm-btn" onClick={async () => {
            const doc = await createLedgerPdf(ledger);
            doc.save(`${safeFileName(ledger.exam.className)}-ledger.pdf`);
          }}><FileText size={15} /> PDF</button>
          <button type="button" className="rm-btn" onClick={() => api.downloadLedgerXlsx(exam.id, `${safeFileName(ledger.exam.className)}-ledger.xlsx`).catch((requestError) => onToast?.(requestError.message))}>
            <FileSpreadsheet size={15} /> Excel
          </button>
          <button type="button" className="rm-btn rm-btn-ghost" onClick={async () => {
            const doc = await createLedgerPdf(ledger);
            const url = doc.output("bloburl");
            window.open(url, "_blank");
          }}><Printer size={15} /> Print</button>
        </div>
      </div>

      <div className="rm-table-wrap">
        <table className="rm-table rm-ledger">
          <thead>
            <tr>
              <th rowSpan={2}>#</th>
              <th rowSpan={2}>Student</th>
              <th rowSpan={2}>Enrollment</th>
              <th rowSpan={2}>Hall ticket</th>
              {subjects.map((subject) => (
                <th key={subject.id} colSpan={subject.hasPractical ? 5 : 3}>{subject.name}</th>
              ))}
              <th rowSpan={2}>Total</th>
              <th rowSpan={2}>Max</th>
              <th rowSpan={2}>%</th>
              <th rowSpan={2}>Result</th>
              <th rowSpan={2}>Class</th>
            </tr>
            <tr>
              {subjects.flatMap((subject) => [
                <th key={`${subject.id}-i`}>Int</th>,
                <th key={`${subject.id}-e`}>Ext</th>,
                ...(subject.hasPractical
                  ? [<th key={`${subject.id}-pi`}>Pr int</th>, <th key={`${subject.id}-pe`}>Pr ext</th>]
                  : []),
                <th key={`${subject.id}-t`}>Total</th>,
              ])}
            </tr>
          </thead>
          <tbody>
            {ledger.rows.map((row) => (
              <tr key={row.studentId}>
                <td>{row.serial}</td>
                <td className="rm-strong">{row.studentName}</td>
                <td className="rm-muted">{row.enrollmentNo}</td>
                <td className="rm-muted">{row.hallTicket}</td>
                {subjects.flatMap((subject) => {
                  const score = row.subjects.find((entry) => entry.subjectId === subject.id);
                  return [
                    <td key={`${row.studentId}-${subject.id}-i`}>{score ? formatMark(score.internal) : "—"}</td>,
                    <td key={`${row.studentId}-${subject.id}-e`}>{score ? formatMark(score.external) : "—"}</td>,
                    ...(subject.hasPractical
                      ? [
                        <td key={`${row.studentId}-${subject.id}-pi`}>{score ? formatMark(score.practicalInternal) : "—"}</td>,
                        <td key={`${row.studentId}-${subject.id}-pe`}>{score ? formatMark(score.practicalExternal) : "—"}</td>,
                      ]
                      : []),
                    <td key={`${row.studentId}-${subject.id}-t`} className="rm-strong">{score ? formatMark(score.total) : "—"}</td>,
                  ];
                })}
                <td className="rm-strong">{formatMark(row.total)}</td>
                <td>{formatMark(row.max)}</td>
                <td>{formatMark(row.percentage)}%</td>
                <td className={row.resultStatus === "PASS" ? "rm-good" : "rm-bad"}>{row.resultStatus}</td>
                <td>{row.division}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AnalysisPanel({ api, exam, onToast }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api.analysis(exam.id)
      .then((payload) => { if (alive) setData(payload); })
      .catch((requestError) => { if (alive) setError(requestError.message); });
    return () => { alive = false; };
  }, [api, exam.id, exam.status]);

  if (error) return <div className="rm-panel rm-note">{error}</div>;
  if (!data) return <div className="rm-panel rm-loading"><Loader2 className="rm-spin" /> Analysing results…</div>;

  const { overall, subjects } = data.analysis;

  return (
    <div className="rm-panel">
      <div className="rm-panel-head">
        <div>
          <h3>Class result analysis</h3>
          <span className="rm-muted">Calculated with the configured grading rules · pass {data.analysis.overall.passPercentage}%</span>
        </div>
        <button type="button" className="rm-btn" onClick={async () => {
          const doc = await createAnalysisPdf(data.analysis, data.exam);
          doc.save(`${safeFileName(data.exam.className)}-analysis.pdf`);
        }}><FileText size={15} /> Analysis PDF</button>
      </div>

      <div className="rm-stats">
        {[
          ["Total students", overall.totalStudents],
          ["Appeared", overall.appeared],
          ["Passed", overall.passed],
          ["Failed", overall.failed],
          ["Distinction", overall.distinction],
          ["First class", overall.firstClass],
          ["Second class", overall.secondClass],
          ["Third class", overall.thirdClass],
          ["With backlogs", overall.withBacklogs],
          ["Pass %", `${formatMark(overall.passPercentage)}%`],
          ["Result %", `${formatMark(overall.resultPercentage)}%`],
          ["Average %", `${formatMark(overall.averagePercentage)}%`],
        ].map(([label, value]) => (
          <div className="rm-stat" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <h4 className="rm-subhead">Subject-wise performance</h4>
      <div className="rm-table-wrap">
        <table className="rm-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Teacher</th>
              <th>Appeared</th>
              <th>Passed</th>
              <th>Failed</th>
              <th>Highest</th>
              <th>Lowest</th>
              <th>Average</th>
              <th>Pass %</th>
              <th>Distinctions</th>
              <th>Toppers</th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((subject) => (
              <tr key={subject.subjectId}>
                <td className="rm-strong">{subject.name}</td>
                <td>{subject.teacherName}</td>
                <td>{subject.appeared}</td>
                <td className="rm-good">{subject.passed}</td>
                <td className={subject.failed ? "rm-bad" : ""}>{subject.failed}</td>
                <td>{formatMark(subject.highest)}</td>
                <td>{formatMark(subject.lowest)}</td>
                <td>{formatMark(subject.average)}</td>
                <td>{formatMark(subject.passPercentage)}%</td>
                <td>{subject.distinctionCount}</td>
                <td className="rm-muted">{subject.toppers.map((topper) => `${topper.studentName} (${formatMark(topper.total)})`).join(", ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="rm-muted rm-footnote">
        Teacher reports are generated automatically from this analysis and limited to each teacher's own subject.
      </p>
      <button
        type="button"
        className="rm-btn rm-btn-ghost"
        onClick={() => onToast?.(`Subject reports for ${data.exam.className} are available in each teacher's Results page.`)}
      >
        <Users size={15} /> Teacher distribution is automatic
      </button>
    </div>
  );
}

function CorrectionsPanel({ api, exam, busy, onRun, onDone, onToast }) {
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState({ subjectId: "", reason: "" });

  const load = useCallback(async () => {
    const payload = await api.exam(exam.id);
    setDetail(payload);
  }, [api, exam.id]);

  useEffect(() => { load(); }, [load, exam.status]);

  const corrections = detail?.corrections || [];

  return (
    <div className="rm-panel">
      <div className="rm-panel-head">
        <div>
          <h3>Corrections</h3>
          <span className="rm-muted">Finalized marks change only through an approved correction, and every step is audited.</span>
        </div>
      </div>

      <div className="rm-form">
        <label>
          <span>Subject</span>
          <select value={form.subjectId} onChange={(event) => setForm({ ...form, subjectId: event.target.value })}>
            <option value="">Choose a subject…</option>
            {(detail?.exam?.subjects || exam.subjects).map((subject) => (
              <option key={subject.id} value={subject.id}>{subject.name}</option>
            ))}
          </select>
        </label>
        <label className="rm-grow">
          <span>Reason</span>
          <input
            value={form.reason}
            onChange={(event) => setForm({ ...form, reason: event.target.value })}
            placeholder="Why do these marks need to change?"
          />
        </label>
        <button
          type="button"
          className="rm-btn"
          disabled={!form.subjectId || !form.reason.trim()}
          onClick={() => onRun("correction", async () => {
            await api.requestCorrection(exam.id, form);
            setForm({ subjectId: "", reason: "" });
            await load();
            onToast?.("Correction request recorded.");
          })}
        >
          <Plus size={15} /> Request
        </button>
      </div>

      <div className="rm-table-wrap">
        <table className="rm-table">
          <thead>
            <tr>
              <th>Requested</th>
              <th>Subject</th>
              <th>Reason</th>
              <th>By</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {!corrections.length && (
              <tr><td colSpan={6} className="rm-muted">No correction requests yet.</td></tr>
            )}
            {corrections.map((correction) => (
              <tr key={correction.id}>
                <td className="rm-muted">{new Date(correction.createdAt).toLocaleString()}</td>
                <td className="rm-strong">{correction.subjectName}</td>
                <td>{correction.reason}</td>
                <td>{correction.requestedByName}</td>
                <td className={`rm-correction-${correction.status}`}>{correction.status}</td>
                <td>
                  {correction.status === "pending" && (
                    <div className="rm-inline">
                      <button
                        type="button"
                        className="rm-link"
                        disabled={busy === "decide"}
                        onClick={() => onRun("decide", async () => {
                          await api.decideCorrection(exam.id, correction.id, { decision: "approve" });
                          await load();
                          await onDone();
                          onToast?.("Correction approved. The examination is reopened for that subject.");
                        })}
                      >
                        <CheckCircle2 size={13} /> Approve
                      </button>
                      <button
                        type="button"
                        className="rm-link rm-link-danger"
                        onClick={() => onRun("decide", async () => {
                          await api.decideCorrection(exam.id, correction.id, { decision: "reject" });
                          await load();
                          onToast?.("Correction rejected.");
                        })}
                      >
                        <X size={13} /> Reject
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AuditPanel({ api, exams }) {
  const [examId, setExamId] = useState("");
  const [entries, setEntries] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api.audit(examId)
      .then((payload) => { if (alive) { setEntries(payload.audit || []); setError(""); } })
      .catch((requestError) => { if (alive) setError(requestError.message); });
    return () => { alive = false; };
  }, [api, examId]);

  return (
    <div className="rm-panel">
      <div className="rm-panel-head">
        <div>
          <h3>Audit trail</h3>
          <span className="rm-muted">Every marks entry, verification, finalization and publication is recorded.</span>
        </div>
        <select value={examId} onChange={(event) => setExamId(event.target.value)} aria-label="Filter by examination">
          <option value="">All examinations</option>
          {exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.className} · {exam.name}</option>)}
        </select>
      </div>
      {error && <div className="rm-note">{error}</div>}
      <div className="rm-table-wrap">
        <table className="rm-table">
          <thead>
            <tr><th>When</th><th>Action</th><th>Detail</th><th>By</th><th>Role</th></tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td className="rm-muted">{new Date(entry.at).toLocaleString()}</td>
                <td className="rm-strong">{entry.action.replace(/_/g, " ")}</td>
                <td>{entry.detail}</td>
                <td>{entry.actorName}</td>
                <td className="rm-muted">{entry.actorRole}</td>
              </tr>
            ))}
            {!entries.length && <tr><td colSpan={5} className="rm-muted">No audit entries yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ClassesPanel({ api, registry, teachers, config, onReload, onToast, timetableEntries, courses, classOptions }) {
  const [activeClass, setActiveClass] = useState(registry.classes[0]?.id || classIdOf(classOptions[0] || ""));
  const [draft, setDraft] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [grading, setGrading] = useState(config?.grading || null);
  const [institution, setInstitution] = useState(config?.institution || { name: "", address: "", academicYear: "" });

  const current = registry.classes.find((entry) => entry.id === activeClass);

  useEffect(() => {
    setDraft(current ? structuredClone(current.subjects) : []);
  }, [current]);

  useEffect(() => {
    setGrading(config?.grading || null);
    setInstitution(config?.institution || { name: "", address: "", academicYear: "" });
  }, [config]);

  const classStudents = registry.students.filter((student) => student.classId === activeClass);

  const updateSubject = (index, patch) => setDraft((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));

  return (
    <div className="rm-grid-two">
      <div className="rm-panel">
        <div className="rm-panel-head">
          <div>
            <h3>Classes & subjects</h3>
            <span className="rm-muted">Each class keeps its own subject list, teacher mapping and marks structure.</span>
          </div>
          <select value={activeClass} onChange={(event) => setActiveClass(event.target.value)} aria-label="Class">
            {registry.classes.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            {!registry.classes.length && <option value="">No classes synced</option>}
          </select>
        </div>

        {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

        {current && (
          <>
            <div className="rm-inline rm-inline-end">
              <button
                type="button"
                className="rm-btn rm-btn-ghost"
                onClick={() => setDraft(seedSubjectsForClass({
                  className: current.name,
                  teachers,
                  timetableEntries,
                  courses,
                }))}
              >
                <RefreshCw size={14} /> Seed from timetable
              </button>
              <button
                type="button"
                className="rm-btn rm-btn-ghost"
                onClick={() => setDraft((rows) => [...rows, {
                  id: `subject-${rows.length + 1}`,
                  name: "",
                  code: "",
                  teacherId: teachers[0]?.id || "",
                  theoryInternalMax: 25,
                  theoryExternalMax: 75,
                  hasPractical: false,
                  practicalInternalMax: 0,
                  practicalExternalMax: 0,
                }])}
              >
                <Plus size={14} /> Add subject
              </button>
            </div>

            <div className="rm-table-wrap">
              <table className="rm-table rm-subject-table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Code</th>
                    <th>Teacher</th>
                    <th>Int. max</th>
                    <th>Ext. max</th>
                    <th>Practical</th>
                    <th>Pr. int.</th>
                    <th>Pr. ext.</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {draft.map((subject, index) => (
                    <tr key={`${subject.id}-${index}`}>
                      <td><input value={subject.name} onChange={(event) => updateSubject(index, { name: event.target.value, id: classIdOf(event.target.value) })} placeholder="Mathematics" /></td>
                      <td><input value={subject.code} onChange={(event) => updateSubject(index, { code: event.target.value.toUpperCase() })} placeholder="MTH" /></td>
                      <td>
                        <select value={subject.teacherId} onChange={(event) => updateSubject(index, { teacherId: event.target.value })}>
                          <option value="">Unassigned</option>
                          {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
                        </select>
                      </td>
                      <td><input type="number" min="0" value={subject.theoryInternalMax} onChange={(event) => updateSubject(index, { theoryInternalMax: Number(event.target.value) })} /></td>
                      <td><input type="number" min="0" value={subject.theoryExternalMax} onChange={(event) => updateSubject(index, { theoryExternalMax: Number(event.target.value) })} /></td>
                      <td><input type="checkbox" checked={subject.hasPractical} onChange={(event) => updateSubject(index, event.target.checked
                        ? { hasPractical: true, practicalInternalMax: subject.practicalInternalMax || 15, practicalExternalMax: subject.practicalExternalMax || 35 }
                        : { hasPractical: false })} /></td>
                      <td><input type="number" min="0" disabled={!subject.hasPractical} value={subject.practicalInternalMax} onChange={(event) => updateSubject(index, { practicalInternalMax: Number(event.target.value) })} /></td>
                      <td><input type="number" min="0" disabled={!subject.hasPractical} value={subject.practicalExternalMax} onChange={(event) => updateSubject(index, { practicalExternalMax: Number(event.target.value) })} /></td>
                      <td>
                        <button type="button" className="rm-icon-btn" onClick={() => setDraft((rows) => rows.filter((_, rowIndex) => rowIndex !== index))} aria-label="Remove subject">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rm-actions">
              <button
                type="button"
                className="rm-btn rm-btn-primary"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  setError("");
                  try {
                    await api.saveClassSubjects(activeClass, {
                      academicYear: current.academicYear || institution.academicYear,
                      subjects: draft,
                    });
                    await onReload();
                    onToast?.(`${current.name} subjects saved.`);
                  } catch (requestError) {
                    setError(requestError.message);
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                {saving ? <Loader2 size={15} className="rm-spin" /> : <BadgeCheck size={15} />} Save subjects
              </button>
            </div>

            <h4 className="rm-subhead">Students in {current.name}</h4>
            <div className="rm-table-wrap">
              <table className="rm-table">
                <thead>
                  <tr><th>Name</th><th>Enrollment no.</th><th>Hall ticket</th></tr>
                </thead>
                <tbody>
                  {classStudents.map((student) => (
                    <tr key={student.id}>
                      <td className="rm-strong">{student.name}</td>
                      <td>{student.enrollmentNo}</td>
                      <td>{student.hallTicket}</td>
                    </tr>
                  ))}
                  {!classStudents.length && <tr><td colSpan={3} className="rm-muted">No students in the register for this class.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="rm-panel">
        <div className="rm-panel-head">
          <div>
            <h3>Grading rules</h3>
            <span className="rm-muted">Applied to every class, result statement and analysis.</span>
          </div>
        </div>

        {grading && (
          <div className="rm-form-grid">
            <label><span>Institution name</span><input value={institution.name} onChange={(event) => setInstitution({ ...institution, name: event.target.value })} /></label>
            <label><span>Address</span><input value={institution.address} onChange={(event) => setInstitution({ ...institution, address: event.target.value })} /></label>
            <label><span>Academic year</span><input value={institution.academicYear} onChange={(event) => setInstitution({ ...institution, academicYear: event.target.value })} placeholder="2026-27" /></label>
            <label><span>Pass mark %</span><input type="number" min="0" max="100" value={grading.passPercent} onChange={(event) => setGrading({ ...grading, passPercent: Number(event.target.value) })} /></label>
            <label><span>Distinction %</span><input type="number" min="0" max="100" value={grading.distinctionPercent} onChange={(event) => setGrading({ ...grading, distinctionPercent: Number(event.target.value) })} /></label>
            <label><span>First class %</span><input type="number" min="0" max="100" value={grading.firstClassPercent} onChange={(event) => setGrading({ ...grading, firstClassPercent: Number(event.target.value) })} /></label>
            <label><span>Second class %</span><input type="number" min="0" max="100" value={grading.secondClassPercent} onChange={(event) => setGrading({ ...grading, secondClassPercent: Number(event.target.value) })} /></label>
            <label><span>Third class %</span><input type="number" min="0" max="100" value={grading.thirdClassPercent} onChange={(event) => setGrading({ ...grading, thirdClassPercent: Number(event.target.value) })} /></label>
            <label><span>Allowed backlogs</span><input type="number" min="0" max="10" value={grading.maxBacklogsForPass} onChange={(event) => setGrading({ ...grading, maxBacklogsForPass: Number(event.target.value) })} /></label>
            <label className="rm-check">
              <input type="checkbox" checked={grading.requireTheoryPass} onChange={(event) => setGrading({ ...grading, requireTheoryPass: event.target.checked })} />
              <span>Require theory pass in each subject</span>
            </label>
          </div>
        )}

        <div className="rm-actions">
          <button
            type="button"
            className="rm-btn rm-btn-primary"
            onClick={async () => {
              try {
                await api.saveConfig({ institution, grading });
                await onReload();
                onToast?.("Grading rules saved.");
              } catch (requestError) {
                setError(requestError.message);
              }
            }}
          >
            <BadgeCheck size={15} /> Save rules
          </button>
        </div>
      </div>
    </div>
  );
}

function CreateExamDialog({ api, registry, classOptions, onClose, onCreated, onToast }) {
  const available = registry.classes.length
    ? registry.classes
    : classOptions.map((name) => ({ id: classIdOf(name), name, subjects: [] }));
  const readyIds = new Set(available.filter((entry) => entry.subjects?.length).map((entry) => entry.id));
  const firstReady = available.find((entry) => readyIds.has(entry.id));
  const [form, setForm] = useState({
    name: "Mid-Term Examination",
    academicYear: "",
    examDate: new Date().toISOString().slice(0, 10),
    completedAt: "",
    classIds: firstReady ? [firstReady.id] : [],
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const toggleClass = (classId) => setForm((current) => ({
    ...current,
    classIds: current.classIds.includes(classId)
      ? current.classIds.filter((id) => id !== classId)
      : [...current.classIds, classId],
  }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const classIds = form.classIds.filter((classId) => !registry.classes.length || readyIds.has(classId));
      const payload = await api.createExam({
        name: form.name,
        academicYear: form.academicYear,
        examDate: form.examDate,
        completedAt: form.completedAt ? `${form.completedAt}T10:00:00.000Z` : null,
        classIds,
      });
      await onCreated(payload.exams || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rm-modal-backdrop" role="dialog" aria-modal="true">
      <form className="rm-modal" onSubmit={submit}>
        <header>
          <h3>New examination</h3>
          <button type="button" className="rm-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </header>
        {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}
        <label><span>Examination name</span><input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
        <label><span>Academic year</span><input value={form.academicYear} onChange={(event) => setForm({ ...form, academicYear: event.target.value })} placeholder="2026-27" /></label>
        <label><span>Exam date</span><input type="date" value={form.examDate} onChange={(event) => setForm({ ...form, examDate: event.target.value })} /></label>
        <label><span>Examination completed on</span><input type="date" value={form.completedAt} onChange={(event) => setForm({ ...form, completedAt: event.target.value })} /></label>
        <fieldset>
          <legend>Classes</legend>
          <div className="rm-class-picks">
            {available.map((entry) => (
              <label key={entry.id} className="rm-check">
                <input
                  type="checkbox"
                  checked={form.classIds.includes(entry.id)}
                  onChange={() => toggleClass(entry.id)}
                  disabled={!entry.subjects?.length && registry.classes.length > 0}
                />
                <span>{entry.name}{!entry.subjects?.length && registry.classes.length > 0 ? " · configure subjects first" : ""}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <footer>
          <button type="button" className="rm-btn rm-btn-ghost" onClick={onClose}>Cancel</button>
          <button
            type="submit"
            className="rm-btn rm-btn-primary"
            disabled={saving || !form.classIds.filter((classId) => !registry.classes.length || readyIds.has(classId)).length}
          >
            {saving ? <Loader2 size={15} className="rm-spin" /> : <Plus size={15} />} Create examination
          </button>
        </footer>
        <p className="rm-muted rm-footnote">
          One examination is created per class so results, ledgers and analysis stay class-specific.
          {registry.classes.some((entry) => !entry.subjects?.length) ? " Classes without subjects are disabled until you add them." : ""}
        </p>
      </form>
    </div>
  );
}
