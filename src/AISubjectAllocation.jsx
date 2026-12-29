import { useCallback, useEffect, useState } from "react";
import { Loader2, Lock, Save, Trash2, UserRound } from "lucide-react";

// Administrator view of who studies what. A college-managed student may only reach
// the subjects ticked here; a student with no allocation is independent and chooses
// their own subjects in the tutor.
export default function AISubjectAllocation({ api, students = [], onToast }) {
  const [payload, setPayload] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState("");
  const [studentId, setStudentId] = useState(students[0]?.id || "");

  const load = useCallback(async () => {
    try {
      const next = await api.admin.allocations();
      setPayload(next);
      setDrafts(Object.fromEntries(next.allocations.map((entry) => [entry.userId, {
        subjects: entry.subjects,
        teachers: entry.teachers || [],
        note: entry.note || "",
      }])));
    } catch (error) {
      onToast?.(error.message);
    }
  }, [api, onToast]);

  useEffect(() => { load(); }, [load]);

  const draftFor = (id) => drafts[id] || { subjects: [], teachers: [], note: "" };

  const toggle = (id, subjectId) => {
    const draft = draftFor(id);
    const subjects = draft.subjects.includes(subjectId)
      ? draft.subjects.filter((entry) => entry !== subjectId)
      : [...draft.subjects, subjectId];
    const allowedTeachers = new Set((payload?.catalog || [])
      .filter((subject) => subjects.includes(subject.id))
      .flatMap((subject) => subject.teachers.map((teacher) => teacher.id)));
    setDrafts({ ...drafts, [id]: { ...draft, subjects, teachers: draft.teachers.filter((entry) => allowedTeachers.has(entry)) } });
  };

  const save = async (id) => {
    setBusy(id);
    try {
      await api.admin.allocate(id, draftFor(id));
      await load();
      onToast?.(`Saved ${draftFor(id).subjects.length} subject(s) for ${id}.`);
    } catch (error) {
      onToast?.(error.message);
    } finally {
      setBusy("");
    }
  };

  const clear = async (id) => {
    setBusy(id);
    try {
      await api.admin.clearAllocation(id);
      await load();
      onToast?.(`${id} now chooses their own subjects.`);
    } catch (error) {
      onToast?.(error.message);
    } finally {
      setBusy("");
    }
  };

  if (!payload) return <div className="ai-studio-card"><p className="ai-hint"><Loader2 size={15} className="ai-spin" /> Reading allocations…</p></div>;

  const managed = new Set(payload.allocations.map((entry) => entry.userId));

  return (
    <div className="ai-studio">
      <div className="ai-studio-card">
        <h3>Allocate subjects to a student</h3>
        <p className="ai-hint">
          Ticked subjects become the only ones that student can open. Remove the allocation and the student becomes
          independent, choosing their own subjects and teachers.
        </p>
        <div className="ai-studio-controls">
          <label>
            Student
            <select value={studentId} onChange={(event) => setStudentId(event.target.value)}>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name} · {student.id}{managed.has(student.id) ? " · managed" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Note
            <input
              value={draftFor(studentId).note}
              placeholder="Grade 10 A core subjects"
              onChange={(event) => setDrafts({ ...drafts, [studentId]: { ...draftFor(studentId), note: event.target.value } })}
            />
          </label>
        </div>
        <div className="ai-allocate-grid">
          {payload.catalog.map((subject) => (
            <label key={subject.id} className={`ai-allocate-subject${draftFor(studentId).subjects.includes(subject.id) ? " ai-allocate-on" : ""}`}>
              <input
                type="checkbox"
                checked={draftFor(studentId).subjects.includes(subject.id)}
                onChange={() => toggle(studentId, subject.id)}
              />
              <span>
                <strong>{subject.name}</strong>
                <small>{subject.teachers.map((teacher) => teacher.name).join(" · ")}</small>
              </span>
            </label>
          ))}
        </div>
        <div className="ai-studio-actions">
          <button className="ai-button ai-button-primary" onClick={() => save(studentId)} disabled={busy === studentId}>
            {busy === studentId ? <Loader2 size={15} className="ai-spin" /> : <Save size={15} />} Save allocation
          </button>
          {managed.has(studentId) && (
            <button className="ai-button ai-button-danger" onClick={() => clear(studentId)} disabled={busy === studentId}>
              <Trash2 size={15} /> Make independent
            </button>
          )}
        </div>
      </div>

      <div className="ai-studio-card">
        <h3>College-managed students</h3>
        {payload.allocations.length === 0 && <p className="ai-hint">No student is managed by the college yet — every student is independent.</p>}
        {payload.allocations.length > 0 && (
          <table className="ai-table">
            <thead>
              <tr><th>Student</th><th>Subjects</th><th>Assigned by</th><th>When</th></tr>
            </thead>
            <tbody>
              {payload.allocations.map((entry) => (
                <tr key={entry.userId}>
                  <td><UserRound size={13} /> {entry.userId}</td>
                  <td>{entry.subjects.map((id) => payload.catalog.find((subject) => subject.id === id)?.name || id).join(", ")}</td>
                  <td>{entry.assignedBy || "—"}</td>
                  <td>{entry.assignedAt ? new Date(entry.assignedAt).toLocaleDateString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="ai-hint"><Lock size={13} /> Only administrators can change these lists; students see them as read-only.</p>
      </div>
    </div>
  );
}
