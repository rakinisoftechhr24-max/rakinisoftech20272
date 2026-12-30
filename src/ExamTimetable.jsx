import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";

const today = () => new Date().toISOString().slice(0, 10);

function dateLabel(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function ExamTimetable({ api, examChoices, initialExamId, onToast }) {
  const [examId, setExamId] = useState(initialExamId || examChoices[0]?.examId || "");
  const [data, setData] = useState(null);
  const [entries, setEntries] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [plan, setPlan] = useState({
    startDate: today(),
    gapDays: 15,
    theoryStartTime: "10:00",
    theoryEndTime: "13:00",
    practicalStartTime: "10:00",
    practicalEndTime: "13:00",
    centre: "",
    room: "",
    skipSundays: true,
    includeBacklog: true,
  });
  const [newRow, setNewRow] = useState({ subjectId: "", kind: "theory" });

  const load = useCallback(async () => {
    if (!examId) return;
    try {
      const payload = await api.timetable(examId);
      setData(payload);
      setEntries(payload.entries || []);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [api, examId]);

  useEffect(() => { load(); }, [load]);

  const subjects = data?.exam?.subjects || [];
  const subjectName = useMemo(() => new Map(subjects.map((subject) => [subject.id, subject.name])), [subjects]);

  const generate = async () => {
    setBusy("generate");
    setError("");
    try {
      const payload = await api.generateTimetable(examId, plan);
      setEntries(payload.entries || []);
      await load();
      onToast?.(`Timetable generated with a ${payload.gapDays}-day practical-to-theory gap.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    setBusy("save");
    setError("");
    try {
      await api.saveTimetable(examId, { entries, gapDays: plan.gapDays });
      await load();
      onToast?.("Timetable saved.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const publish = async () => {
    setBusy("publish");
    setError("");
    try {
      await api.publishTimetable(examId);
      await load();
      onToast?.("Timetable published. Hall tickets now show the dates and times.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const update = (id, patch) => setEntries((current) => current.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));

  const addRow = () => {
    if (!newRow.subjectId) return;
    setEntries((current) => [
      ...current,
      {
        id: `manual-${Date.now()}`,
        subjectId: newRow.subjectId,
        kind: newRow.kind,
        date: plan.startDate,
        startTime: newRow.kind === "practical" ? plan.practicalStartTime : plan.theoryStartTime,
        endTime: newRow.kind === "practical" ? plan.practicalEndTime : plan.theoryEndTime,
        room: plan.room,
        centre: plan.centre,
        backlog: false,
        studentIds: [],
      },
    ]);
    setNewRow({ subjectId: "", kind: "theory" });
  };

  const validation = data?.validation;

  return (
    <div className="ex-stack">
      <div className="rm-panel-head">
        <div>
          <h3>Class-wise examination timetable</h3>
          <span className="rm-muted">Practicals first, then theory after the chosen gap, with holidays excluded.</span>
        </div>
        <select value={examId} onChange={(event) => setExamId(event.target.value)} aria-label="Examination">
          {examChoices.map((choice) => <option key={choice.examId} value={choice.examId}>{choice.label}</option>)}
        </select>
      </div>

      {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

      {!examChoices.length && <p className="rm-muted">Create an examination form first.</p>}

      {data && (
        <>
          <div className="rm-panel">
            <div className="rm-panel-head">
              <div>
                <h3>Automatic scheduling</h3>
                <span className="rm-muted">{data.exam.className} · {data.exam.name}</span>
              </div>
              {data.published
                ? <span className="rm-status rm-status-published">published</span>
                : <span className="rm-status rm-status-marks_entry">draft</span>}
            </div>

            <div className="rm-form-grid">
              <label><span>First practical date</span><input type="date" value={plan.startDate} onChange={(event) => setPlan({ ...plan, startDate: event.target.value })} /></label>
              <label>
                <span>Practical → theory gap</span>
                <select value={plan.gapDays} onChange={(event) => setPlan({ ...plan, gapDays: Number(event.target.value) })}>
                  <option value={10}>10 days (minimum)</option>
                  <option value={15}>15 days (preferred)</option>
                </select>
              </label>
              <label><span>Practical start</span><input type="time" value={plan.practicalStartTime} onChange={(event) => setPlan({ ...plan, practicalStartTime: event.target.value })} /></label>
              <label><span>Practical end</span><input type="time" value={plan.practicalEndTime} onChange={(event) => setPlan({ ...plan, practicalEndTime: event.target.value })} /></label>
              <label><span>Theory start</span><input type="time" value={plan.theoryStartTime} onChange={(event) => setPlan({ ...plan, theoryStartTime: event.target.value })} /></label>
              <label><span>Theory end</span><input type="time" value={plan.theoryEndTime} onChange={(event) => setPlan({ ...plan, theoryEndTime: event.target.value })} /></label>
              <label><span>Centre</span><input value={plan.centre} onChange={(event) => setPlan({ ...plan, centre: event.target.value })} placeholder="Main Hall · Block A" /></label>
              <label><span>Room</span><input value={plan.room} onChange={(event) => setPlan({ ...plan, room: event.target.value })} placeholder="101" /></label>
              <label className="rm-check"><input type="checkbox" checked={plan.skipSundays} onChange={(event) => setPlan({ ...plan, skipSundays: event.target.checked })} /><span>Skip Sundays</span></label>
              <label className="rm-check"><input type="checkbox" checked={plan.includeBacklog} onChange={(event) => setPlan({ ...plan, includeBacklog: event.target.checked })} /><span>Include backlog papers</span></label>
            </div>

            <div className="rm-actions">
              <button type="button" className="rm-btn rm-btn-primary" onClick={generate} disabled={busy === "generate"}>
                {busy === "generate" ? <Loader2 size={15} className="rm-spin" /> : <Sparkles size={15} />} Generate timetable
              </button>
              <button type="button" className="rm-btn" onClick={save} disabled={busy === "save" || !entries.length}>
                {busy === "save" ? <Loader2 size={15} className="rm-spin" /> : <Save size={15} />} Save
              </button>
              <button type="button" className="rm-btn" onClick={publish} disabled={busy === "publish" || !entries.length}>
                {busy === "publish" ? <Loader2 size={15} className="rm-spin" /> : <Send size={15} />} Publish timetable
              </button>
            </div>
          </div>

          {validation && (
            <div className="rm-panel">
              <div className="rm-panel-head">
                <div>
                  <h3>Schedule checks</h3>
                  <span className="rm-muted">Every rule is verified before the timetable can be published.</span>
                </div>
              </div>
              <div className="ex-stats">
                <div><strong>{validation.stats.practicals}</strong><span>practical papers</span></div>
                <div><strong>{validation.stats.theory}</strong><span>theory papers</span></div>
                <div><strong>{validation.stats.backlog}</strong><span>backlog papers</span></div>
                <div><strong>{validation.stats.gap ?? "—"}</strong><span>day gap</span></div>
              </div>
              {validation.errors.map((message) => (
                <div key={message} className="rm-alert"><AlertTriangle size={14} /> {message}</div>
              ))}
              {!validation.errors.length && (
                <div className="rm-note rm-note-good"><CheckCircle2 size={14} /> All scheduling rules pass. Practicals run {dateLabel(validation.stats.firstPractical)} to {dateLabel(validation.stats.lastPractical)}, theory starts {dateLabel(validation.stats.firstTheory)}.</div>
              )}
              {validation.warnings.map((message) => (
                <div key={message} className="rm-note"><CalendarClock size={14} /> {message}</div>
              ))}
            </div>
          )}

          <div className="rm-panel">
            <div className="rm-panel-head">
              <div>
                <h3>Examination slots</h3>
                <span className="rm-muted">{entries.length} slot(s). Edit any date or time, then save.</span>
              </div>
            </div>

            <div className="rm-table-wrap">
              <table className="rm-table">
                <thead><tr><th>Subject</th><th>Type</th><th>Date</th><th>Start</th><th>End</th><th>Room</th><th>Centre</th><th /></tr></thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="rm-strong">
                        {subjectName.get(entry.subjectId) || entry.subjectId}
                        {entry.backlog && <span className="ex-tag">backlog</span>}
                      </td>
                      <td>{entry.kind}</td>
                      <td><input type="date" value={entry.date} onChange={(event) => update(entry.id, { date: event.target.value })} /></td>
                      <td><input type="time" value={entry.startTime} onChange={(event) => update(entry.id, { startTime: event.target.value })} /></td>
                      <td><input type="time" value={entry.endTime} onChange={(event) => update(entry.id, { endTime: event.target.value })} /></td>
                      <td><input value={entry.room} onChange={(event) => update(entry.id, { room: event.target.value })} /></td>
                      <td><input value={entry.centre} onChange={(event) => update(entry.id, { centre: event.target.value })} /></td>
                      <td>
                        <button type="button" className="rm-icon-btn" onClick={() => setEntries((current) => current.filter((row) => row.id !== entry.id))} aria-label="Remove slot">
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!entries.length && <tr><td colSpan={8} className="rm-muted">Generate the timetable or add a slot manually.</td></tr>}
                </tbody>
              </table>
            </div>

            <div className="rm-form">
              <label>
                <span>Subject</span>
                <select value={newRow.subjectId} onChange={(event) => setNewRow({ ...newRow, subjectId: event.target.value })}>
                  <option value="">Choose a subject…</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>{subject.name}{subject.hasPractical ? " (theory + practical)" : ""}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Paper</span>
                <select value={newRow.kind} onChange={(event) => setNewRow({ ...newRow, kind: event.target.value })}>
                  <option value="theory">Theory</option>
                  <option value="practical">Practical</option>
                </select>
              </label>
              <button type="button" className="rm-btn" onClick={addRow} disabled={!newRow.subjectId}><Plus size={15} /> Add slot</button>
            </div>
          </div>

          <div className="rm-panel">
            <div className="rm-panel-head">
              <div>
                <h3>Holidays excluded</h3>
                <span className="rm-muted">Configured holidays are skipped during generation.</span>
              </div>
            </div>
            <div className="ex-chips">
              {data.holidays.map((holiday) => (
                <span key={holiday.id} className="ex-chip">{holiday.name}<em>{dateLabel(holiday.date)}</em></span>
              ))}
              {!data.holidays.length && <span className="rm-muted">No holidays configured.</span>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
