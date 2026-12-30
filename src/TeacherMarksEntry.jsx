import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Loader2, Lock, PencilLine, Save } from "lucide-react";
import { formatMark } from "./resultPdf.js";
import "./results.css";

const OPEN_STATUSES = ["draft", "marks_entry", "verified"];

function emptyRow() {
  return { internal: "", external: "", practicalInternal: "", practicalExternal: "", absent: false };
}

export default function TeacherMarksEntry({ api, onSaved }) {
  const [exams, setExams] = useState([]);
  const [openExamId, setOpenExamId] = useState("");
  const [detail, setDetail] = useState(null);
  const [subjectId, setSubjectId] = useState("");
  const [rows, setRows] = useState({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const loadExams = useCallback(async () => {
    const payload = await api.exams();
    setExams((payload.exams || []).filter((exam) => OPEN_STATUSES.includes(exam.status) && exam.subjects.length));
  }, [api]);

  useEffect(() => { loadExams().catch((requestError) => setError(requestError.message)); }, [loadExams]);

  const loadMarks = useCallback(async (examId, preferSubjectId) => {
    const payload = await api.marks(examId);
    setDetail(payload);
    const nextSubject = payload.exam.subjects.find((subject) => subject.id === preferSubjectId) || payload.exam.subjects[0];
    setSubjectId(nextSubject ? nextSubject.id : "");
    return { payload, nextSubject };
  }, [api]);

  useEffect(() => {
    if (!detail || !subjectId) return;
    const next = {};
    detail.students.forEach((student) => {
      const existing = detail.marks.find((record) => record.studentId === student.id && record.subjectId === subjectId);
      next[student.id] = existing
        ? {
          internal: existing.absent ? "" : String(existing.internal ?? ""),
          external: existing.absent ? "" : String(existing.external ?? ""),
          practicalInternal: existing.absent ? "" : String(existing.practicalInternal ?? ""),
          practicalExternal: existing.absent ? "" : String(existing.practicalExternal ?? ""),
          absent: Boolean(existing.absent),
        }
        : emptyRow();
    });
    setRows(next);
  }, [detail, subjectId]);

  const subject = useMemo(
    () => detail?.exam?.subjects.find((entry) => entry.id === subjectId) || null,
    [detail, subjectId],
  );

  const toggle = async (examId) => {
    if (openExamId === examId) {
      setOpenExamId("");
      setDetail(null);
      return;
    }
    setBusy(examId);
    setError("");
    try {
      setOpenExamId(examId);
      await loadMarks(examId);
    } catch (requestError) {
      setError(requestError.message);
      setOpenExamId("");
    } finally {
      setBusy("");
    }
  };

  const update = (studentId, key, value) => {
    setRows((current) => ({ ...current, [studentId]: { ...current[studentId], [key]: value } }));
  };

  const save = async () => {
    if (!subject) return;
    const marks = detail.students
      .map((student) => {
        const row = rows[student.id] || emptyRow();
        const filled = row.absent || ["internal", "external", "practicalInternal", "practicalExternal"].some((key) => String(row[key]).trim() !== "");
        if (!filled) return null;
        return {
          subjectId: subject.id,
          studentId: student.id,
          absent: row.absent,
          internal: Number(row.internal || 0),
          external: Number(row.external || 0),
          practicalInternal: Number(row.practicalInternal || 0),
          practicalExternal: Number(row.practicalExternal || 0),
        };
      })
      .filter(Boolean);
    if (!marks.length) {
      setError("Enter at least one student's marks before saving.");
      return;
    }
    setBusy(subject.id);
    setError("");
    try {
      await api.saveMarks(openExamId, marks);
      await loadMarks(openExamId, subject.id);
      setSaved(`${subject.name} marks saved.`);
      onSaved?.();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const practical = Boolean(subject?.hasPractical);

  return (
    <div className="rm-panel">
      <div className="rm-panel-head">
        <div>
          <h3>Marks entry</h3>
          <span className="rm-muted">Your subjects only. Marks lock as soon as the examination office finalizes them.</span>
        </div>
      </div>

      {error && <div className="rm-alert">{error}</div>}
      {saved && <div className="rm-note rm-note-good"><Check size={13} /> {saved}</div>}

      {!exams.length && !error && (
        <p className="rm-muted">No examination is waiting for your marks right now.</p>
      )}

      <div className="rm-open-exams">
        {exams.map((exam) => (
          <div className="rm-open-exam" key={exam.id}>
            <button type="button" className="rm-open-exam-head" onClick={() => toggle(exam.id)}>
              <span>
                <strong>{exam.className} · {exam.name}</strong>
                <em>{exam.subjects.map((entry) => entry.name).join(", ")} · {exam.status === "marks_entry" ? "marks entry open" : exam.status === "verified" ? "verified, awaiting finalization" : "not started"}</em>
              </span>
              {busy === exam.id ? <Loader2 size={15} className="rm-spin" /> : <PencilLine size={15} />}
            </button>

            {openExamId === exam.id && detail && (
              <div className="rm-open-exam-body">
                <div className="rm-inline rm-inline-wrap">
                  <label className="rm-inline-label">
                    <span>Subject</span>
                    <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)} aria-label="Marks subject">
                      {detail.exam.subjects.map((entry) => (
                        <option key={entry.id} value={entry.id}>{entry.name}</option>
                      ))}
                    </select>
                  </label>
                  <span className="rm-muted">
                    Internal {formatMark(subject?.theoryInternalMax ?? 0)} · External {formatMark(subject?.theoryExternalMax ?? 0)}
                    {practical ? ` · Practical ${formatMark(subject?.practicalInternalMax ?? 0)} + ${formatMark(subject?.practicalExternalMax ?? 0)}` : ""}
                  </span>
                </div>

                <div className="rm-table-wrap">
                  <table className="rm-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Internal</th>
                        <th>External</th>
                        {practical && <th>Practical int</th>}
                        {practical && <th>Practical ext</th>}
                        <th>Absent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.students.map((student) => {
                        const row = rows[student.id] || emptyRow();
                        const locked = !detail.editable;
                        return (
                          <tr key={student.id}>
                            <td className="rm-strong">{student.name}</td>
                            {[
                              { key: "internal", max: subject?.theoryInternalMax },
                              { key: "external", max: subject?.theoryExternalMax },
                              ...(practical ? [
                                { key: "practicalInternal", max: subject?.practicalInternalMax },
                                { key: "practicalExternal", max: subject?.practicalExternalMax },
                              ] : []),
                            ].map((field) => (
                              <td key={field.key}>
                                <input
                                  type="number"
                                  min="0"
                                  max={field.max}
                                  placeholder={`/ ${formatMark(field.max ?? 0)}`}
                                  value={row[field.key]}
                                  disabled={row.absent || locked}
                                  onChange={(event) => update(student.id, field.key, event.target.value)}
                                />
                              </td>
                            ))}
                            <td>
                              <input
                                type="checkbox"
                                checked={row.absent}
                                disabled={locked}
                                onChange={(event) => update(student.id, "absent", event.target.checked)}
                                aria-label={`${student.name} absent`}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="rm-actions">
                  <button type="button" className="rm-btn rm-btn-primary" onClick={save} disabled={busy === subjectId || !detail.editable}>
                    {busy === subjectId ? <Loader2 size={14} className="rm-spin" /> : <Save size={14} />} Save marks
                  </button>
                  {!detail.editable && <span className="rm-muted"><Lock size={12} /> Marks are locked for this examination.</span>}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
