import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, FileUp, Loader2, Plus, RefreshCw, RotateCcw, Trash2, Wand2 } from "lucide-react";
import { RichText } from "./aiRichText";
import { sourceTypeForFile } from "./aiClient";

const ACCEPT = ".pdf,.doc,.docx,.pptx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a";
const FORMAT_LABELS = {
  mcq: "Multiple choice",
  "true-false": "True / false",
  "fill-blank": "Fill in the blank",
  short: "Short answer",
  long: "Long answer",
  numerical: "Numerical",
  research: "Research questions",
};
const STAGE_LABELS = {
  queued: "Queued",
  extracting: "Reading the file",
  indexing: "Indexing pages",
  done: "Ready",
  failed: "Failed",
  cancelled: "Cancelled",
};

function formatBytes(size) {
  if (!size) return "0 KB";
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function Progress({ job }) {
  if (!job) return null;
  const failed = job.status === "failed";
  return (
    <div className={`ai-upload-job${failed ? " ai-upload-failed" : ""}`}>
      <div className="ai-upload-head">
        <span>{failed ? <AlertTriangle size={14} /> : job.status === "done" ? <CheckCircle2 size={14} /> : <Loader2 size={14} className="ai-spin" />}</span>
        <strong>{job.filename}</strong>
        <small>{formatBytes(job.size)}</small>
      </div>
      <div className="ai-progress-bar" role="progressbar" aria-valuenow={job.progress} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${job.progress}%` }} />
      </div>
      <small className="ai-upload-stage">
        {STAGE_LABELS[job.stage] || job.stage}
        {job.status === "done" && job.detail ? ` · ${job.detail.pages} page(s) · ${job.detail.words} words` : ""}
        {job.status === "done" && job.detail?.ocrPages ? ` · ${job.detail.ocrPages} page(s) read by OCR` : ""}
        {job.status === "done" && job.detail?.lowConfidence ? " · low-confidence extraction" : ""}
      </small>
      {failed && <small className="ai-upload-error">{job.error}</small>}
    </div>
  );
}

function PracticeBuilder({ api, document, onToast }) {
  const [chapters, setChapters] = useState([]);
  const [chapter, setChapter] = useState("");
  const [formats, setFormats] = useState(["mcq", "short"]);
  const [difficulty, setDifficulty] = useState("intermediate");
  const [count, setCount] = useState(8);
  const [paper, setPaper] = useState(null);
  const [answers, setAnswers] = useState({});
  const [attempt, setAttempt] = useState(null);
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api.practiceChapters(document.id)
      .then((payload) => { if (active) setChapters(payload.chapters || []); })
      .catch(() => { if (active) setChapters([]); });
    return () => { active = false; };
  }, [api, document.id]);

  const toggleFormat = (id) => {
    setFormats((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  };

  const generate = async () => {
    if (!formats.length) { onToast("Choose at least one question format."); return; }
    setBusy(true);
    setAttempt(null);
    setShowKey(false);
    try {
      const payload = await api.generatePractice({
        documentId: document.id,
        scope: chapter ? "chapter" : "document",
        chapter,
        formats,
        difficulty,
        count,
      });
      setPaper(payload.paper);
    } catch (error) {
      onToast(error.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!paper) return;
    setBusy(true);
    try {
      const payload = await api.submitPractice(paper.id, { answers });
      setAttempt(payload.attempt);
    } catch (error) {
      onToast(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ai-practice-builder">
      <div className="ai-practice-controls">
        <label className="ai-field">
          <span>Chapter</span>
          <select className="ai-input" value={chapter} onChange={(event) => setChapter(event.target.value)}>
            <option value="">Whole document</option>
            {chapters.map((entry) => <option key={entry.chapter} value={entry.chapter}>{entry.chapter}</option>)}
          </select>
        </label>
        <label className="ai-field">
          <span>Difficulty</span>
          <select className="ai-input" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
            <option value="research">Research</option>
          </select>
        </label>
        <label className="ai-field">
          <span>Questions</span>
          <input className="ai-input" type="number" min="3" max="25" value={count} onChange={(event) => setCount(Number(event.target.value) || 8)} />
        </label>
      </div>
      <div className="ai-format-row">
        {Object.entries(FORMAT_LABELS).map(([id, label]) => (
          <label key={id} className={`ai-format-chip${formats.includes(id) ? " ai-format-on" : ""}`}>
            <input type="checkbox" checked={formats.includes(id)} onChange={() => toggleFormat(id)} />
            {label}
          </label>
        ))}
      </div>
      <button className="ai-button" onClick={generate} disabled={busy}>
        {busy ? <Loader2 size={15} className="ai-spin" /> : <Wand2 size={15} />} Generate practice from this document
      </button>

      {paper && (
        <div className="ai-paper">
          <div className="ai-paper-head">
            <strong>{paper.title}</strong>
            <small>{paper.items.length} questions · {paper.marks} marks · {paper.timeLimitMin} min · generated from {paper.documentTitle}</small>
          </div>
          <ol className="ai-paper-items">
            {paper.items.map((item) => {
              const result = attempt?.results?.find((entry) => entry.itemId === item.id);
              return (
                <li key={item.id} className={result ? (result.correct ? "ai-item-correct" : "ai-item-wrong") : ""}>
                  <div className="ai-item-head">
                    <span className="ai-item-format">{FORMAT_LABELS[item.format] || item.format}</span>
                    <span className="ai-item-marks">{item.marks} mark{item.marks === 1 ? "" : "s"}</span>
                    {result && <span className="ai-item-verdict">{result.correct ? "Correct" : "Review"}</span>}
                  </div>
                  <p>{item.prompt}</p>
                  {item.options?.length ? (
                    <div className="ai-item-options">
                      {item.options.map((option) => (
                        <label key={option}>
                          <input
                            type="radio"
                            name={item.id}
                            value={option}
                            checked={answers[item.id] === option}
                            onChange={() => setAnswers((current) => ({ ...current, [item.id]: option }))}
                          />
                          {option}
                        </label>
                      ))}
                    </div>
                  ) : (
                    <textarea
                      className="ai-textarea"
                      rows={item.format === "long" || item.format === "research" ? 4 : 2}
                      placeholder="Your answer"
                      value={answers[item.id] || ""}
                      onChange={(event) => setAnswers((current) => ({ ...current, [item.id]: event.target.value }))}
                    />
                  )}
                  {(showKey || result) && (
                    <div className="ai-item-key">
                      <strong>Model answer</strong>
                      <RichText text={item.answer} />
                      {item.reference && <small>Source: {item.reference}</small>}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="ai-paper-actions">
            <button className="ai-button" onClick={submit} disabled={busy}>
              {busy ? <Loader2 size={15} className="ai-spin" /> : <CheckCircle2 size={15} />} Check my answers
            </button>
            <button className="ai-button ai-button-ghost" onClick={() => setShowKey((value) => !value)}>
              {showKey ? "Hide model answers" : "Show model answers"}
            </button>
          </div>
          {attempt && (
            <p className="ai-hint">
              Score {attempt.scored} / {attempt.marks} ({attempt.percentage}%). Short and long answers are compared with the model answer, so read the feedback rather than trusting the number alone.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function DocumentStudio({ api, documents, onRefresh, onToast }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [uploading, setUploading] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [selected, setSelected] = useState(null);
  const fileRef = useRef(null);

  const loadJobs = useCallback(async () => {
    try {
      const payload = await api.uploadJobs();
      setJobs(payload.jobs || []);
    } catch {
      setJobs([]);
    }
  }, [api]);

  useEffect(() => { loadJobs(); }, [loadJobs]);

  // Poll while any job is still running; the server does the extraction, so the
  // browser only needs to ask for the latest stage.
  useEffect(() => {
    const active = jobs.filter((job) => ["queued", "processing"].includes(job.status));
    if (!active.length) return undefined;
    const timer = setInterval(async () => {
      for (const job of active) {
        try {
          const payload = await api.uploadJob(job.id);
          setJobs((current) => current.map((entry) => (entry.id === payload.job.id ? payload.job : entry)));
          if (payload.job.status === "done") {
            setUploading((current) => (current?.id === payload.job.id ? null : current));
            await onRefresh();
            onToast(`${payload.job.filename} is ready.`);
          }
          if (payload.job.status === "failed") {
            setUploading((current) => (current?.id === payload.job.id ? { ...payload.job, progress: 100 } : current));
            onToast(payload.job.error || "The upload failed.");
          }
        } catch {
          // A transient poll failure is retried on the next tick.
        }
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [jobs, api, onRefresh, onToast]);

  const uploadFile = async (file) => {
    setUploading({ filename: file.name, progress: 0, stage: "uploading", status: "processing", size: file.size });
    try {
      const payload = await api.uploadFile(file, {
        title: title || file.name,
        onProgress: (progress) => setUploading((current) => (current ? { ...current, progress: Math.min(95, progress) } : current)),
      });
      setUploading({ ...payload.job, progress: 100, stage: "queued" });
      setJobs((current) => [payload.job, ...current.filter((job) => job.id !== payload.job.id)]);
      setTitle("");
    } catch (error) {
      setUploading({ filename: file.name, status: "failed", progress: 0, stage: "failed", error: error.message, retryable: false, size: file.size });
      onToast(error.message);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const pasteText = async () => {
    setUploading({ filename: title || "Pasted notes", status: "processing", progress: 40, stage: "extracting", size: text.length });
    try {
      const file = new File([text], `${(title || "Pasted notes").replace(/[\\/:*?"<>|]+/g, "-")}.txt`, { type: "text/plain" });
      const payload = await api.uploadFile(file, { title: title || "Pasted notes", onProgress: () => {} });
      setUploading({ ...payload.job, progress: 100, stage: "queued" });
      setJobs((current) => [payload.job, ...current.filter((job) => job.id !== payload.job.id)]);
      setText("");
      setTitle("");
    } catch (error) {
      setUploading({ filename: "Pasted notes", status: "failed", progress: 0, stage: "failed", error: error.message, retryable: false, size: text.length });
      onToast(error.message);
    }
  };

  const retry = async (job) => {
    try {
      const payload = await api.retryUpload(job.id);
      setJobs((current) => current.map((entry) => (entry.id === payload.job.id ? payload.job : entry)));
      onToast("Retrying the upload.");
    } catch (error) {
      onToast(error.message);
    }
  };

  return (
    <div className="ai-docs">
      <p className="ai-hint">
        Upload a chapter, notes or a scanned page. PDFs with no text layer are read with OCR, and answers cite the page they came from.
      </p>
      <label className="ai-file">
        <FileUp size={15} />
        <span>Upload PDF, Word, PowerPoint, text, image or audio</span>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          disabled={Boolean(uploading && uploading.status === "processing")}
          onChange={(event) => { const file = event.target.files?.[0]; if (file) uploadFile(file); }}
        />
      </label>
      <small className="ai-hint">
        {uploading?.filename ? `${sourceTypeForFile({ name: uploading.filename, type: "" }).toUpperCase()} · ${formatBytes(uploading.size)}` : "Maximum 5 MB for text, 20 MB for PDF and Word, 15 MB for slides, 10 MB for images and audio."}
      </small>
      <input className="ai-input" placeholder="Document title (optional)" value={title} onChange={(event) => setTitle(event.target.value)} />
      <textarea className="ai-textarea" rows={4} placeholder="…or paste text here" value={text} onChange={(event) => setText(event.target.value)} />
      <button className="ai-button" disabled={!text.trim()} onClick={pasteText}>
        <Plus size={15} /> Add pasted text
      </button>

      {uploading && <Progress job={uploading} />}

      <div className="ai-doc-section-head">
        <span className="ai-eyebrow">{documents.length} document{documents.length === 1 ? "" : "s"}</span>
        <button className="ai-icon-button" title="Refresh uploads" onClick={() => { loadJobs(); onRefresh(); }}><RefreshCw size={13} /></button>
      </div>
      <ul className="ai-doc-list">
        {documents.map((document) => (
          <li key={document.id} className={selected?.id === document.id ? "ai-doc-selected" : ""}>
            <BookOpen size={14} />
            <button className="ai-doc-open" onClick={() => setSelected(selected?.id === document.id ? null : document)}>
              <strong>{document.title}</strong>
              <small>
                {document.sourceType} · {document.pages} page(s) · {document.chunks} chunks
                {document.metadata?.ocrPages ? ` · OCR ${document.metadata.ocrPages}p` : ""}
                {document.metadata?.lowConfidence ? " · low confidence" : ""}
              </small>
            </button>
            <button
              className="ai-icon-button"
              title="Delete document"
              onClick={async () => {
                try {
                  await api.deleteDocument(document.id);
                  if (selected?.id === document.id) setSelected(null);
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

      {selected && <PracticeBuilder api={api} document={selected} onToast={onToast} />}

      {jobs.length > 0 && (
        <details className="ai-upload-history">
          <summary>Recent uploads</summary>
          <ul>
            {jobs.slice(0, 8).map((job) => (
              <li key={job.id}>
                <Progress job={job} />
                {job.status === "failed" && job.retryable && (
                  <button className="ai-button ai-button-ghost" onClick={() => retry(job)}><RotateCcw size={13} /> Retry</button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
