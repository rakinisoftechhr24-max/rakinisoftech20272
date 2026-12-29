import { useCallback, useEffect, useState } from "react";
import { BarChart3, ChevronDown, FileText, Loader2, Lock } from "lucide-react";
import TeacherMarksEntry from "./TeacherMarksEntry.jsx";
import { createLedgerPdf, formatMark, safeFileName } from "./resultPdf.js";
import "./results.css";

export default function TeacherResults({ api, teacher }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openKey, setOpenKey] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await api.teacherReports();
      setReports(data.reports || []);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { load(); }, [load]);

  const downloadLedger = async (report) => {
    const ledger = {
      exam: {
        className: report.className,
        name: report.examName,
        academicYear: report.academicYear,
        subjects: [{
          id: report.subject.id,
          name: report.subject.name,
          code: report.subject.code,
          hasPractical: report.students.some((student) => student.hasPractical),
        }],
      },
      rows: report.students.map((student, index) => ({
        serial: index + 1,
        studentName: student.studentName,
        enrollmentNo: student.enrollmentNo,
        hallTicket: student.hallTicket,
        subjects: [{
          subjectId: report.subject.id,
          internal: student.internal,
          external: student.external,
          practicalInternal: student.practicalInternal,
          practicalExternal: student.practicalExternal,
          total: student.total,
          max: student.max,
          passed: student.passed,
        }],
        total: student.total,
        max: student.max,
        percentage: student.percent,
        resultStatus: student.passed ? "PASS" : "FAIL",
        division: student.passed ? "Pass" : "Fail",
      })),
      scopedToSubject: true,
    };
    const doc = await createLedgerPdf(ledger);
    doc.save(`${safeFileName(report.className)}-${safeFileName(report.subject.name)}-ledger.pdf`);
  };

  if (loading) {
    return <div className="rm-page"><div className="rm-panel rm-loading"><Loader2 className="rm-spin" /> Loading your subject reports…</div></div>;
  }

  return (
    <div className="rm-page">
      <div className="page-heading rm-heading">
        <div>
          <span className="eyebrow">TEACHER WORKSPACE</span>
          <h1>Results</h1>
          <p>Subject-wise marks, pass statistics and downloadable ledgers for the classes you teach.</p>
        </div>
      </div>

      <div className="rm-scope-note">
        <Lock size={14} />
        You only see the subjects assigned to you. {teacher?.name ? `${teacher.name} · ` : ""}{reports.length} subject report{reports.length === 1 ? "" : "s"} available.
      </div>

      <TeacherMarksEntry api={api} onSaved={load} />

      {error && <div className="rm-alert">{error}</div>}

      {!reports.length && !error && (
        <div className="rm-panel rm-empty-panel">
          No subject results yet. Reports appear here as soon as the administrator generates results for your classes.
        </div>
      )}

      <div className="rm-teacher-grid">
        {reports.map((report) => {
          const key = `${report.examId}:${report.subject.id}`;
          const open = openKey === key;
          const analysis = report.analysis;
          return (
            <article className="rm-report-card" key={key}>
              <header>
                <div>
                  <h3>{report.subject.name}</h3>
                  <span className="rm-muted">{report.className} · {report.examName}</span>
                </div>
                <span className={`rm-status ${report.published ? "rm-status-published" : "rm-status-generated"}`}>
                  {report.published ? "Published" : "Generated"}
                </span>
              </header>

              <div className="rm-report-stats">
                <div><span>Appeared</span><strong>{analysis.appeared}</strong></div>
                <div><span>Passed</span><strong>{analysis.passed}</strong></div>
                <div><span>Failed</span><strong>{analysis.failed}</strong></div>
                <div><span>Pass %</span><strong>{formatMark(analysis.passPercentage)}%</strong></div>
                <div><span>Highest</span><strong>{formatMark(analysis.highest)}</strong></div>
                <div><span>Lowest</span><strong>{formatMark(analysis.lowest)}</strong></div>
                <div><span>Average</span><strong>{formatMark(analysis.average)}</strong></div>
                <div><span>Distinctions</span><strong>{analysis.distinctionCount}</strong></div>
              </div>

              <div className="rm-actions">
                <button type="button" className="rm-btn rm-btn-primary" onClick={() => downloadLedger(report)}>
                  <FileText size={14} /> Subject ledger
                </button>
                <button type="button" className="rm-btn" onClick={() => setOpenKey(open ? "" : key)}>
                  <ChevronDown size={14} style={{ transform: open ? "rotate(180deg)" : "none" }} /> {open ? "Hide marks" : "Student marks"}
                </button>
              </div>

              {open && (
                <div className="rm-table-wrap">
                  <table className="rm-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Student</th>
                        <th>Internal</th>
                        <th>External</th>
                        <th>Total</th>
                        <th>Max</th>
                        <th>%</th>
                        <th>Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.students.map((student, index) => (
                        <tr key={student.studentId}>
                          <td>{index + 1}</td>
                          <td className="rm-strong">{student.studentName}</td>
                          <td>{formatMark(student.internal)}</td>
                          <td>{formatMark(student.external)}</td>
                          <td className="rm-strong">{formatMark(student.total)}</td>
                          <td>{formatMark(student.max)}</td>
                          <td>{formatMark(student.percent)}%</td>
                          <td className={student.passed ? "rm-good" : "rm-bad"}>{student.absent ? "Absent" : student.passed ? "Pass" : "Fail"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <span className="rm-muted rm-footnote">
                <BarChart3 size={12} /> Toppers: {analysis.toppers.map((topper) => `${topper.studentName} (${formatMark(topper.total)})`).join(", ") || "—"}
              </span>
            </article>
          );
        })}
      </div>
    </div>
  );
}
