import { useCallback, useEffect, useState } from "react";
import { BrainCircuit, ClipboardList, FileText, Loader2, Plus, Users, UsersRound } from "lucide-react";
import { RichText } from "./aiRichText";
import AIModelSettings from "./AIModelSettings";
import AISubjectAllocation from "./AISubjectAllocation";

function todayPlus(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

// Teacher-only workspace. Every artefact is generated from the curated knowledge pack,
// so a plan or paper can be shown to a head of department with its sources attached.
export default function AITeacherStudio({ api, subjects = [], onToast, role = "teacher", students = [] }) {
  const isAdmin = String(role).toLowerCase() === "admin";
  const [tab, setTab] = useState("plan");
  const [busy, setBusy] = useState(false);
  const [subject, setSubject] = useState(subjects[0]?.id || "mathematics");
  const [topic, setTopic] = useState(subjects[0]?.topics?.[0]?.id || "algebra");
  const [minutes, setMinutes] = useState(45);
  const [count, setCount] = useState(6);
  const [plan, setPlan] = useState(null);
  const [paper, setPaper] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [report, setReport] = useState(null);
  const [papers, setPapers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [responses, setResponses] = useState({});
  const [studentIds, setStudentIds] = useState("");

  const topics = subjects.find((entry) => entry.id === subject)?.topics || [];

  const refresh = useCallback(async () => {
    try {
      const [planPayload, paperPayload] = await Promise.all([api.teacher.lessonPlans(), api.teacher.questionPapers()]);
      setPlans(planPayload.plans || []);
      setPapers(paperPayload.papers || []);
    } catch (error) {
      onToast?.(error.message);
    }
  }, [api, onToast]);

  useEffect(() => { refresh(); }, [refresh]);

  const run = async (task) => {
    setBusy(true);
    try {
      await task();
    } catch (error) {
      onToast?.(error.message);
    } finally {
      setBusy(false);
    }
  };

  const makePlan = () => run(async () => {
    const payload = await api.teacher.createLessonPlan({ subject, topic, minutes: Number(minutes) });
    setPlan(payload.plan);
    setTab("plan");
    refresh();
  });

  const makePaper = () => run(async () => {
    const payload = await api.teacher.createQuestionPaper({ subject, topics: [topic], count: Number(count) });
    setPaper(payload.paper);
    setResponses({});
    setEvaluation(null);
    setTab("paper");
    refresh();
  });

  const makeAssignment = () => run(async () => {
    const payload = await api.teacher.createAssignment({ subject, topic, dueDate: todayPlus(7) });
    setPlan(null);
    setPaper(null);
    onToast?.(`Assignment ready: ${payload.assignment.title}`);
    setTab("paper");
    setPaper({ ...payload.assignment, questions: [] });
  });

  const grade = () => run(async () => {
    const payload = await api.teacher.evaluate({ paperId: paper.id, responses });
    setEvaluation(payload.evaluation);
    onToast?.(`Marked ${payload.evaluation.awarded}/${payload.evaluation.total}.`);
  });

  const loadReport = () => run(async () => {
    const ids = studentIds.split(",").map((value) => value.trim()).filter(Boolean);
    const payload = await api.teacher.report({ studentIds: ids, days: 30 });
    setReport(payload.report);
  });

  return (
    <div className="ai-studio">
      <div className="ai-tabs ai-tabs-inline" role="tablist">
        <button role="tab" aria-selected={tab === "plan"} className={tab === "plan" ? "ai-tab-active" : ""} onClick={() => setTab("plan")}>Lesson plan</button>
        <button role="tab" aria-selected={tab === "paper"} className={tab === "paper" ? "ai-tab-active" : ""} onClick={() => setTab("paper")}>Question paper</button>
        <button role="tab" aria-selected={tab === "report"} className={tab === "report" ? "ai-tab-active" : ""} onClick={() => setTab("report")}>Class report</button>
        {isAdmin && (
          <>
            <button role="tab" aria-selected={tab === "model"} className={tab === "model" ? "ai-tab-active" : ""} onClick={() => setTab("model")}>
              <BrainCircuit size={13} /> Model settings
            </button>
            <button role="tab" aria-selected={tab === "access"} className={tab === "access" ? "ai-tab-active" : ""} onClick={() => setTab("access")}>
              <UsersRound size={13} /> Subject access
            </button>
          </>
        )}
      </div>

      {tab === "model" && <AIModelSettings api={api} onToast={onToast} />}
      {tab === "access" && <AISubjectAllocation api={api} students={students} onToast={onToast} />}

      {["plan", "paper", "report"].includes(tab) && <div className="ai-studio-controls">
        <label>
          Subject
          <select
            value={subject}
            onChange={(event) => {
              const next = event.target.value;
              setSubject(next);
              const first = subjects.find((entry) => entry.id === next)?.topics?.[0]?.id;
              if (first) setTopic(first);
            }}
          >
            {subjects.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>
        <label>
          Topic
          <select value={topic} onChange={(event) => setTopic(event.target.value)}>
            {topics.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>
        {tab === "plan" && (
          <label>
            Minutes
            <input type="number" min="20" max="180" value={minutes} onChange={(event) => setMinutes(event.target.value)} />
          </label>
        )}
        {tab === "paper" && (
          <label>
            Questions
            <input type="number" min="3" max="20" value={count} onChange={(event) => setCount(event.target.value)} />
          </label>
        )}
        <div className="ai-studio-actions">
          {tab === "plan" && <button className="ai-button ai-button-primary" onClick={makePlan} disabled={busy}>{busy ? <Loader2 size={15} className="ai-spin" /> : <ClipboardList size={15} />} Build plan</button>}
          {tab === "paper" && (
            <>
              <button className="ai-button ai-button-primary" onClick={makePaper} disabled={busy}>{busy ? <Loader2 size={15} className="ai-spin" /> : <FileText size={15} />} Build paper</button>
              <button className="ai-button" onClick={makeAssignment} disabled={busy}><Plus size={15} /> Assignment</button>
            </>
          )}
          {tab === "report" && <button className="ai-button ai-button-primary" onClick={loadReport} disabled={busy}>{busy ? <Loader2 size={15} className="ai-spin" /> : <Users size={15} />} Build report</button>}
        </div>
      </div>}

      {tab === "report" && (
        <label className="ai-studio-students">
          Student ids (comma separated, blank = everyone with progress)
          <input value={studentIds} onChange={(event) => setStudentIds(event.target.value)} placeholder="student-1, student-2" />
        </label>
      )}

      {tab === "plan" && plan && (
        <article className="ai-studio-card">
          <h3>{plan.title}</h3>
          <p className="ai-hint">{plan.objectives.join(" · ")}</p>
          <ol className="ai-timeline">
            {plan.blocks.map((block) => (
              <li key={`${block.label}-${block.start}`}>
                <strong>{block.start}–{block.start + block.minutes} min · {block.label}</strong>
                <span>{block.activity}</span>
                <small>{block.detail}</small>
              </li>
            ))}
          </ol>
          {plan.misconceptions.length > 0 && (
            <>
              <span className="ai-eyebrow">Watch for</span>
              <ul>{plan.misconceptions.map((item) => <li key={item}>{item}</li>)}</ul>
            </>
          )}
          <span className="ai-eyebrow">Differentiation</span>
          <div className="ai-hint"><strong>Support:</strong> <RichText text={plan.differentiation.support} /></div>
          <div className="ai-hint"><strong>Stretch:</strong> <RichText text={plan.differentiation.stretch} /></div>
          {plan.sources.length > 0 && (
            <p className="ai-hint">Sources: {plan.sources.map((source) => source.title).join("; ")}</p>
          )}
        </article>
      )}

      {tab === "paper" && paper && (
        <article className="ai-studio-card">
          <h3>{paper.title}</h3>
          <p className="ai-hint">Total {paper.totalMarks} marks · {paper.instructions || "Show all working."}</p>
          <ol className="ai-paper">
            {paper.questions.map((question) => (
              <li key={question.number}>
                <div className="ai-paper-head">
                  <strong>Q{question.number}</strong>
                  <span className="ai-badge">{question.marks} mark{question.marks > 1 ? "s" : ""}</span>
                  <span className="ai-badge">{question.type}</span>
                </div>
                <p>{question.prompt}</p>
                {question.options && (
                  <ul className="ai-paper-options">
                    {question.options.map((option) => <li key={option}>{option}</li>)}
                  </ul>
                )}
                <input
                  className="ai-answer-input"
                  value={responses[question.number] || ""}
                  placeholder={question.type === "mcq" ? "Option letter or text" : "Student answer"}
                  onChange={(event) => setResponses((current) => ({ ...current, [question.number]: event.target.value }))}
                />
              </li>
            ))}
          </ol>
          <div className="ai-studio-actions">
            <button className="ai-button ai-button-primary" onClick={grade} disabled={busy}>Mark answers</button>
          </div>
          {evaluation && (
            <div className="ai-evaluation">
              <strong>{evaluation.awarded} / {evaluation.total} ({evaluation.percentage}%)</strong>
              {evaluation.needsReview > 0 && <p className="ai-hint">{evaluation.needsReview} answer(s) need a teacher's eye.</p>}
              <ul>
                {evaluation.items.map((item) => (
                  <li key={item.number} className={`ai-check ai-check-${item.verdict === "correct" ? "pass" : item.verdict === "partial" ? "warn" : "fail"}`}>
                    <span><strong>Q{item.number}</strong> {item.verdict} · {item.awarded}/{item.marks} — {item.feedback}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      )}

      {tab === "report" && report && (
        <article className="ai-studio-card">
          <h3>Class report · last {report.windowDays} days</h3>
          <ul className="ai-facts">
            <li><strong>{report.summary.students}</strong> students with activity</li>
            <li><strong>{report.summary.attempts}</strong> practice attempts</li>
            <li><strong>{report.summary.accuracy ?? "—"}%</strong> overall accuracy</li>
            <li><strong>{report.summary.studentsBelowSixty}</strong> below 60%</li>
          </ul>
          <table className="ai-table">
            <thead><tr><th>Student</th><th>Attempts</th><th>Accuracy</th><th>Active days</th><th>Weakest topic</th></tr></thead>
            <tbody>
              {report.students.map((student) => (
                <tr key={student.userId}>
                  <td>{student.userId}</td>
                  <td>{student.attempts}</td>
                  <td>{student.accuracy ?? "—"}%</td>
                  <td>{student.activeDays}</td>
                  <td>{student.weakTopics[0]?.key || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.recommendations.length > 0 && (
            <>
              <span className="ai-eyebrow">Next actions</span>
              <ul>{report.recommendations.map((item) => <li key={item}>{item}</li>)}</ul>
            </>
          )}
        </article>
      )}

      {(plans.length > 0 || papers.length > 0) && (
        <div className="ai-studio-saved">
          <span className="ai-eyebrow">Saved</span>
          <ul>
            {plans.slice(0, 5).map((entry) => <li key={entry.id}><ClipboardList size={13} /> {entry.title}</li>)}
            {papers.slice(0, 5).map((entry) => <li key={entry.id}><FileText size={13} /> {entry.title} · {entry.totalMarks} marks</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
