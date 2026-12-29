import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import {
  Atom, BookOpen, CheckCircle2, Code2, Compass, Cpu, Dna, FlaskConical, GraduationCap, Landmark,
  Languages, Loader2, Mic, Microscope, Plus, Presentation, Send, ShieldAlert, Sigma, Sparkles,
  Trash2, TrendingUp, Upload, Volume2, VolumeX, Wrench,
} from "lucide-react";
import { createAiApi } from "./aiClient";
import AIProfilePanel from "./AIProfilePanel";
import AITeacherStudio from "./AITeacherStudio";
import { useSpeech } from "./useSpeech";
import "./aiTutor.css";

const AGENT_ICONS = {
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

const SUGGESTIONS = [
  "Solve 2x^2 - 7x + 3 = 0 step by step",
  "Explain photosynthesis for a Class 10 student",
  "Why does my Python code raise IndexError?",
  "What is the time complexity of binary search?",
];

function MathBlock({ expression, display }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(expression, { throwOnError: false, displayMode: display, output: "html" });
    } catch {
      return null;
    }
  }, [expression, display]);
  if (!html) return <code className="ai-math-raw">{expression}</code>;
  return <span className={display ? "ai-math ai-math-display" : "ai-math"} dangerouslySetInnerHTML={{ __html: html }} />;
}

function Inline({ text }) {
  const nodes = [];
  const pattern = /(\$[^$]+\$|\*\*[^*]+\*\*|`[^`]+`)/g;
  let cursor = 0;
  let match = pattern.exec(text);
  let key = 0;
  while (match) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const token = match[0];
    if (token.startsWith("$")) nodes.push(<MathBlock key={key} expression={token.slice(1, -1)} />);
    else if (token.startsWith("**")) nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    else nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    key += 1;
    cursor = match.index + token.length;
    match = pattern.exec(text);
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function RichText({ text }) {
  const blocks = [];
  const lines = String(text || "").split("\n");
  let list = null;
  let code = null;
  let key = 0;

  const flushList = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(<Tag key={`list-${key}`}>{list.items.map((item, index) => <li key={index}><Inline text={item} /></li>)}</Tag>);
    key += 1;
    list = null;
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (line.trim().startsWith("```")) {
      if (code === null) {
        code = [];
      } else {
        blocks.push(<pre key={`code-${key}`}><code>{code.join("\n")}</code></pre>);
        key += 1;
        code = null;
      }
      continue;
    }
    if (code !== null) {
      code.push(raw);
      continue;
    }
    if (!line.trim()) {
      flushList();
      continue;
    }
    if (/^\$\$.+\$\$$/.test(line.trim())) {
      flushList();
      blocks.push(<div key={`display-${key}`} className="ai-display-math"><MathBlock expression={line.trim().slice(2, -2)} display /></div>);
      key += 1;
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flushList();
      const level = heading[1].length;
      const Tag = `h${Math.min(level + 2, 5)}`;
      blocks.push(<Tag key={`h-${key}`}><Inline text={heading[2]} /></Tag>);
      key += 1;
      continue;
    }
    if (line.startsWith("> ")) {
      flushList();
      blocks.push(<blockquote key={`q-${key}`}><Inline text={line.slice(2)} /></blockquote>);
      key += 1;
      continue;
    }
    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    if (bullet) {
      if (!list || list.ordered) flushList();
      list = list || { ordered: false, items: [] };
      list.items.push(bullet[1]);
      continue;
    }
    const numbered = line.match(/^\s*\d+\.\s+(.*)$/);
    if (numbered) {
      if (!list || !list.ordered) flushList();
      list = list || { ordered: true, items: [] };
      list.items.push(numbered[1]);
      continue;
    }
    flushList();
    blocks.push(<p key={`p-${key}`}><Inline text={line} /></p>);
    key += 1;
  }
  flushList();
  if (code !== null && code.length) blocks.push(<pre key={`code-${key}`}><code>{code.join("\n")}</code></pre>);
  return <div className="ai-rich">{blocks}</div>;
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

function InsightPanel({ meta, status }) {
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
          </ul>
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
        <div><dt>Subject</dt><dd>{meta.subjectName}</dd></div>
        <div><dt>Topic</dt><dd>{meta.topicName || "—"}</dd></div>
        <div><dt>Level</dt><dd>{meta.level}</dd></div>
        <div><dt>Intent</dt><dd>{meta.intent}</dd></div>
        <div><dt>Mode</dt><dd>{meta.mode}</dd></div>
        <div><dt>Engine</dt><dd>{meta.provider === "language-model" ? "language model" : "verified notes"}</dd></div>
      </dl>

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
                {graded && <p className="ai-explain">{graded.awarded ? "Correct. " : "Not quite. "}{graded.explanation}</p>}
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

export default function AITutor({ role, teacher, student, auth, onToast }) {
  const api = useMemo(() => createAiApi({ role, teacher, student, auth }), [role, teacher, student, auth]);
  const [status, setStatus] = useState(null);
  const [catalog, setCatalog] = useState({ agents: [], subjects: [], modes: [], levels: [] });
  const [mode, setMode] = useState("step-by-step");
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [tab, setTab] = useState("insight");
  const [documents, setDocuments] = useState([]);
  const [progress, setProgress] = useState(null);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [view, setView] = useState("tutor");
  const [readAloud, setReadAloud] = useState(false);
  const endRef = useRef(null);
  const abortRef = useRef(null);
  const notify = useCallback((message) => onToast?.(message), [onToast]);
  const speech = useSpeech({ onText: (text) => setQuestion(text), onError: notify });
  const speakRef = useRef(readAloud);
  speakRef.current = readAloud;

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

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [statusPayload, catalogPayload] = await Promise.all([api.status(), api.agents()]);
        if (!active) return;
        setStatus(statusPayload);
        setCatalog(catalogPayload);
      } catch (error) {
        if (active) notify(error.message);
      }
    })();
    loadDocuments();
    loadProgress();
    return () => { active = false; };
  }, [api, loadDocuments, loadProgress, notify]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const lastMeta = useMemo(() => [...messages].reverse().find((message) => message.meta)?.meta || null, [messages]);
  const canTeach = role === "teacher" || role === "admin";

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
      if (speakRef.current && answerText) speech.speak(answerText);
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
    setMessages([]);
    setConversationId(null);
    setQuestion("");
  };

  return (
    <div className="ai-page">
      <header className="ai-header">
        <div>
          <span className="ai-eyebrow">Rakini AI</span>
          <h1>AI Teacher</h1>
          <p>One teacher, twelve specialists. Ask anything, see the working, check the source.</p>
        </div>
        <div className="ai-header-actions">
          <div className="ai-view-switch" role="tablist">
            <button role="tab" aria-selected={view === "tutor"} className={view === "tutor" ? "ai-view-active" : ""} onClick={() => setView("tutor")}>Tutor</button>
            {canTeach && (
              <button role="tab" aria-selected={view === "studio"} className={view === "studio" ? "ai-view-active" : ""} onClick={() => setView("studio")}>
                <Presentation size={14} /> Teacher studio
              </button>
            )}
          </div>
          {speech.synthSupported && (
            <button
              className={`ai-button${readAloud ? " ai-button-primary" : ""}`}
              onClick={() => {
                setReadAloud((current) => !current);
                if (readAloud) speech.stopSpeaking();
              }}
              aria-pressed={readAloud}
            >
              {readAloud ? <Volume2 size={15} /> : <VolumeX size={15} />} Read aloud
            </button>
          )}
          <span className={`ai-provider ai-provider-${status?.configured ? "live" : "notes"}`}>
            {status?.configured ? `Model: ${status.model}` : "Verified notes mode"}
          </span>
          <select className="ai-select" value={mode} onChange={(event) => setMode(event.target.value)} aria-label="Teaching mode">
            {catalog.modes.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </select>
          <button className="ai-button" onClick={newChat}><Plus size={15} /> New chat</button>
        </div>
      </header>

      {view === "studio" && canTeach ? (
        <AITeacherStudio api={api} subjects={catalog.subjects} onToast={notify} />
      ) : (
      <div className="ai-layout">
        <aside className="ai-rail">
          <span className="ai-eyebrow">Teacher agents</span>
          <ul>
            {catalog.agents.map((agent) => {
              const Icon = AGENT_ICONS[agent.id] || Sparkles;
              return (
                <li key={agent.id}>
                  <button
                    className={`ai-agent${selectedAgent?.id === agent.id ? " ai-agent-active" : ""}`}
                    onClick={() => setSelectedAgent(agent)}
                  >
                    <Icon size={16} />
                    <span><strong>{agent.name}</strong><small>{agent.subjects.join(", ")}</small></span>
                  </button>
                </li>
              );
            })}
          </ul>
          {selectedAgent && (
            <p className="ai-agent-note">
              {selectedAgent.tagline} Questions are routed automatically, so you can ask in plain language.
            </p>
          )}
        </aside>

        <section className="ai-chat">
          <div className="ai-thread">
            {messages.length === 0 && (
              <div className="ai-empty-state">
                <Sparkles size={26} />
                <h2>What shall we learn today?</h2>
                <p>{status?.configured
                  ? "Your answers cite the verified notes and any document you upload."
                  : "No language model is connected, so answers come from Rakini's verified notes, the symbolic maths engine and your uploaded documents."}</p>
                <div className="ai-suggestions">
                  {SUGGESTIONS.map((suggestion) => (
                    <button key={suggestion} onClick={() => ask(suggestion)}>{suggestion}</button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message, index) => (
              <article key={index} className={`ai-message ai-message-${message.role}`}>
                <div className="ai-message-head">
                  {message.role === "assistant" ? <Sparkles size={14} /> : <span className="ai-avatar">{student?.initials || teacher?.initials || "You"}</span>}
                  <strong>{message.role === "assistant" ? "AI Teacher" : "You"}</strong>
                  {message.meta && <ConfidenceBadge meta={message.meta} />}
                </div>
                {message.role === "assistant"
                  ? message.content
                    ? (
                      <>
                        <RichText text={message.content} />
                        {message.meta?.diagram?.svg && (
                          <figure className="ai-diagram">
                            <div dangerouslySetInnerHTML={{ __html: message.meta.diagram.svg }} />
                            <figcaption>{message.meta.diagram.kind === "plot" ? "Plot drawn from the expression" : message.meta.diagram.kind === "flow" ? "Method flow" : "Concept map"}</figcaption>
                          </figure>
                        )}
                        {speech.synthSupported && (
                          <button className="ai-speak" onClick={() => (speech.speaking ? speech.stopSpeaking() : speech.speak(message.content))}>
                            {speech.speaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
                            {speech.speaking ? "Stop" : "Listen"}
                          </button>
                        )}
                      </>
                    )
                    : <p className="ai-thinking"><Loader2 size={15} className="ai-spin" /> Routing to the right teacher…</p>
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
              placeholder={selectedAgent ? `Ask the ${selectedAgent.name}…` : "Ask a question, paste a problem, or describe what confuses you…"}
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
                title={speech.listening ? "Stop dictating" : "Dictate a question"}
              >
                <Mic size={17} />
              </button>
            )}
            <button type="submit" className="ai-send" disabled={busy || !question.trim()} aria-label="Send question">
              {busy ? <Loader2 size={17} className="ai-spin" /> : <Send size={17} />}
            </button>
          </form>
        </section>

        <aside className="ai-side">
          <div className="ai-tabs" role="tablist">
            <button role="tab" aria-selected={tab === "insight"} className={tab === "insight" ? "ai-tab-active" : ""} onClick={() => setTab("insight")}>Insight</button>
            <button role="tab" aria-selected={tab === "documents"} className={tab === "documents" ? "ai-tab-active" : ""} onClick={() => setTab("documents")}>Documents</button>
            <button role="tab" aria-selected={tab === "practice"} className={tab === "practice" ? "ai-tab-active" : ""} onClick={() => setTab("practice")}>Practice</button>
            <button role="tab" aria-selected={tab === "profile"} className={tab === "profile" ? "ai-tab-active" : ""} onClick={() => setTab("profile")}>Profile</button>
          </div>
          {tab === "insight" && <InsightPanel meta={lastMeta} status={status} />}
          {tab === "documents" && <DocumentsPanel api={api} documents={documents} onRefresh={loadDocuments} onToast={notify} />}
          {tab === "practice" && <PracticePanel api={api} subjects={catalog.subjects} progress={progress} onToast={notify} onProgress={loadProgress} />}
          {tab === "profile" && <AIProfilePanel api={api} subjects={catalog.subjects} onToast={notify} onSaved={() => { loadProgress(); }} />}
        </aside>
      </div>
      )}
    </div>
  );
}
