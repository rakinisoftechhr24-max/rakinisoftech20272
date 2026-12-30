import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bug,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  ClipboardCheck,
  Code2,
  Copy,
  CornerDownLeft,
  Cpu,
  FileDown,
  FolderKanban,
  FolderPlus,
  Gauge,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  SquareTerminal,
  StepForward,
  Wand2,
  WifiOff,
  X,
} from "lucide-react";
import CodeEditor from "./CodeEditor.jsx";
import WorkspaceProjects from "./WorkspaceProjects.jsx";
import { buildReportModel, downloadProjectPdf, printProjectPdf } from "./projectReport.js";
import StudentProjects from "./StudentProjects.jsx";
import TeacherProjects from "./TeacherProjects.jsx";
import { detectLanguage, hintFor, LANGUAGES, languageById, SYMBOLS } from "./codeLabData.js";
import {
  cacheNotifications,
  cachedNotifications,
  createProjectsApi,
  formatWhen,
  offlineQueue,
  projectDrafts,
} from "./codeProjectsClient.js";
import "./codeLab.css";

const STORAGE_KEY = "rakini.codelab.v1";
const DEFAULT_BUFFER = "auto";

function readStorage() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function initialBuffers(saved) {
  if (saved.buffers && typeof saved.buffers === "object" && Object.keys(saved.buffers).length) return saved.buffers;
  return { [DEFAULT_BUFFER]: languageById.get("python").template };
}

function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds)) return "—";
  return milliseconds < 1000 ? `${milliseconds} ms` : `${(milliseconds / 1000).toFixed(2)} s`;
}

export default function CodeLab({ onToast, role = "Admin", teacher = null, student = null, students = [], teachers = [], auth = null }) {
  const saved = useMemo(readStorage, []);
  const [buffers, setBuffers] = useState(() => initialBuffers(saved));
  const [languageChoice, setLanguageChoice] = useState(saved.languageChoice || DEFAULT_BUFFER);
  const [stdin, setStdin] = useState(saved.stdin || "");
  const [view, setView] = useState("playground");
  const [notifications, setNotifications] = useState([]);
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [pendingSync, setPendingSync] = useState(() => offlineQueue.all().length);
  const [activeProject, setActiveProject] = useState(null);
  const [activePersonal, setActivePersonal] = useState(null);
  const [workspaceFocusId, setWorkspaceFocusId] = useState("");
  const [saveState, setSaveState] = useState("idle");
  const [submitting, setSubmitting] = useState(false);
  const [queuedSubmission, setQueuedSubmission] = useState(false);
  const [result, setResult] = useState(null);
  const [pdfObjectUrl, setPdfObjectUrl] = useState("");

  useEffect(() => {
    const base64 = result?.pdfBase64;
    if (!base64) {
      setPdfObjectUrl("");
      return undefined;
    }

    let objectUrl = "";
    try {
      const binary = window.atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const pdfBlob = new Blob([bytes], { type: "application/pdf" });
      objectUrl = window.URL.createObjectURL(pdfBlob);
      setPdfObjectUrl(objectUrl);
    } catch (error) {
      console.error("Unable to prepare the PDF preview:", error);
      setPdfObjectUrl("");
    }

    return () => {
      if (objectUrl) window.URL.revokeObjectURL(objectUrl);
    };
  }, [result?.pdfBase64]);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState("");
  const [tab, setTab] = useState("output");
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [catalog, setCatalog] = useState(null);
  const [debug, setDebug] = useState(null);
  const [debugIndex, setDebugIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [copyState, setCopyState] = useState("idle");
  const [showSymbols, setShowSymbols] = useState(false);

  const editorRef = useRef(null);
  const runIdRef = useRef(0);

  const code = buffers[languageChoice] ?? "";
  const detection = useMemo(() => detectLanguage(code), [code]);
  const effectiveId = languageChoice === "auto" ? (detection?.id || "python") : languageChoice;
  const language = languageById.get(effectiveId) || languageById.get("python");
  const autoDetected = languageChoice === "auto" && detection && detection.id === effectiveId;
  const availability = catalog?.find((entry) => entry.id === effectiveId);
  const unavailable = availability && availability.available === false;
  const hint = result ? hintFor(result) : null;
  const diagnostics = result?.diagnostics || [];

  const setCode = useCallback((next) => {
    setBuffers((current) => ({ ...current, [languageChoice]: next }));
  }, [languageChoice]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ buffers, languageChoice, stdin }));
      } catch { /* storage may be full or blocked */ }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [buffers, languageChoice, stdin]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/code/languages")
      .then((response) => response.json())
      .then((payload) => { if (!cancelled) setCatalog(payload.languages || []); })
      .catch(() => { if (!cancelled) setCatalog([]); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!playing || !debug?.steps?.length) return undefined;
    const timer = window.setInterval(() => {
      setDebugIndex((current) => {
        if (current + 1 >= debug.steps.length) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, 550);
    return () => window.clearInterval(timer);
  }, [playing, debug]);

  useEffect(() => {
    const step = debug?.steps?.[debugIndex];
    if (!step) return;
    editorRef.current?.highlightLine(step.line);
  }, [debug, debugIndex]);

  const clearOutput = () => {
    setResult(null);
    setRunError("");
    editorRef.current?.clearMarkers();
  };

  const changeLanguage = (next) => {
    setLanguageChoice(next);
    setBuffers((current) => {
      if (current[next] !== undefined) return current;
      const carry = detection?.id === next ? current[languageChoice] : "";
      return { ...current, [next]: carry?.trim() ? carry : languageById.get(next)?.template || "" };
    });
    clearOutput();
    setDebug(null);
  };

  const resetTemplate = () => {
    setCode(languageById.get(effectiveId)?.template || "");
    clearOutput();
    setDebug(null);
    onToast?.(`${language.label} template restored.`);
  };

  const run = async () => {
    if (!code.trim()) {
      onToast?.("Write some code first.");
      return;
    }
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    setRunning(true);
    setRunError("");
    setDebug(null);
    setPlaying(false);
    editorRef.current?.clearHighlight();
    try {
      const response = await fetch("/api/code/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: effectiveId, code, stdin }),
      });
      const payload = await response.json().catch(() => ({}));
      if (runIdRef.current !== runId) return;
      if (!response.ok) {
        setRunError(payload.error || `The runner returned HTTP ${response.status}.`);
        setResult(null);
        return;
      }
      setResult(payload);
      editorRef.current?.setMarkers(payload.diagnostics || []);
      const hasProblems = (payload.diagnostics || []).length > 0 || Boolean(payload.buildOutput);
      setTab(payload.pdfBase64 ? "preview" : payload.ok ? "output" : hasProblems ? "problems" : "output");
    } catch (error) {
      if (runIdRef.current !== runId) return;
      setRunError(`The code service is unreachable: ${error.message}`);
      setResult(null);
    } finally {
      if (runIdRef.current === runId) setRunning(false);
    }
  };

  const startDebug = async () => {
    if (effectiveId !== "python") {
      onToast?.("Step debugging is available for Python. Other languages still show compiler diagnostics.");
      setTab("debug");
      return;
    }
    setRunning(true);
    setRunError("");
    setDebug(null);
    setPlaying(false);
    try {
      const response = await fetch("/api/code/debug", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setRunError(payload.error || "The debugger could not start.");
        return;
      }
      if (payload.error && !payload.steps?.length) {
        setDebug({ steps: [], status: "error", error: payload.error, output: payload.raw || "" });
        setTab("debug");
        return;
      }
      setDebug(payload);
      setDebugIndex(0);
      setTab("debug");
      setPlaying(false);
    } catch (error) {
      setRunError(`The debugger is unreachable: ${error.message}`);
    } finally {
      setRunning(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 1600);
    } catch {
      onToast?.("Clipboard access is blocked in this browser.");
    }
  };

  const insertSymbol = (symbol) => {
    editorRef.current?.insertAtCursor(symbol);
  };


  useEffect(() => {
    const handler = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        if (!running) run();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const api = useMemo(() => createProjectsApi({ role, teacher, student, auth }), [role, teacher, student, auth]);
  const canUseProjects = Boolean((role === "Teacher" && teacher) || (role === "Student" && student));
  const viewerId = role === "Teacher" ? teacher?.id : student?.id;
  const draftLanguage = languageChoice === "auto" ? (detection?.id || "python") : languageChoice;
  const unreadCount = notifications.filter((entry) => !entry.read).length;

  const refreshNotifications = useCallback(async () => {
    if (!canUseProjects || !viewerId) return;
    try {
      const payload = await api.notifications();
      const list = payload.notifications || [];
      setNotifications(list);
      cacheNotifications(role, viewerId, list);
    } catch {
      const cached = cachedNotifications(role, viewerId);
      if (cached?.notifications) setNotifications(cached.notifications);
    }
  }, [api, canUseProjects, role, viewerId]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  useEffect(() => {
    if (!canUseProjects) return undefined;
    const timer = window.setInterval(refreshNotifications, 60_000);
    return () => window.clearInterval(timer);
  }, [canUseProjects, refreshNotifications]);

  const flushQueue = useCallback(async () => {
    const items = offlineQueue.all();
    if (!items.length) return;
    const remaining = [];
    let synced = 0;
    for (const item of items) {
      try {
        if (item.kind === "submission") await api.submit(item.projectId, item.body);
        else if (item.kind === "workspace") await api.workspace.update(item.projectId, item.body);
        else await api.saveDraft(item.projectId, item.body);
        synced += 1;
      } catch {
        remaining.push(item);
      }
    }
    offlineQueue.replace(remaining);
    setPendingSync(remaining.length);
    if (synced) {
      setQueuedSubmission(false);
      onToast?.(`Synced ${synced} saved item${synced === 1 ? "" : "s"} with the server.`);
      refreshNotifications();
    }
  }, [api, onToast, refreshNotifications]);

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      flushQueue();
    };
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [flushQueue]);

  useEffect(() => {
    if (navigator.onLine && offlineQueue.all().length) flushQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draftTimer = useRef(0);
  const activeProjectId = activeProject?.id || "";
  useEffect(() => {
    if (!activeProjectId || role !== "Student") return undefined;
    projectDrafts.save(activeProjectId, code, draftLanguage);
    if (!online) {
      const items = offlineQueue.all().filter((item) => !(item.kind === "draft" && item.projectId === activeProjectId));
      items.push({ kind: "draft", projectId: activeProjectId, body: { code, language: draftLanguage }, queuedAt: new Date().toISOString() });
      offlineQueue.replace(items);
      setPendingSync(items.length);
      setSaveState("offline");
      return undefined;
    }
    setSaveState("saved-locally");
    window.clearTimeout(draftTimer.current);
    draftTimer.current = window.setTimeout(async () => {
      setSaveState("saving");
      try {
        await api.saveDraft(activeProjectId, { code, language: draftLanguage });
        setSaveState("saved");
      } catch {
        setSaveState("offline");
      }
    }, 1500);
    return () => window.clearTimeout(draftTimer.current);
  }, [code, activeProjectId, draftLanguage, online, api, role]);

  const personalId = activePersonal?.id || "";
  useEffect(() => {
    if (!personalId) return undefined;
    if (!online) {
      const items = offlineQueue.all().filter((item) => !(item.kind === "workspace" && item.projectId === personalId));
      items.push({ kind: "workspace", projectId: personalId, body: { code, language: draftLanguage }, queuedAt: new Date().toISOString() });
      offlineQueue.replace(items);
      setPendingSync(items.length);
      setSaveState("offline");
      return undefined;
    }
    setSaveState("saved-locally");
    const timer = window.setTimeout(async () => {
      setSaveState("saving");
      try {
        await api.workspace.update(personalId, { code, language: draftLanguage });
        setSaveState("saved");
      } catch {
        setSaveState("offline");
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [code, personalId, draftLanguage, online, api]);

  useEffect(() => {
    if (!personalId || !result || !online) return;
    api.workspace.update(personalId, {
      output: { ...result, ranAt: new Date().toISOString() },
    }).catch(() => {});
  }, [personalId, result, online, api]);

  const startPersonalProject = (project) => {
    const targetLanguage = project.language || effectiveId;
    const starter = project.code?.trim() ? project.code : (languageById.get(targetLanguage)?.template ?? "");
    setBuffers((current) => ({ ...current, [targetLanguage]: starter }));
    setLanguageChoice(targetLanguage);
    setActivePersonal({ ...project });
    setActiveProject(null);
    setView("playground");
    setResult(project.output || null);
    setDebug(null);
    setSaveState("saved");
    editorRef.current?.clearMarkers();
    onToast?.(`${project.title} is open in the compiler. Changes save automatically.`);
  };

  const startProject = (project) => {
    const stored = projectDrafts.load(project.id);
    const draft = stored || (project.myDraft ? { code: project.myDraft.code, language: project.myDraft.language } : null);
    const targetLanguage = draft?.language || project.language;
    const starter = draft?.code
      ?? (project.starterCode?.trim() ? project.starterCode : languageById.get(targetLanguage)?.template)
      ?? "";
    setBuffers((current) => ({ ...current, [targetLanguage]: starter }));
    setLanguageChoice(targetLanguage);
    setActiveProject(project);
    setActivePersonal(null);
    setView("playground");
    setResult(null);
    setDebug(null);
    editorRef.current?.clearMarkers();
    onToast?.(draft ? `Restored your saved work on ${project.title}.` : `${project.title} is ready in the compiler.`);
  };

  const submitActiveProject = async () => {
    if (!activeProject) return;
    const body = { code, language: draftLanguage, notes: "" };
    if (!online) {
      const items = offlineQueue.all();
      items.push({ kind: "submission", projectId: activeProject.id, body, queuedAt: new Date().toISOString() });
      offlineQueue.replace(items);
      setPendingSync(items.length);
      setQueuedSubmission(true);
      onToast?.("You are offline. This submission is stored on your device and sent when you reconnect.");
      return;
    }
    setSubmitting(true);
    try {
      const submission = await api.submit(activeProject.id, body);
      onToast?.(`${activeProject.title} submitted to ${activeProject.teacherName} (submission ${submission.version}).`);
      setActiveProject((current) => (current ? { ...current, mySubmission: submission, myStatus: "submitted" } : current));
      setSaveState("saved");
      refreshNotifications();
    } catch (requestError) {
      onToast?.(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!activeProject || pendingSync > 0) return undefined;
    let cancelled = false;
    api.get(activeProject.id)
      .then((fresh) => {
        if (cancelled) return;
        setActiveProject((current) => (current && current.id === fresh.id
          ? { ...current, mySubmission: fresh.mySubmission, myStatus: fresh.myStatus }
          : current));
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSync, activeProject?.id]);

  const markNotificationsRead = async (ids) => {
    setNotifications((current) => current.map((entry) => (ids.includes(entry.id) ? { ...entry, read: true } : entry)));
    try {
      await api.markRead(ids);
    } catch {
      // The next poll re-reads the server state.
    }
  };

  useEffect(() => {
    if (view !== "projects" || role !== "Teacher") return;
    const unread = notifications.filter((entry) => !entry.read).map((entry) => entry.id);
    if (unread.length) markNotificationsRead(unread);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, role, notifications]);

  const reportFor = (work) => buildReportModel({
    title: work.title,
    description: work.description || work.theme || "",
    language: effectiveId,
    author: role === "Teacher" ? teacher?.name : student?.name,
    role,
    code,
    output: result,
    createdAt: work.createdAt,
    projectId: work.id,
  });

  const saveLabels = {
    idle: "Not saved yet",
    "saved-locally": "Saved on this device",
    saving: "Saving to server…",
    saved: "All changes saved",
    offline: "Offline · saved on this device",
  };

  const hintCard = hint ? (
    <div className="cl-hint-card">
      <span className="cl-hint-icon"><Lightbulb size={15} /></span>
      <div>
        <strong>{hint.title}</strong>
        <p>{hint.advice}</p>
      </div>
    </div>
  ) : null;

  const currentStep = debug?.steps?.[debugIndex];
  const outputText = result?.stdout || "";
  const errorText = result?.stderr || "";
  const buildText = result?.buildOutput || "";

  return (
    <div className="cl-page">
      <div className="page-heading cl-heading">
        <div>
          <span className="eyebrow">LEARNING LAB</span>
          <h1>Param Coder</h1>
          <p>Write, run, and debug code across 20 languages.</p>
        </div>
        <div className="cl-heading-badges">
          <span className="cl-chip"><Cpu size={13} /> Runs on this server</span>
          <span className="cl-chip"><Sparkles size={13} /> Auto language detection</span>
        </div>
      </div>

      {canUseProjects && (
        <div className="cl-modebar">
          <div className="cl-segmented">
            <button type="button" className={view === "playground" ? "is-active" : ""} onClick={() => setView("playground")}>
              <Code2 size={14} /> Playground
            </button>
            <button type="button" className={view === "projects" ? "is-active" : ""} onClick={() => setView("projects")}>
              <FolderKanban size={14} /> {role === "Teacher" ? "Class projects" : "Assigned"}
              {unreadCount > 0 && <span className="cl-count">{unreadCount}</span>}
            </button>
            <button type="button" className={view === "workspace" ? "is-active" : ""} onClick={() => setView("workspace")}>
              <FolderPlus size={14} /> My projects
            </button>
          </div>
          <div className="cl-modebar-side">
            {!online && <span className="cl-offline-chip"><WifiOff size={13} /> Offline</span>}
            {pendingSync > 0 && (
              <button type="button" className="cl-btn cl-btn-ghost cl-btn-sm" onClick={flushQueue}>
                <RefreshCw size={13} /> Sync {pendingSync}
              </button>
            )}
          </div>
        </div>
      )}

      {view === "workspace" && canUseProjects ? (
        <WorkspaceProjects
          api={api}
          role={role}
          teacher={teacher}
          student={student}
          teachers={teachers}
          students={students}
          onOpenProject={startPersonalProject}
          onToast={onToast}
          focusProjectId={workspaceFocusId}
          onFocusConsumed={() => setWorkspaceFocusId("")}
        />
      ) : view === "projects" && canUseProjects ? (
        role === "Teacher" ? (
          <TeacherProjects api={api} teacher={teacher} students={students} onToast={onToast} />
        ) : (
          <StudentProjects
            api={api}
            student={student}
            notifications={notifications}
            onReadNotifications={markNotificationsRead}
            onStartProject={startProject}
            onToast={onToast}
            online={online}
            onRefreshNotifications={refreshNotifications}
          />
        )
      ) : (
      <>
      <section className="cl-workbench">
        <div className="cl-toolbar">
          <div className="cl-toolbar-group">
            <label className="cl-language-select">
              <span className="cl-select-label">Language</span>
              <select className="cl-select" value={languageChoice} onChange={(event) => changeLanguage(event.target.value)}>
                <option value="auto">Auto-detect{detection ? ` (${languageById.get(detection.id)?.label})` : ""}</option>
                {LANGUAGES.map((entry) => (
                  <option key={entry.id} value={entry.id}>{entry.label}</option>
                ))}
              </select>
            </label>
            {autoDetected && (
              <span className="cl-detected" title={`Detected from the code you typed`}>
                <Wand2 size={13} /> Detected {language.label} · {detection.confidence}%
              </span>
            )}
            {unavailable && <span className="cl-warn-chip"><AlertTriangle size={13} /> Toolchain not installed</span>}
          </div>

          <div className="cl-toolbar-group">
            <button type="button" className="cl-btn cl-btn-primary" onClick={run} disabled={running}>
              {running ? <Loader2 size={15} className="cl-spin" /> : <Play size={15} />}
              {running ? "Running" : "Run"}
              <kbd className="cl-kbd">⌘↵</kbd>
            </button>
            <button type="button" className="cl-btn" onClick={startDebug} disabled={running} title="Step through the program">
              <Bug size={15} /> Debug
            </button>
            <button type="button" className="cl-btn cl-btn-ghost" onClick={() => setTab("input")}>
              <SquareTerminal size={15} /> Input{stdin ? " •" : ""}
            </button>
            <button type="button" className="cl-btn cl-btn-ghost" onClick={resetTemplate} title="Restore the starter template">
              <RotateCcw size={15} />
            </button>
            <button type="button" className="cl-btn cl-btn-ghost" onClick={copyCode} title="Copy code">
              {copyState === "copied" ? <Check size={15} /> : <Copy size={15} />}
            </button>
          </div>
        </div>

        {activeProject && (
          <div className="cl-project-banner">
            <div className="cl-project-banner-main">
              <span className="cl-eyebrow">Project</span>
              <strong>{activeProject.title}</strong>
              <span className="cl-muted">{activeProject.theme || "Assignment"} · due {formatWhen(activeProject.deadline)}</span>
            </div>
            {queuedSubmission && <span className="cl-queued-chip">Submission queued</span>}
            {activeProject.mySubmission && (
              <span className="cl-submitted-chip">Submitted v{activeProject.mySubmission.version}</span>
            )}
            <span className={`cl-save-state cl-save-${saveState}`}>{saveLabels[saveState]}</span>
            <button type="button" className="cl-btn cl-btn-primary cl-btn-sm" onClick={submitActiveProject} disabled={submitting}>
              {submitting ? <Loader2 size={14} className="cl-spin" /> : <Send size={14} />} Submit project
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-btn-sm"
              onClick={() => downloadProjectPdf(reportFor(activeProject)).catch((error) => onToast?.(error.message))}
              title="Download a PDF with the source code and output"
            >
              <FileDown size={14} /> PDF
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-btn-sm"
              onClick={() => printProjectPdf(reportFor(activeProject)).catch((error) => onToast?.(error.message))}
              title="Print the project report"
            >
              <Printer size={14} /> Print
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-btn-sm"
              onClick={() => { setActiveProject(null); setSaveState("idle"); }}
            >
              <X size={14} /> Exit
            </button>
          </div>
        )}

        {activePersonal && (
          <div className="cl-project-banner">
            <div className="cl-project-banner-main">
              <span className="cl-eyebrow">My project</span>
              <strong>{activePersonal.title}</strong>
              <span className="cl-muted">
                {activePersonal.description || "Independent work"} · saves automatically
              </span>
            </div>
            <span className={`cl-save-state cl-save-${saveState}`}>{saveLabels[saveState]}</span>
            {role === "Student" && (
              <button
                type="button"
                className="cl-btn cl-btn-primary cl-btn-sm"
                onClick={() => { setWorkspaceFocusId(activePersonal.id); setView("workspace"); }}
              >
                <Send size={14} /> Submit for review
              </button>
            )}
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-btn-sm"
              onClick={() => downloadProjectPdf(reportFor(activePersonal)).catch((error) => onToast?.(error.message))}
              title="Download a PDF with the source code and output"
            >
              <FileDown size={14} /> PDF
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-btn-sm"
              onClick={() => printProjectPdf(reportFor(activePersonal)).catch((error) => onToast?.(error.message))}
              title="Print the project report"
            >
              <Printer size={14} /> Print
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-btn-sm"
              onClick={() => { setActivePersonal(null); setSaveState("idle"); }}
            >
              <X size={14} /> Exit
            </button>
          </div>
        )}

        <div className="cl-grid">
          <div className="cl-editor-panel">
            <div className="cl-panel-head">
              <div className="cl-file">
                <span className="cl-file-dot" />
                <strong>{language.file}</strong>
                <span className="cl-muted">{language.label} · {language.version}</span>
              </div>
              <div className="cl-panel-head-actions">
                <button type="button" className="cl-link" onClick={() => setShowSymbols((current) => !current)}>
                  Symbols <ChevronDown size={13} className={showSymbols ? "cl-rotated" : ""} />
                </button>
              </div>
            </div>
            {showSymbols && (
              <div className="cl-symbols">
                {SYMBOLS.map((symbol) => (
                  <button type="button" key={symbol} className="cl-symbol" onClick={() => insertSymbol(symbol)}>{symbol}</button>
                ))}
              </div>
            )}
            <CodeEditor
              ref={editorRef}
              value={code}
              language={language.monaco}
              onChange={(value) => { setCode(value); editorRef.current?.clearMarkers(); }}
              onCursor={setCursor}
            />
            <div className="cl-statusbar">
              <span>{language.label}</span>
              <span>Ln {cursor.line}, Col {cursor.column}</span>
              <span>{code.split("\n").length} lines</span>
              {result && <span className={`cl-status-${result.ok ? "ok" : "bad"}`}>{result.ok ? "Finished" : "Stopped"} in {formatDuration(result.durationMs)}</span>}
            </div>
          </div>

          <div className="cl-console-panel">
            <div className="cl-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === "output"} className={tab === "output" ? "cl-tab cl-tab-active" : "cl-tab"} onClick={() => setTab("output")}>
                <CirclePlay size={14} /> Output
                {(outputText || errorText) && <i className="cl-tab-dot" />}
              </button>
              {languageChoice === "latex" && (
                <button type="button" role="tab" aria-selected={tab === "preview"} className={tab === "preview" ? "cl-tab cl-tab-active" : "cl-tab"} onClick={() => setTab("preview")}>
                  <FileDown size={14} /> PDF Preview
                </button>
              )}
              <button type="button" role="tab" aria-selected={tab === "problems"} className={tab === "problems" ? "cl-tab cl-tab-active" : "cl-tab"} onClick={() => setTab("problems")}>
                <AlertTriangle size={14} /> Problems
                {diagnostics.length > 0 && <span className="cl-tab-count">{diagnostics.length}</span>}
              </button>
              <button type="button" role="tab" aria-selected={tab === "debug"} className={tab === "debug" ? "cl-tab cl-tab-active" : "cl-tab"} onClick={() => setTab("debug")}>
                <Bug size={14} /> Debug
              </button>
              <button type="button" role="tab" aria-selected={tab === "input"} className={tab === "input" ? "cl-tab cl-tab-active" : "cl-tab"} onClick={() => setTab("input")}>
                <CornerDownLeft size={14} /> Input
              </button>
            </div>

            {result && (
              <div className="cl-run-summary cl-run-summary-bar">
                <span className={`cl-pill ${result.ok ? "cl-pill-ok" : "cl-pill-bad"}`}>
                  {result.ok ? <Check size={12} /> : <X size={12} />} exit {result.exitCode ?? "—"}
                </span>
                <span className="cl-pill"><Gauge size={12} /> {formatDuration(result.durationMs)}</span>
                <span className="cl-pill"><Cpu size={12} /> {language.label}</span>
                {result.timedOut && <span className="cl-pill cl-pill-bad">timed out</span>}
                {diagnostics.length > 0 && (
                  <button type="button" className="cl-link cl-run-summary-link" onClick={() => setTab("problems")}>
                    <AlertTriangle size={12} /> {diagnostics.length} problem{diagnostics.length === 1 ? "" : "s"}
                  </button>
                )}
              </div>
            )}

            <div className="cl-console-body">
              {runError && (
                <div className="cl-alert cl-alert-error"><AlertTriangle size={15} /><span>{runError}</span></div>
              )}

              {tab === "output" && (
                <div className="cl-output">
                  {!result && !runError && (
                    <div className="cl-empty">
                      <CirclePlay size={22} />
                      <strong>Ready to run</strong>
                      <p>Press Run or ⌘/Ctrl + Enter. Standard output, errors, and timings appear here.</p>
                    </div>
                  )}
                  {result && (
                    <>
                      {buildText && <pre className="cl-stream cl-stream-build">{buildText}</pre>}
                      {outputText && <pre className="cl-stream">{outputText}</pre>}
                      {errorText && <pre className="cl-stream cl-stream-error">{errorText}</pre>}
                      {errorText && hintCard}
                      {!outputText && !errorText && !buildText && (
                        <p className="cl-muted cl-pad">The program finished without printing anything.</p>
                      )}
                    </>
                  )}
                </div>
              )}

              {tab === "preview" && (
                <div className="cl-pdf-preview">
                  {result?.pdfBase64 ? (
                    <>
                      <div className="cl-pdf-toolbar">
                        <strong title={result.pdfFileName || "main.pdf"}>{result.pdfFileName || "main.pdf"}</strong>
                        {pdfObjectUrl ? (
                          <div className="cl-pdf-actions">
                            <a
                              className="cl-pdf-download"
                              href={pdfObjectUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Open PDF in a new tab"
                            >
                              <FileDown size={14} /> Open PDF
                            </a>
                            <a
                              className="cl-pdf-download"
                              href={pdfObjectUrl}
                              download={result.pdfFileName || "main.pdf"}
                            >
                              <FileDown size={14} /> Download
                            </a>
                          </div>
                        ) : <span className="cl-pdf-preparing">Preparing PDF…</span>}
                      </div>
                      {pdfObjectUrl ? (
                        <iframe
                          title="LaTeX PDF Preview"
                          src={pdfObjectUrl}
                          loading="lazy"
                          allow="fullscreen"
                        />
                      ) : (
                        <div className="cl-empty"><strong>Preparing PDF preview…</strong></div>
                      )}
                    </>
                  ) : (
                    <div className="cl-empty">
                      <FileDown size={22} />
                      <strong>PDF not available</strong>
                      <p>Run the LaTeX document to generate its PDF.</p>
                    </div>
                  )}
                </div>
              )}
              {tab === "problems" && (
                <div className="cl-problems">
                  {!diagnostics.length && !buildText && (
                    <div className="cl-empty">
                      <ClipboardCheck size={22} />
                      <strong>No problems reported</strong>
                      <p>Compiler diagnostics and runtime errors are listed here with their line numbers.</p>
                    </div>
                  )}
                  {hintCard}
                  {diagnostics.length > 0 && (
                    <ul className="cl-diagnostic-list">
                      {diagnostics.map((diagnostic, index) => (
                        <li key={`${diagnostic.line}-${index}`}>
                          <button type="button" onClick={() => editorRef.current?.revealLine(diagnostic.line)}>
                            <span className={`cl-diagnostic-level cl-level-${diagnostic.severity}`}>
                              {diagnostic.severity === 2 ? "warning" : "error"}
                            </span>
                            <span className="cl-diagnostic-line">line {diagnostic.line}</span>
                            <span className="cl-diagnostic-message">{diagnostic.message}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {buildText && (
                    <pre className="cl-stream cl-stream-build">{buildText}</pre>
                  )}
                  {errorText && (
                    <pre className="cl-stream cl-stream-error">{errorText}</pre>
                  )}
                </div>
              )}

              {tab === "debug" && (
                <div className="cl-debug">
                  {!debug && (
                    <div className="cl-empty">
                      <Bug size={22} />
                      <strong>Step through Python</strong>
                      <p>Press Debug to record every executed line with its variables, then step forwards and backwards.</p>
                    </div>
                  )}
                  {debug && !debug.steps?.length && (
                    <div className="cl-alert cl-alert-error">
                      <AlertTriangle size={15} />
                      <span>{debug.error?.message || "This program could not be traced."}</span>
                    </div>
                  )}
                  {debug?.steps?.length > 0 && (
                    <>
                      <div className="cl-debug-controls">
                        <button type="button" className="cl-tool" onClick={() => { setPlaying(false); setDebugIndex((index) => Math.max(0, index - 1)); }} disabled={debugIndex === 0}>
                          <ChevronLeft size={15} />
                        </button>
                        <button type="button" className="cl-tool" onClick={() => setPlaying((value) => !value)}>
                          {playing ? <Pause size={15} /> : <StepForward size={15} />}
                        </button>
                        <button type="button" className="cl-tool" onClick={() => { setPlaying(false); setDebugIndex((index) => Math.min(debug.steps.length - 1, index + 1)); }} disabled={debugIndex >= debug.steps.length - 1}>
                          <ChevronRight size={15} />
                        </button>
                        <span className="cl-debug-counter">Step {debugIndex + 1} / {debug.steps.length}</span>
                        <span className="cl-pill">line {currentStep?.line}</span>
                        {debug.error && <span className="cl-pill cl-pill-bad">{debug.error.type}: {debug.error.message}</span>}
                      </div>
                      <div className="cl-debug-grid">
                        <div>
                          <h4>Variables</h4>
                          <table className="cl-vars">
                            <tbody>
                              {Object.entries(currentStep?.locals || {}).map(([name, value]) => (
                                <tr key={name}>
                                  <td>{name}</td>
                                  <td><code>{value}</code></td>
                                </tr>
                              ))}
                              {!Object.keys(currentStep?.locals || {}).length && (
                                <tr><td colSpan={2} className="cl-muted">No variables in scope yet.</td></tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                        <div>
                          <h4>Output so far</h4>
                          <pre className="cl-stream cl-stream-sm">{currentStep?.stdout || "—"}</pre>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {tab === "input" && (
                <div className="cl-input-tab">
                  <p className="cl-muted">Standard input is fed to the program exactly as typed.</p>
                  <textarea
                    className="cl-textarea"
                    value={stdin}
                    onChange={(event) => setStdin(event.target.value)}
                    placeholder={"One value per line, for example:\n42\nAarav"}
                    spellCheck={false}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      </>
      )}
    </div>
  );
}
