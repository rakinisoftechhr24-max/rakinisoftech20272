import { useEffect, useState } from "react";
import { FileText, Loader2, Printer, ShieldCheck } from "lucide-react";
import { createStudentResultPdf, createTemplateResultsPdf, downloadBytes, formatMark, safeFileName } from "./resultPdf.js";
import "./results.css";

export default function StudentResults({ api }) {
  const [results, setResults] = useState([]);
  const [template, setTemplate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [studentData, configData] = await Promise.all([api.studentResults(), api.config().catch(() => null)]);
        if (!alive) return;
        setResults(studentData.results || []);
        setTemplate(configData?.template || null);
      } catch (requestError) {
        if (alive) setError(requestError.message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [api]);

  const buildDoc = async (result) => {
    if (template?.dataUrl && template.fields?.length) {
      const bytes = await createTemplateResultsPdf([result], template);
      return { kind: "bytes", bytes, name: `${safeFileName(result.examName)}-result.pdf`, downloadBytes };
    }
    const doc = await createStudentResultPdf(result);
    return { kind: "doc", doc, name: `${safeFileName(result.examName)}-result.pdf` };
  };

  const download = async (result) => {
    setBusy(result.examId);
    try {
      const output = await buildDoc(result);
      if (output.kind === "bytes") output.downloadBytes(output.bytes, output.name);
      else output.doc.save(output.name);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const print = async (result) => {
    setBusy(result.examId);
    try {
      const output = await buildDoc(result);
      const url = output.kind === "bytes"
        ? URL.createObjectURL(new Blob([output.bytes], { type: "application/pdf" }))
        : output.doc.output("bloburl");
      window.open(url, "_blank");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  if (loading) {
    return <div className="rm-page"><div className="rm-panel rm-loading"><Loader2 className="rm-spin" /> Loading your results…</div></div>;
  }

  return (
    <div className="rm-page">
      <div className="page-heading rm-heading">
        <div>
          <span className="eyebrow">STUDENT WORKSPACE</span>
          <h1>Results</h1>
          <p>Published examination results. You only see your own statements.</p>
        </div>
      </div>

      {error && <div className="rm-alert">{error}</div>}

      {!results.length && !error && (
        <div className="rm-panel rm-empty-panel">
          <ShieldCheck size={20} />
          <p>No published results yet. Your result statement appears here once the examination office publishes it.</p>
        </div>
      )}

      {results.map((result) => (
        <div className="rm-panel" key={result.examId}>
          <div className="rm-panel-head">
            <div>
              <span className="rm-eyebrow">{result.className} · {result.academicYear}</span>
              <h3>{result.examName}</h3>
              <span className="rm-muted">
                {result.studentName} · {result.enrollmentNo} · Hall ticket {result.hallTicket}
              </span>
            </div>
            <div className="rm-inline">
              <span className={`rm-status ${result.resultStatus === "PASS" ? "rm-status-published" : "rm-status-finalized"}`}>
                {result.resultStatus}
              </span>
              <button type="button" className="rm-btn rm-btn-primary" onClick={() => download(result)} disabled={busy === result.examId}>
                {busy === result.examId ? <Loader2 size={14} className="rm-spin" /> : <FileText size={14} />} Result PDF
              </button>
              <button type="button" className="rm-btn" onClick={() => print(result)}>
                <Printer size={14} /> Print
              </button>
            </div>
          </div>

          <div className="rm-table-wrap">
            <table className="rm-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Internal</th>
                  <th>External</th>
                  {result.subjects.some((subject) => subject.hasPractical) && <th>Practical</th>}
                  <th>Total</th>
                  <th>Max</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {result.subjects.map((subject) => (
                  <tr key={subject.subjectId}>
                    <td className="rm-strong">{subject.name}</td>
                    <td>{formatMark(subject.internal)}</td>
                    <td>{formatMark(subject.external)}</td>
                    {result.subjects.some((entry) => entry.hasPractical) && (
                      <td>{subject.hasPractical ? `${formatMark(subject.practicalInternal)} + ${formatMark(subject.practicalExternal)}` : "—"}</td>
                    )}
                    <td className="rm-strong">{formatMark(subject.total)}</td>
                    <td>{formatMark(subject.max)}</td>
                    <td className={subject.passed ? "rm-good" : "rm-bad"}>{subject.absent ? "Absent" : subject.passed ? "Pass" : "Fail"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rm-stats">
            <div className="rm-stat"><span>Total</span><strong>{formatMark(result.total)}</strong></div>
            <div className="rm-stat"><span>Maximum</span><strong>{formatMark(result.maxTotal)}</strong></div>
            <div className="rm-stat"><span>Percentage</span><strong>{formatMark(result.percentage)}%</strong></div>
            <div className="rm-stat"><span>Grade</span><strong>{result.grade}</strong></div>
            <div className="rm-stat"><span>Class</span><strong>{result.division}</strong></div>
            <div className="rm-stat"><span>Backlogs</span><strong>{result.backlogSubjects.length}</strong></div>
          </div>
        </div>
      ))}
    </div>
  );
}
