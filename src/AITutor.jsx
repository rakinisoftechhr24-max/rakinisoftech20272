import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Atom, BookOpen, Bug, CheckCircle2, Code2, Compass, Cpu, Dna, FlaskConical, GraduationCap, Landmark,
  Languages, Loader2, Lock, MessagesSquare, Mic, Microscope, Plus, Presentation, Send, ShieldAlert,
  Sigma, Sparkles, Target, Trash2, TrendingUp, Upload, UserRound, Volume2, VolumeX, Wrench, X,
} from "lucide-react";
import { createAiApi } from "./aiClient";
import { MathBlock, RichText } from "./aiRichText";
import AIProfilePanel from "./AIProfilePanel";
import AITeacherStudio from "./AITeacherStudio";
import { useSpeech } from "./useSpeech";
import { useTeacherVoice } from "./useTeacherVoice";
import { LANGUAGES, languageOf } from "./languages";
import "./aiTutor.css";

const AGENT_ICONS = {
  mathematics: Sigma,
  "mathematics-coach": Target,
  physics: Atom,
  "physics-lab": FlaskConical,
  chemistry: FlaskConical,
  biology: Dna,
  "computer-science": Cpu,
  programming: Code2,
  "code-mentor": Bug,
  engineering: Wrench,
  languages: Languages,
  "language-partner": MessagesSquare,
  commerce: TrendingUp,
  humanities: Landmark,
  research: Microscope,
  general: Compass,
};

const SUBJECT_ICONS = {
  mathematics: Sigma,
  physics: Atom,
  chemistry: FlaskConical,
  biology: Dna,
  "computer-science": Cpu,
  programming: Code2,
  engineering: Wrench,
  languages: Languages,
  commerce: TrendingUp,
  humanities: Landmark,
  research: Microscope,
  general: Compass,
};

const SUGGESTIONS = {
  mathematics: ["Solve 2x^2 - 7x + 3 = 0 step by step", "Plot y = x^2 - 4 and explain the roots", "Differentiate x^2 sin x"],
  physics: ["Explain Newton's third law with two examples", "A ball is dropped from 45 m — how long to the ground?", "What is the difference between mass and weight?"],
  chemistry: ["Balance Fe + O2 -> Fe2O3", "Explain why sodium chloride conducts when molten"],
  biology: ["Explain photosynthesis for a Class 10 student", "How does the nephron filter blood?"],
  "computer-science": ["What is the time complexity of binary search?", "Explain how a hash table resolves collisions"],
  programming: ["Why does my Python code raise IndexError?", "Write a function that reverses a linked list"],
  engineering: ["Explain the factor of safety in structural design"],
  languages: ["Teach me ten Marathi words for the classroom"],
  commerce: ["Explain the accounting equation with one example"],
  humanities: ["Why did the Indus Valley cities decline?"],
  research: ["How do I report a p-value correctly?"],
  general: ["Build me a two-week revision plan for my exams"],
};

function initialsOf(name = "") {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("") || "AI";
}

function ConfidenceBadge({ meta }) {
  if (!meta) return null;
  const tone = meta.verified ? "ok" : "warn";
  return (
    <span className={`ai-badge ai-badge-${tone}`}>
      {meta.verified ? <CheckCircle2 size={13} /> : <ShieldAlert size={13} />}
      {meta.verified ? "Checked" : "Unverified"} · {Math.round(meta.confidence * 100)}%
    </span>
  );
}

function InsightPanel({ meta, status, access, teacher }) {
  if (!meta) {
    return (
      <div className="ai-panel-empty">
        <Sparkles size={18} />
        <p>Ask a question and this panel shows which teacher answered, how the answer was checked and which sources it used.</p>
        {status && (
          <ul className="ai-facts">
            <li><strong>{status.agents}</strong> teacher agents</li>
            <li><strong>{status.knowledgeEntries}</strong> verified entries</li>
            <li><strong>{status.quizItems}</strong> practice items</li>
            <li><strong>{status.math?.available ? "SymPy" : "no"}</strong> symbolic verifier</li>
            <li><strong>{status.configured ? status.model : "not connected"}</strong> language model</li>
          </ul>
        )}
        {access && (
          <p className="ai-hint">
            {access.mode === "college"
              ? `Your college allocated ${access.subjects.length} subject${access.subjects.length === 1 ? "" : "s"} to you.`
              : access.mode === "independent"
                ? "You are an independent student, so you choose your own subjects and teachers."
                : "Staff accounts can open every subject."}
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="ai-insight">
      <div className="ai-insight-head">
        <span className="ai-eyebrow">Routing</span>
        <ConfidenceBadge meta={meta} />
      </div>
      <dl className="ai-kv">
        <div><dt>Teacher</dt><dd>{meta.teacher?.name || teacher?.name || "—"}</dd></div>
        <div><dt>Subject</dt><dd>{meta.subjectName}</dd></div>
        <div><dt>Topic</dt><dd>{meta.topicName || "—"}</dd></div>
        <div><dt>Level</dt><dd>{meta.level}</dd></div>
        <div><dt>Intent</dt><dd>{meta.intent}</dd></div>
        <div><dt>Mode</dt><dd>{meta.mode}</dd></div>
        <div><dt>Engine</dt><dd>{meta.provider === "language-model" ? [meta.providerLabel, meta.model].filter(Boolean).join(" · ") || "language model" : "verified notes"}</dd></div>
        <div>
          <dt>Understood by</dt>
          <dd>
            {meta.understanding?.source === "model"
              ? `model${typeof meta.understanding.confidence === "number" ? ` · ${Math.round(meta.understanding.confidence * 100)}%` : ""}`
              : "keyword classifier"}
          </dd>
        </div>
        <div><dt>Access</dt><dd>{meta.access?.mode || access?.mode || "—"}</dd></div>
      </dl>

      {meta.teacherNote && <p className="ai-hint">{meta.teacherNote}</p>}

      <span className="ai-eyebrow">Teachers</span>
      <ul className="ai-agent-list">
        {meta.agents.map((agent) => {
          const Icon = AGENT_ICONS[agent.id] || Sparkles;
          return <li key={agent.id}><Icon size={14} /><span><strong>{agent.name}</strong><small>{agent.tagline}</small></span></li>;
        })}
      </ul>


      {meta.math && (
        <>
          <span className="ai-eyebrow">Symbolic check</span>
          <div className="ai-math-card">
            <code>{meta.math.operation} {meta.math.expression}</code>
            <div className="ai-math-result"><MathBlock expression={meta.math.latex} display /></div>
          </div>
        </>
      )}

      {meta.adaptation && (
        <>
          <span className="ai-eyebrow">Adaptation</span>
          <dl className="ai-kv">
            <div><dt>Depth</dt><dd>{meta.adaptation.depth}</dd></div>
            <div><dt>Pacing</dt><dd>{meta.adaptation.pacing}</dd></div>
            <div><dt>Vocabulary</dt><dd>{meta.adaptation.vocabulary}</dd></div>
            {typeof meta.adaptation.accuracy === "number" && (
              <div><dt>Recent accuracy</dt><dd>{Math.round(meta.adaptation.accuracy * 100)}%</dd></div>
            )}
          </dl>
          {meta.adaptation.reasons?.length > 0 && (
            <ul className="ai-hint-list">
              {meta.adaptation.reasons.map((reason) => <li key={reason}>{reason}</li>)}
            </ul>
          )}
        </>
      )}

      {meta.units && (
        <>
          <span className="ai-eyebrow">Unit check</span>
          <div className="ai-math-card">
            <code>{meta.units.left} ?= {meta.units.right}</code>
            <p className="ai-hint">{meta.units.detail}</p>
          </div>
        </>
      )}

      {meta.code && (
        <>
          <span className="ai-eyebrow">Sandbox run</span>
          <div className="ai-math-card">
            <code>{meta.code.language} · exit {meta.code.exitCode}</code>
            <pre className="ai-output">{meta.code.stdout || meta.code.stderr || "(no output)"}</pre>
          </div>
        </>
      )}

      <span className="ai-eyebrow">Verification</span>
      <ul className="ai-checks">
        {meta.checks.map((check) => (
          <li key={check.id} className={`ai-check ai-check-${check.status}`}>
            {check.status === "pass" ? <CheckCircle2 size={13} /> : <ShieldAlert size={13} />}
            <span><strong>{check.id}</strong> {check.detail}</span>
          </li>
        ))}
      </ul>

      {meta.sources.length > 0 && (
        <>
          <span className="ai-eyebrow">Sources</span>
          <ul className="ai-sources">
            {meta.sources.map((source) => (
              <li key={`${source.title}-${source.page}`}>
                <BookOpen size={13} />
                <span><strong>{source.title}</strong><small>page {source.page} · relevance {source.score}</small></span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}



function DocumentsPanel({ api, documents, onRefresh, onToast }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const upload = async (fn, label) => {
    setBusy(true);
    try {
      await fn();
      onToast(`${label} added to your knowledge base.`);
      setTitle("");
      setText("");
      await onRefresh();
    } catch (error) {
      onToast(error.message);
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const name = title || file.name;
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
        reader.onerror = () => reject(new Error("The file could not be read."));
        reader.readAsDataURL(file);
      });
      await upload(() => api.uploadPdf(name, base64), "PDF");
    } else {
      const content = await file.text();
      await upload(() => api.uploadText(name, content), "Document");
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="ai-docs">
      <p className="ai-hint">Upload a chapter or your notes. Answers cite the page they came from, and nothing outside these documents is quoted as a source.</p>
      <label className="ai-file">
        <Upload size={15} />
        <span>{busy ? "Uploading…" : "Upload PDF or text file"}</span>
        <input ref={fileRef} type="file" accept=".pdf,.txt,.md,.csv" onChange={onFile} disabled={busy} />
      </label>
      <input className="ai-input" placeholder="Document title (optional)" value={title} onChange={(event) => setTitle(event.target.value)} />
      <textarea className="ai-textarea" rows={4} placeholder="…or paste text here" value={text} onChange={(event) => setText(event.target.value)} />
      <button
        className="ai-button"
        disabled={busy || !text.trim()}
        onClick={() => upload(() => api.uploadText(title || "Pasted notes", text), "Text")}
      >
        {busy ? <Loader2 size={15} className="ai-spin" /> : <Plus size={15} />} Add pasted text
      </button>

      <span className="ai-eyebrow">{documents.length} document{documents.length === 1 ? "" : "s"}</span>
      <ul className="ai-doc-list">
        {documents.map((document) => (
          <li key={document.id}>
            <BookOpen size={14} />
            <span>
              <strong>{document.title}</strong>
              <small>{document.sourceType} · {document.pages} page(s) · {document.chunks} chunks</small>
            </span>
            <button
              className="ai-icon-button"
              title="Delete document"
              onClick={async () => {
                try {
                  await api.deleteDocument(document.id);
                  await onRefresh();
                  onToast("Document removed.");
                } catch (error) {
                  onToast(error.message);
                }
              }}
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
        {documents.length === 0 && <li className="ai-empty">No documents yet.</li>}
      </ul>
    </div>
  );
}

function PracticePanel({ api, subjects, progress, onToast, onProgress }) {
  const [subject, setSubject] = useState("mathematics");
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      const payload = await api.createQuiz({ subject, count: 4 });
      setQuiz(payload.quiz);
      setAnswers({});
      setResult(null);
    } catch (error) {
      onToast(error.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!quiz) return;
    setBusy(true);
    try {
      const payload = await api.gradeQuiz(quiz.id, { answers });
      setResult(payload.result);
      await onProgress();
    } catch (error) {
      onToast(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ai-practice">
      <p className="ai-hint">Practice items come from a verified question bank, so marking is exact. Your score feeds the weak-topic list the teachers use.</p>
      <div className="ai-row">
        <select className="ai-select" value={subject} onChange={(event) => setSubject(event.target.value)}>
          {subjects.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select>
        <button className="ai-button" onClick={start} disabled={busy}>
          {busy && !quiz ? <Loader2 size={15} className="ai-spin" /> : <GraduationCap size={15} />} New practice set
        </button>
      </div>

      {quiz && (
        <div className="ai-quiz">
          {quiz.questions.map((question, index) => {
            const graded = result?.questions.find((entry) => entry.itemId === question.itemId);
            return (
              <article key={question.itemId} className="ai-quiz-item">
                <p><strong>{index + 1}.</strong> {question.prompt}</p>
                <div className="ai-options">
                  {question.options.map((option) => {
                    const selected = answers[question.itemId] === option;
                    const state = graded ? (option === graded.expected ? "correct" : selected ? "wrong" : "") : selected ? "selected" : "";
                    return (
                      <label key={option} className={`ai-option ai-option-${state || "idle"}`}>
                        <input
                          type="radio"
                          name={question.itemId}
                          checked={selected}
                          disabled={Boolean(result)}
                          onChange={() => setAnswers((current) => ({ ...current, [question.itemId]: option }))}
                        />
                        {option}
                      </label>
                    );
                  })}
                </div>
                {graded && (
                  <p className="ai-explain">
                    {graded.awarded ? "Correct. " : answers[question.itemId] ? "Not quite. " : "No answer given. "}
                    {graded.explanation}
                  </p>
                )}
              </article>
            );
          })}
          {!result ? (
            <button className="ai-button ai-button-primary" onClick={submit} disabled={busy || Object.keys(answers).length === 0}>
              {busy ? <Loader2 size={15} className="ai-spin" /> : <CheckCircle2 size={15} />} Submit answers
            </button>
          ) : (
            <div className="ai-score">
              <strong>{result.score} / {result.total}</strong>
              <span>{result.percentage}% · marked automatically</span>
              <button className="ai-button" onClick={start}>Try another set</button>
            </div>
          )}
        </div>
      )}

      {progress && progress.subjects.length > 0 && (
        <>
          <span className="ai-eyebrow">Progress</span>
          <ul className="ai-progress">
            {progress.subjects.map((entry) => (
              <li key={entry.subject}>
                <span>{entry.subject}</span>
                <div className="ai-bar"><span style={{ width: `${Math.round((entry.accuracy || 0) * 100)}%` }} /></div>
                <small>{entry.correct}/{entry.answered}</small>
              </li>
            ))}
          </ul>
          {progress.weakTopics.length > 0 && <p className="ai-hint">Weak topics: {progress.weakTopics.join(", ")}</p>}
          {progress.strongTopics.length > 0 && <p className="ai-hint">Strong topics: {progress.strongTopics.join(", ")}</p>}
        </>
      )}
    </div>
  );
}


function SubjectChooser({ allSubjects, access, busy, onClose, onSave }) {
  const [subjects, setSubjects] = useState(access?.subjects || []);
  const [teachers, setTeachers] = useState(access?.teachers || []);

  const toggleSubject = (id) => {
    const subject = allSubjects.find((entry) => entry.id === id);
    const willSelect = !subjects.includes(id);
    setSubjects((current) => (willSelect ? [...current, id] : current.filter((entry) => entry !== id)));
    if (!willSelect) {
      const owned = new Set((subject?.teachers || []).map((teacher) => teacher.id));
      setTeachers((current) => current.filter((teacher) => !owned.has(teacher)));
    }
  };

  const toggleTeacher = (id) => {
    setTeachers((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  };

  return (
    <div className="ai-modal" role="dialog" aria-modal="true" aria-label="Choose your subjects">
      <div className="ai-modal-card">
        <header>
          <div>
            <span className="ai-eyebrow">Independent student</span>
            <h2>Choose your subjects and teachers</h2>
            <p>Pick as many subjects as you like. Leave every teacher unticked to keep all of them for that subject.</p>
          </div>
          <button className="ai-icon-button" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </header>
        <div className="ai-modal-body">
          {allSubjects.map((subject) => {
            const Icon = SUBJECT_ICONS[subject.id] || BookOpen;
            const selected = subjects.includes(subject.id);
            return (
              <section key={subject.id} className={`ai-choose-subject${selected ? " ai-choose-on" : ""}`}>
                <label className="ai-choose-head">
                  <input type="checkbox" checked={selected} onChange={() => toggleSubject(subject.id)} />
                  <Icon size={16} />
                  <strong>{subject.name}</strong>
                  <small>{subject.teachers.length} teacher{subject.teachers.length === 1 ? "" : "s"}</small>
                </label>
                {selected && (
                  <div className="ai-choose-teachers">
                    {subject.teachers.map((teacher) => (
                      <label key={teacher.id} className="ai-choose-teacher">
                        <input
                          type="checkbox"
                          checked={teachers.includes(teacher.id)}
                          onChange={() => toggleTeacher(teacher.id)}
                        />
                        <span>{teacher.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <footer>
          <button className="ai-button" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="ai-button ai-button-primary" onClick={() => onSave({ subjects, teachers })} disabled={busy || subjects.length === 0}>
            {busy ? <Loader2 size={15} className="ai-spin" /> : <CheckCircle2 size={15} />} Save my subjects
          </button>
        </footer>
      </div>
    </div>
  );
}

function TeacherCard({ teacher, active, language, onSelect }) {
  const Icon = AGENT_ICONS[teacher.id] || Sparkles;
  return (
    <button
      type="button"
      className={`ai-teacher-card${active ? " ai-teacher-card-active" : ""}`}
      onClick={() => onSelect(teacher)}
      aria-pressed={active}
    >
      <span className="ai-teacher-avatar"><Icon size={20} /></span>
      <span className="ai-teacher-copy">
        <strong>{teacher.name}</strong>
        <small>{teacher.tagline}</small>
        <span className="ai-teacher-meta">
          <span>{languageOf(language).native}</span>
          <span>voice ready</span>
        </span>
      </span>
      {active && <CheckCircle2 size={18} className="ai-teacher-tick" />}
    </button>
  );
}

export default function AITutor({ role, teacher, student, students = [], auth, onToast }) {
  const api = useMemo(() => createAiApi({ role, teacher, student, auth }), [role, teacher, student, auth]);
  const [status, setStatus] = useState(null);
  const [catalog, setCatalog] = useState({ subjects: [], allSubjects: [], modes: [] });
  const [access, setAccess] = useState(null);
  const [subjectId, setSubjectId] = useState(null);
  const [teacherId, setTeacherId] = useState(null);
  const [mode, setMode] = useState("step-by-step");
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [savingSubjects, setSavingSubjects] = useState(false);
  const [showChooser, setShowChooser] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [tab, setTab] = useState("insight");
  const [documents, setDocuments] = useState([]);
  const [progress, setProgress] = useState(null);
  const [view, setView] = useState("tutor");
  const [readAloud, setReadAloud] = useState(false);
  // "auto" lets the teacher answer in the language of the question; a concrete id is
  // an explicit override for this conversation and is saved to the profile.
  const [language, setLanguage] = useState("auto");
  const [spokenLanguage, setSpokenLanguage] = useState("en");
  const endRef = useRef(null);
  const abortRef = useRef(null);
  const notify = useCallback((message) => onToast?.(message), [onToast]);
  const speech = useSpeech({
    language: languageOf(spokenLanguage).locale,
    onText: (text) => setQuestion(text),
    onError: notify,
  });
  const voice = useTeacherVoice({ api, language: spokenLanguage, onError: notify });
  const speakRef = useRef(readAloud);
  speakRef.current = readAloud;

  const subjects = catalog.subjects || [];
  const activeSubject = subjects.find((entry) => entry.id === subjectId) || null;
  const activeTeacher = activeSubject?.teachers.find((entry) => entry.id === teacherId) || null;
  const activeLanguage = language === "auto" ? spokenLanguage : language;

  const loadDocuments = useCallback(async () => {
    try {
      const payload = await api.documents();
      setDocuments(payload.documents || []);
    } catch (error) {
      notify(error.message);
    }
  }, [api, notify]);

  const loadProgress = useCallback(async () => {
    try {
      setProgress(await api.progress());
    } catch (error) {
      notify(error.message);
    }
  }, [api, notify]);

  const loadCatalog = useCallback(async () => {
    const payload = await api.agents();
    setCatalog(payload);
    setAccess(payload.access || null);
    return payload;
  }, [api]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [statusPayload, catalogPayload, profilePayload] = await Promise.all([api.status(), loadCatalog(), api.profile()]);
        if (!active) return;
        setStatus(statusPayload);
        const profile = profilePayload?.profile || {};
        const saved = profile.preferredLanguage;
        if (saved) {
          setSpokenLanguage(saved);
          if (saved !== "en") setLanguage(saved);
        }
        const savedTeacher = (profile.teachers || [])[0];
        const list = catalogPayload.subjects || [];
        const first = list.find((subject) => subject.teachers.some((entry) => entry.id === savedTeacher)) || list[0];
        if (first) {
          setSubjectId(first.id);
          setTeacherId((savedTeacher && first.teachers.some((entry) => entry.id === savedTeacher) ? savedTeacher : first.teachers[0]?.id) || null);
        }
      } catch (error) {
        if (active) notify(error.message);
      }
    })();
    loadDocuments();
    loadProgress();
    return () => { active = false; };
  }, [api, loadCatalog, loadDocuments, loadProgress, notify]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const lastMeta = useMemo(() => [...messages].reverse().find((message) => message.meta)?.meta || null, [messages]);
  const canTeach = ["teacher", "admin"].includes(String(role || "").toLowerCase());
  const suggestions = SUGGESTIONS[subjectId] || SUGGESTIONS.general;

  const pickSubject = (id) => {
    setSubjectId(id);
    const next = subjects.find((entry) => entry.id === id);
    setTeacherId(next?.teachers[0]?.id || null);
  };

  const changeLanguage = async (next) => {
    setLanguage(next);
    if (next === "auto") return;
    setSpokenLanguage(next);
    try {
      await api.saveProfile({ preferredLanguage: next, voiceLanguage: next });
    } catch (error) {
      notify(error.message);
    }
  };

  const saveSubjects = async (choices) => {
    setSavingSubjects(true);
    try {
      const payload = await api.saveSubjects(choices);
      setAccess(payload.access);
      await loadCatalog();
      const list = payload.subjects || [];
      const first = list.find((subject) => subject.id === subjectId) || list[0];
      if (first) {
        setSubjectId(first.id);
        setTeacherId(first.teachers[0]?.id || null);
      }
      setShowChooser(false);
      notify("Your subjects are saved to your profile.");
    } catch (error) {
      notify(error.message);
    } finally {
      setSavingSubjects(false);
    }
  };

  const ask = async (text) => {
    const prompt = (text ?? question).trim();
    if (!prompt || busy) return;
    setQuestion("");
    setBusy(true);
    setMessages((current) => [...current, { role: "user", content: prompt }, { role: "assistant", content: "", meta: null }]);
    const controller = new AbortController();
    abortRef.current = controller;
    let answerText = "";
    try {
      const final = await api.streamChat({
        question: prompt,
        mode,
        conversationId,
        language: language === "auto" ? undefined : language,
        agentId: teacherId || undefined,
        subject: subjectId || undefined,
        signal: controller.signal,
        onToken: (token) => {
          answerText += token;
          setMessages((current) => {
            const next = [...current];
            const last = next[next.length - 1];
            next[next.length - 1] = { ...last, content: last.content + token };
            return next;
          });
        },
      });
      if (final?.conversationId) setConversationId(final.conversationId);
      if (final?.meta?.language) setSpokenLanguage(final.meta.language);
      if (speakRef.current && answerText) {
        voice.speak(answerText, { language: final?.meta?.language || spokenLanguage, agentId: final?.meta?.teacher?.id || teacherId });
      }
      setMessages((current) => {
        const next = [...current];
        const last = next[next.length - 1];
        next[next.length - 1] = { ...last, meta: final?.meta || null };
        return next;
      });
    } catch (error) {
      if (error.name !== "AbortError") {
        notify(error.message);
        setMessages((current) => {
          const next = [...current];
          next[next.length - 1] = { ...next[next.length - 1], content: `The answer could not be generated. ${error.message}`, meta: null };
          return next;
        });
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  const newChat = () => {
    abortRef.current?.abort();
    voice.stop();
    setMessages([]);
    setConversationId(null);
    setQuestion("");
  };

  const ActiveIcon = AGENT_ICONS[activeTeacher?.id] || Sparkles;

  return (
    <div className="ai-page">
      <header className="ai-topbar">
        <div className="ai-topbar-title">
          <span className="ai-eyebrow">Rakini AI · AI Teacher</span>
          <h1>{access?.mode === "staff" ? "Teaching workspace" : "Your AI teachers"}</h1>
          <p>Choose a subject, then the teacher you want. Every answer is checked before you see it.</p>
        </div>
        <div className="ai-topbar-controls">
          <div className="ai-view-switch" role="tablist">
            <button role="tab" aria-selected={view === "tutor"} className={view === "tutor" ? "ai-view-active" : ""} onClick={() => setView("tutor")}>Tutor</button>
            {canTeach && (
              <button role="tab" aria-selected={view === "studio"} className={view === "studio" ? "ai-view-active" : ""} onClick={() => setView("studio")}>
                <Presentation size={14} /> Teacher studio
              </button>
            )}
          </div>
          <span className={`ai-provider ai-provider-${status?.configured ? "live" : "notes"}`}>
            {status?.configured ? `${status.providerLabel} · ${status.model}` : "Verified notes mode"}
          </span>
          <select
            className="ai-select ai-lang-select"
            value={language}
            onChange={(event) => changeLanguage(event.target.value)}
            aria-label="Teaching language"
            title="Language the teacher answers in"
          >
            <option value="auto">Auto — detect from my question</option>
            {LANGUAGES.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.id === "en" ? entry.label : `${entry.native} · ${entry.label}`}</option>
            ))}
          </select>
          <select className="ai-select" value={mode} onChange={(event) => setMode(event.target.value)} aria-label="Teaching mode">
            {(catalog.modes || []).map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </select>
          <button className="ai-button" onClick={newChat}><Plus size={15} /> New chat</button>
        </div>
      </header>

      {view === "studio" && canTeach ? (
        <AITeacherStudio api={api} subjects={catalog.allSubjects || subjects} onToast={notify} role={role} students={students} />
      ) : (
        <>
          {access && access.mode === "college" && (
            <div className="ai-banner ai-banner-lock">
              <Lock size={16} />
              <div>
                <strong>Subjects assigned by your college</strong>
                <p>
                  {access.subjects.map((id) => subjects.find((entry) => entry.id === id)?.name || id).join(" · ")}
                  {access.assignedBy ? ` — set by ${access.assignedBy}` : ""}. Your administrator controls this list.
                </p>
              </div>
            </div>
          )}
          {access && access.mode === "independent" && (
            <div className="ai-banner">
              <UserRound size={16} />
              <div>
                <strong>Independent student</strong>
                <p>You choose what you study. Your subjects and teachers are saved to your profile.</p>
              </div>
              <button className="ai-button" onClick={() => setShowChooser(true)}><Plus size={15} /> My subjects</button>
            </div>
          )}

          <nav className="ai-subjectbar" aria-label="Subjects">
            <div className="ai-subject-chips">
              {subjects.map((subject) => {
                const Icon = SUBJECT_ICONS[subject.id] || BookOpen;
                return (
                  <button
                    key={subject.id}
                    className={`ai-subject-chip${subject.id === subjectId ? " ai-subject-chip-active" : ""}`}
                    onClick={() => pickSubject(subject.id)}
                    aria-pressed={subject.id === subjectId}
                  >
                    <Icon size={16} />
                    <span>{subject.name}</span>
                    <small>{subject.teachers.length}</small>
                  </button>
                );
              })}
              {access?.editable && (
                <button className="ai-subject-chip ai-subject-manage" onClick={() => setShowChooser(true)}>
                  <Plus size={16} /><span>Add subject</span>
                </button>
              )}
            </div>
          </nav>

          {activeSubject && (
            <section className="ai-teachers" aria-label={`${activeSubject.name} teachers`}>
              <header className="ai-teachers-head">
                <h2>{activeSubject.name} teachers</h2>
                <p>{activeSubject.teachers.length === 1 ? "One teacher for this subject" : `${activeSubject.teachers.length} teachers — pick the style that suits you`}</p>
              </header>
              <div className="ai-teacher-cards">
                {activeSubject.teachers.map((entry) => (
                  <TeacherCard
                    key={entry.id}
                    teacher={entry}
                    active={entry.id === teacherId}
                    language={activeLanguage}
                    onSelect={(next) => setTeacherId(next.id)}
                  />
                ))}
                {activeSubject.teachers.length === 0 && (
                  <p className="ai-hint">No teacher is available for this subject yet. Ask your administrator.</p>
                )}
              </div>
            </section>
          )}

          <div className="ai-workspace">
            <main className="ai-stage">
              <header className="ai-stage-head">
                <span className="ai-stage-avatar"><ActiveIcon size={22} /></span>
                <div className="ai-stage-id">
                  <h2>{activeTeacher?.name || "Choose a teacher"}</h2>
                  <p>{activeTeacher?.tagline || "Select a subject and a teacher above to start."}</p>
                </div>
                <div className="ai-stage-tools">
                  <span className="ai-chip-static" lang={activeLanguage}>{languageOf(activeLanguage).native}</span>
                  <button
                    className={`ai-button${readAloud ? " ai-button-primary" : ""}`}
                    onClick={() => {
                      setReadAloud((current) => !current);
                      if (readAloud) voice.stop();
                    }}
                    aria-pressed={readAloud}
                    title="Read every answer aloud with the teacher's own voice"
                  >
                    {readAloud ? <Volume2 size={15} /> : <VolumeX size={15} />} Read aloud
                  </button>
                </div>
              </header>

              {voice.speaker && (
                <p className="ai-voice-note">
                  <Volume2 size={13} />
                  AI voice · {voice.speaker.label} · {voice.speaker.voice} · synthetic, not a human recording
                </p>
              )}

              <div className="ai-thread">
                {messages.length === 0 && (
                  <div className="ai-empty-state">
                    <Sparkles size={28} />
                    <h2>{activeTeacher ? `Ask ${activeTeacher.name}` : "What shall we learn today?"}</h2>
                    <p>{status?.configured
                      ? `Answers come from ${status.providerLabel} (${status.model}), grounded in Rakini's verified notes, the symbolic maths engine and any document you upload.`
                      : "No language model is connected yet, so answers come from Rakini's verified notes, the symbolic maths engine and your uploaded documents. An administrator can connect a model in Model settings."}</p>
                    <p className="ai-empty-lang">
                      Answer language: <strong lang={activeLanguage}>{language === "auto" ? `Auto · ${languageOf(spokenLanguage).native}` : languageOf(language).native}</strong>
                      {language === "auto"
                        ? " — ask in any of the nine languages and the teacher answers in the language of your question."
                        : " — switch above at any time, even mid-lesson."}
                    </p>
                    <div className="ai-suggestions">
                      {suggestions.map((suggestion) => (
                        <button key={suggestion} onClick={() => ask(suggestion)}>{suggestion}</button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((message, index) => (
                  <article key={index} className={`ai-message ai-message-${message.role}`}>
                    <div className="ai-message-head">
                      {message.role === "assistant"
                        ? <span className="ai-avatar ai-avatar-teacher">{initialsOf(message.meta?.teacher?.name || activeTeacher?.name)}</span>
                        : <span className="ai-avatar">{student?.initials || teacher?.initials || "You"}</span>}
                      <strong>{message.role === "assistant" ? (message.meta?.teacher?.name || activeTeacher?.name || "AI Teacher") : "You"}</strong>
                      {message.meta && <ConfidenceBadge meta={message.meta} />}
                      {message.meta?.languageInfo && (
                        <span className="ai-lang-chip">
                          {languageOf(message.meta.language).native}
                          {message.meta.languageInfo.detected !== message.meta.language
                            ? ` · from ${languageOf(message.meta.languageInfo.detected).label}`
                            : ""}
                        </span>
                      )}
                    </div>
                    {message.role === "assistant"
                      ? message.content
                        ? (
                          <>
                            <div lang={message.meta?.language || activeLanguage}>
                              <RichText text={message.content} />
                            </div>
                            {message.meta?.diagram?.svg && (
                              <figure className="ai-diagram">
                                <div dangerouslySetInnerHTML={{ __html: message.meta.diagram.svg }} />
                                <figcaption>{message.meta.diagram.kind === "plot" ? "Plot drawn from the expression" : message.meta.diagram.kind === "flow" ? "Method flow" : "Concept map"}</figcaption>
                              </figure>
                            )}
                            <button
                              className="ai-speak"
                              onClick={() => (voice.status !== "idle"
                                ? voice.stop()
                                : voice.speak(message.content, { language: message.meta?.language || spokenLanguage, agentId: message.meta?.teacher?.id || teacherId }))}
                            >
                              {voice.status === "playing" ? <VolumeX size={13} /> : <Volume2 size={13} />}
                              {voice.status === "loading" ? "Preparing voice…" : voice.status === "playing" ? "Stop" : "Listen"}
                            </button>
                          </>
                        )
                        : <p className="ai-thinking"><Loader2 size={15} className="ai-spin" /> {activeTeacher?.name || "Your teacher"} is working through it…</p>
                      : <p className="ai-question">{message.content}</p>}
                  </article>
                ))}
                <div ref={endRef} />
              </div>

              <form
                className="ai-composer"
                onSubmit={(event) => {
                  event.preventDefault();
                  ask();
                }}
              >
                <textarea
                  rows={2}
                  value={question}
                  placeholder={activeTeacher ? `Ask ${activeTeacher.name}…` : "Ask a question, paste a problem, or describe what confuses you…"}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      ask();
                    }
                  }}
                />
                {speech.recognitionSupported && (
                  <button
                    type="button"
                    className={`ai-mic${speech.listening ? " ai-mic-live" : ""}`}
                    onClick={() => (speech.listening ? speech.stopListening() : speech.startListening())}
                    aria-pressed={speech.listening}
                    aria-label={speech.listening ? "Stop dictating" : "Dictate a question"}
                  >
                    <Mic size={17} />
                  </button>
                )}
                <button type="submit" className="ai-send" disabled={busy || !question.trim()} aria-label="Send question">
                  {busy ? <Loader2 size={17} className="ai-spin" /> : <Send size={17} />}
                </button>
              </form>
            </main>

            <aside className="ai-context">
              <div className="ai-tabs" role="tablist">
                <button role="tab" aria-selected={tab === "insight"} className={tab === "insight" ? "ai-tab-active" : ""} onClick={() => setTab("insight")}>Insight</button>
                <button role="tab" aria-selected={tab === "documents"} className={tab === "documents" ? "ai-tab-active" : ""} onClick={() => setTab("documents")}>Documents</button>
                <button role="tab" aria-selected={tab === "practice"} className={tab === "practice" ? "ai-tab-active" : ""} onClick={() => setTab("practice")}>Practice</button>
                <button role="tab" aria-selected={tab === "profile"} className={tab === "profile" ? "ai-tab-active" : ""} onClick={() => setTab("profile")}>Profile</button>
              </div>
              {tab === "insight" && <InsightPanel meta={lastMeta} status={status} access={access} teacher={activeTeacher} />}
              {tab === "documents" && <DocumentsPanel api={api} documents={documents} onRefresh={loadDocuments} onToast={notify} />}
              {tab === "practice" && <PracticePanel api={api} subjects={subjects} progress={progress} onToast={notify} onProgress={loadProgress} />}
              {tab === "profile" && <AIProfilePanel api={api} subjects={subjects} onToast={notify} onSaved={() => { loadProgress(); }} />}
            </aside>
          </div>
        </>
      )}

      {showChooser && (
        <SubjectChooser
          allSubjects={catalog.allSubjects?.length ? catalog.allSubjects : subjects}
          access={access}
          busy={savingSubjects}
          onClose={() => setShowChooser(false)}
          onSave={saveSubjects}
        />
      )}
    </div>
  );
}
