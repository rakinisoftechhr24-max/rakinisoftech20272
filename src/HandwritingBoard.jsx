import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  Eraser,
  ImagePlus,
  Keyboard,
  Loader2,
  PenLine,
  RotateCcw,
  ScanLine,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import { prepareEngine, recognizeImage, recognizeInk } from "./handwriting/engine.js";
import { strokeBounds } from "./handwriting/preprocess.js";
import { SYMBOL_PALETTE, linesToCode, normalizeSymbols, suggestKeywords } from "./handwriting/codeAssist.js";

const INK = "#0f172a";
const BOARD = { width: 1000, height: 430 };
const READ_DELAY_MS = 1000;

function drawPaper(context, width, height, guide) {
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  if (guide === "blank") return;
  context.save();
  context.strokeStyle = guide === "grid" ? "#e8ecf6" : "#e6ebf7";
  context.lineWidth = 1;
  const step = guide === "grid" ? 32 : 44;
  if (guide === "grid") {
    for (let x = step; x < width; x += step) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, height);
      context.stroke();
    }
  }
  for (let y = step; y < height; y += step) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  context.restore();
}

function drawStrokes(context, strokes, width, height) {
  context.strokeStyle = INK;
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const stroke of strokes) {
    const points = stroke.points;
    if (!points.length) continue;
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const point = points[index];
      context.lineWidth = stroke.size * (0.6 + point.pressure * 0.75);
      context.beginPath();
      context.moveTo(previous.x * width, previous.y * height);
      context.lineTo(point.x * width, point.y * height);
      context.stroke();
    }
    if (points.length === 1) {
      const point = points[0];
      context.fillStyle = INK;
      context.beginPath();
      context.arc(point.x * width, point.y * height, stroke.size * 0.5, 0, Math.PI * 2);
      context.fill();
    }
  }
}

function confidenceTone(value) {
  if (value >= 82) return "good";
  if (value >= 62) return "fair";
  return "low";
}

export default function HandwritingBoard({ language, languageLabel, onSync, onToast }) {
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const typeRef = useRef(null);
  const activeStroke = useRef(null);
  const frame = useRef(0);
  const busy = useRef(false);
  const pending = useRef(false);
  const mounted = useRef(true);
  const autoInsertRef = useRef(true);

  const [strokes, setStrokes] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [tool, setTool] = useState("pen");
  const [penSize, setPenSize] = useState(3);
  const [guide, setGuide] = useState("ruled");
  const [mode, setMode] = useState("ink");
  const [autoRead, setAutoRead] = useState(true);
  const [autoInsert, setAutoInsert] = useState(true);
  const [insertMode, setInsertMode] = useState("append");
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState("idle");
  const [progress, setProgress] = useState(0);
  const [confidence, setConfidence] = useState(0);
  const [lines, setLines] = useState([]);
  const [error, setError] = useState("");
  const [engineState, setEngineState] = useState("loading");
  const [lastReadAt, setLastReadAt] = useState(null);

  autoInsertRef.current = autoInsert;

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const cssWidth = canvas.clientWidth || BOARD.width;
    const cssHeight = canvas.clientHeight || BOARD.height;
    if (canvas.width !== Math.round(cssWidth * ratio) || canvas.height !== Math.round(cssHeight * ratio)) {
      canvas.width = Math.round(cssWidth * ratio);
      canvas.height = Math.round(cssHeight * ratio);
    }
    const context = canvas.getContext("2d");
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawPaper(context, cssWidth, cssHeight, guide);
    drawStrokes(context, strokes, cssWidth, cssHeight);
  }, [guide, strokes]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      prepareEngine().then((ok) => setEngineState(ok ? "ready" : "unavailable"));
    }, { rootMargin: "200px" });
    if (canvasRef.current) observer.observe(canvasRef.current);
    return () => observer.disconnect();
  }, []);

  const insertIntoEditor = useCallback((sourceLines, { silent = false } = {}) => {
    if (!mounted.current) return;
    const text = linesToCode(sourceLines);
    if (!text.trim()) {
      if (!silent) onToast?.("Write something on the board first.");
      return;
    }
    onSync?.({ text, mode: insertMode });
    if (!silent) onToast?.(`Inserted ${sourceLines.length} line${sourceLines.length === 1 ? "" : "s"} into the editor.`);
  }, [insertMode, onSync, onToast]);

  const runRecognition = useCallback(async ({ auto = false } = {}) => {
    if (mode !== "ink") return;
    if (!strokes.length) {
      setLines([]);
      setConfidence(0);
      setStatus("idle");
      return;
    }
    if (busy.current) {
      pending.current = true;
      return;
    }
    busy.current = true;
    setStatus("reading");
    setProgress(0);
    setError("");

    const result = await recognizeInk(strokes, {
      onProgress: ({ progress: value }) => setProgress(value),
    });
    busy.current = false;
    if (!mounted.current) return;

    if (result.error) {
      setStatus("error");
      setError(result.error);
      return;
    }

    const next = (result.lines || []).map((line, index) => ({
      id: `line-${index}`,
      text: `${" ".repeat(line.indent || 0)}${normalizeSymbols(line.text)}`,
      confidence: line.confidence,
    }));
    setLines(next);
    setConfidence(result.confidence);
    setStatus("ready");
    setLastReadAt(new Date());
    if (result.empty) {
      onToast?.("Nothing readable yet — write larger letters with clear gaps between words.");
    }

    if (auto && autoInsertRef.current && result.confidence >= 70) {
      insertIntoEditor(next, { silent: true });
    }
    if (pending.current) {
      pending.current = false;
      runRecognition({ auto });
    }
  }, [insertIntoEditor, mode, strokes]);

  useEffect(() => {
    if (!autoRead || mode !== "ink" || !strokes.length) return undefined;
    const timer = window.setTimeout(() => runRecognition({ auto: true }), READ_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoRead, mode, runRecognition, strokes]);

  const pointFromEvent = (event, canvas) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
      pressure: event.pointerType === "pen" ? Math.max(0.15, event.pressure || 0.5) : 0.55,
    };
  };

  const eraseAt = (point) => {
    const radius = Math.max(0.012, (penSize * 3) / 1000);
    setStrokes((current) => current.filter((stroke) => {
      const box = strokeBounds(stroke);
      const dx = Math.max(box.x0 - point.x, 0, point.x - box.x1);
      const dy = Math.max(box.y0 - point.y, 0, point.y - box.y1);
      return Math.hypot(dx, dy) > radius;
    }));
  };

  const handlePointerDown = (event) => {
    const canvas = canvasRef.current;
    if (!canvas || event.button > 0) return;
    canvas.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event, canvas);
    if (tool === "eraser") {
      eraseAt(point);
      return;
    }
    activeStroke.current = { size: penSize, points: [point] };
  };

  const handlePointerMove = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (tool === "eraser") {
      if (event.buttons) eraseAt(pointFromEvent(event, canvas));
      return;
    }
    const stroke = activeStroke.current;
    if (!stroke) return;
    const events = typeof event.nativeEvent.getCoalescedEvents === "function"
      ? event.nativeEvent.getCoalescedEvents()
      : [event.nativeEvent];
    for (const raw of events) {
      stroke.points.push(pointFromEvent(raw, canvas));
    }
    if (!frame.current) {
      frame.current = window.requestAnimationFrame(() => {
        frame.current = 0;
        const context = canvas.getContext("2d");
        const ratio = window.devicePixelRatio || 1;
        const cssWidth = canvas.clientWidth || BOARD.width;
        const cssHeight = canvas.clientHeight || BOARD.height;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        drawStrokes(context, [stroke], cssWidth, cssHeight);
      });
    }
  };

  const finishStroke = () => {
    const stroke = activeStroke.current;
    activeStroke.current = null;
    if (!stroke) return;
    if (stroke.points.length === 1) stroke.points.push({ ...stroke.points[0], x: stroke.points[0].x + 0.0005 });
    setStrokes((current) => [...current, { ...stroke, points: [...stroke.points] }]);
    setRedoStack([]);
  };

  const undo = () => {
    setStrokes((current) => {
      if (!current.length) return current;
      setRedoStack((stack) => [...stack, current[current.length - 1]]);
      return current.slice(0, -1);
    });
  };

  const redo = () => {
    setRedoStack((stack) => {
      if (!stack.length) return stack;
      const stroke = stack[stack.length - 1];
      setStrokes((current) => [...current, stroke]);
      return stack.slice(0, -1);
    });
  };

  const clearBoard = () => {
    setStrokes([]);
    setRedoStack([]);
    setLines([]);
    setConfidence(0);
    setStatus("idle");
    setError("");
  };

  const updateLine = (id, text) => {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, text } : line)));
  };

  const applySuggestion = (from, to) => {
    const pattern = new RegExp(`\\b${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    setLines((current) => current.map((line) => ({ ...line, text: line.text.replace(pattern, to) })));
  };

  const handleImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setStatus("reading");
    setProgress(0);
    setError("");
    const image = await new Promise((resolve) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => resolve(null);
      element.src = URL.createObjectURL(file);
    });
    if (!image) {
      setStatus("error");
      setError("That file could not be opened as an image.");
      return;
    }
    const scale = image.width < 1400 ? 2 : 1;
    const canvas = document.createElement("canvas");
    canvas.width = image.width * scale;
    canvas.height = image.height * scale;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(image.src);

    const result = await recognizeImage(canvas, { onProgress: ({ progress: value }) => setProgress(value) });
    if (!result.ok) {
      setStatus("error");
      setError(result.error || "No readable text in that image.");
      return;
    }
    setLines(result.lines.map((line, index) => ({
      id: `image-${index}`,
      text: normalizeSymbols(line.text),
      confidence: line.confidence,
    })));
    setConfidence(result.confidence);
    setStatus("ready");
    setLastReadAt(new Date());
    onToast?.("Read the image. Check the words, then insert them into the editor.");
  };

  const copyRecognised = async () => {
    const text = linesToCode(lines);
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      onToast?.("Recognised code copied.");
    } catch {
      onToast?.("Clipboard access is blocked in this browser.");
    }
  };

  const typeIntoEditor = () => {
    if (!typed.trim()) {
      onToast?.("Type some code first.");
      return;
    }
    onSync?.({ text: typed, mode: insertMode });
    onToast?.("Typed code inserted into the editor.");
  };

  const suggestions = suggestKeywords(linesToCode(lines), language);
  const recognised = linesToCode(lines);
  const statusLabel = status === "reading"
    ? `Reading your writing${progress ? ` · ${Math.round(progress * 100)}%` : ""}`
    : status === "ready"
      ? `Recognised ${lines.length} line${lines.length === 1 ? "" : "s"} · ${confidence}% confident`
      : status === "error" ? "Recognition needs attention" : "Write on the board to begin";

  return (
    <section className={`cl-board${tool === "eraser" ? " cl-eraser-mode" : ""}`}>
      <header className="cl-board-head">
        <div className="cl-board-title">
          <span className="cl-board-icon"><PenLine size={16} /></span>
          <div>
            <h3>Handwriting to code</h3>
            <p>Write with a mouse, finger or stylus — review the words, then send them to the editor.</p>
          </div>
        </div>
        <div className="cl-board-status">
          <span className={`hw-engine${engineState === "ready" ? " is-ready" : ""}${engineState === "unavailable" ? " is-missing" : ""}`}>
            {engineState === "ready" ? <Check size={12} /> : engineState === "unavailable" ? <AlertTriangle size={12} /> : <Sparkles size={12} />}{" "}
            {engineState === "ready" ? "Engine ready" : engineState === "unavailable" ? "OCR assets missing — run npm run setup:ocr" : "Engine warming up"}
          </span>
          <div className="cl-tool-group">
            <button
              type="button"
              className={`cl-tool${mode === "ink" ? " cl-tool-active" : ""}`}
              title="Write with pen, finger or mouse"
              onClick={() => setMode("ink")}
            >
              <PenLine size={15} />
            </button>
            <button
              type="button"
              className={`cl-tool${mode === "type" ? " cl-tool-active" : ""}`}
              title="Type code with the keyboard"
              onClick={() => setMode("type")}
            >
              <Keyboard size={15} />
            </button>
          </div>
        </div>
      </header>

      {mode === "ink" ? (
        <>
          <div className="cl-board-toolbar">
            <div className="cl-tool-group">
              <button type="button" className={`cl-tool${tool === "pen" ? " cl-tool-active" : ""}`} title="Pen" onClick={() => setTool("pen")}>
                <PenLine size={15} />
              </button>
              <button type="button" className={`cl-tool${tool === "eraser" ? " cl-tool-active" : ""}`} title="Eraser" onClick={() => setTool("eraser")}>
                <Eraser size={15} />
              </button>
              <span className="cl-tool-divider" />
              <button type="button" className="cl-tool" title="Undo" onClick={undo} disabled={!strokes.length}>
                <Undo2 size={15} />
              </button>
              <button type="button" className="cl-tool" title="Redo" onClick={redo} disabled={!redoStack.length}>
                <RotateCcw size={15} />
              </button>
              <button type="button" className="cl-tool" title="Clear the board" onClick={clearBoard} disabled={!strokes.length}>
                <Trash2 size={15} />
              </button>
              <span className="cl-tool-divider" />
              {[2, 3, 5].map((size) => (
                <button
                  key={size}
                  type="button"
                  className={`cl-tool cl-tool-dot${penSize === size ? " cl-tool-active" : ""}`}
                  title={`Pen ${size}px`}
                  onClick={() => setPenSize(size)}
                >
                  <i style={{ width: size + 3, height: size + 3 }} />
                </button>
              ))}
              <select className="cl-select cl-select-sm" value={guide} onChange={(event) => setGuide(event.target.value)} aria-label="Paper style">
                <option value="ruled">Ruled</option>
                <option value="grid">Grid</option>
                <option value="blank">Blank</option>
              </select>
            </div>
            <div className="cl-tool-group cl-tool-group-end">
              <label className="cl-switch">
                <input type="checkbox" checked={autoRead} onChange={(event) => setAutoRead(event.target.checked)} />
                Live reading
              </label>
              <label className="cl-switch">
                <input type="checkbox" checked={autoInsert} onChange={(event) => setAutoInsert(event.target.checked)} />
                Auto transfer
              </label>
              <select
                className="cl-select cl-select-sm"
                value={insertMode}
                onChange={(event) => setInsertMode(event.target.value)}
                aria-label="Sync mode"
              >
                <option value="append">Append</option>
                <option value="replace">Replace editor</option>
              </select>
              <button type="button" className="cl-btn cl-btn-ghost cl-btn-sm" onClick={() => fileInputRef.current?.click()}>
                <ImagePlus size={14} /> Image
              </button>
              <button type="button" className="cl-btn cl-btn-ghost cl-btn-sm" onClick={() => runRecognition()} disabled={!strokes.length || status === "reading"}>
                <ScanLine size={14} /> Read now
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handleImage} />
            </div>
          </div>

          <div className="cl-board-canvas-wrap">
            <canvas
              ref={canvasRef}
              className="cl-board-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              onPointerLeave={finishStroke}
            />
            {!strokes.length && (
              <div className="cl-board-hint">
                <Wand2 size={13} /> Write code line by line — for example <code>print(&quot;hello&quot;)</code>
              </div>
            )}
            {status === "reading" && <div className="cl-board-progress" style={{ width: `${Math.max(6, progress * 100)}%` }} />}
          </div>
        </>
      ) : (
        <div className="hw-typing">
          <textarea
            ref={typeRef}
            className="cl-textarea hw-typing-input"
            value={typed}
            spellCheck={false}
            placeholder={'Type code here, then insert it into the editor.\nprint("hello")'}
            onChange={(event) => setTyped(event.target.value)}
          />
          <div className="hw-palette">
            {SYMBOL_PALETTE.map((symbol) => (
              <button
                key={symbol}
                type="button"
                className="hw-palette-key"
                onClick={() => {
                  const element = typeRef.current;
                  if (!element) return;
                  const start = element.selectionStart ?? typed.length;
                  const end = element.selectionEnd ?? typed.length;
                  const next = `${typed.slice(0, start)}${symbol}${typed.slice(end)}`;
                  setTyped(next);
                  requestAnimationFrame(() => {
                    element.focus();
                    element.setSelectionRange(start + symbol.length, start + symbol.length);
                  });
                }}
              >
                {symbol}
              </button>
            ))}
          </div>
          <div className="hw-typing-actions">
            <button type="button" className="cl-btn cl-btn-primary cl-btn-sm" onClick={typeIntoEditor}>
              <ScanLine size={14} /> Insert into editor
            </button>
            <button type="button" className="cl-btn cl-btn-ghost cl-btn-sm" onClick={() => setTyped("")}>
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="hw-review">
        <header className="hw-review-head">
          <div>
            <span className="hw-review-title">Recognised code</span>
            <span className={`hw-confidence hw-confidence-${confidenceTone(confidence)}`}>
              {status === "reading" ? <Loader2 size={11} className="cl-spin" /> : null}
              {statusLabel}
            </span>
          </div>
          <div className="hw-review-actions">
            <button type="button" className="cl-btn cl-btn-primary cl-btn-sm" onClick={() => insertIntoEditor(lines)} disabled={!recognised.trim()}>
              <ScanLine size={14} /> Insert into editor
            </button>
            <button type="button" className="cl-btn cl-btn-ghost cl-btn-sm" onClick={copyRecognised} disabled={!recognised.trim()}>
              <ClipboardCopy size={14} /> Copy
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-btn-sm"
              onClick={() => { setLines([]); setConfidence(0); setStatus("idle"); }}
              disabled={!lines.length}
            >
              <X size={14} /> Clear text
            </button>
          </div>
        </header>

        {error && <p className="hw-error">{error}</p>}

        {!lines.length && !error && (
          <p className="hw-empty">
            Recognised words appear here. Nothing is changed automatically — fix a word before you insert it.
          </p>
        )}

        <div className="hw-lines">
          {lines.map((line, index) => (
            <div key={line.id} className="hw-line">
              <span className="hw-line-no">{index + 1}</span>
              <input
                className="hw-line-input"
                value={line.text}
                spellCheck={false}
                aria-label={`Recognised line ${index + 1}`}
                onChange={(event) => updateLine(line.id, event.target.value)}
              />
              <span className={`hw-line-conf hw-confidence-${confidenceTone(line.confidence)}`}>{line.confidence}%</span>
            </div>
          ))}
        </div>

        {suggestions.length > 0 && (
          <div className="hw-suggestions">
            <span className="hw-suggestions-label"><Sparkles size={12} /> Optional spelling hints</span>
            {suggestions.map((suggestion) => (
              <button
                key={`${suggestion.from}-${suggestion.to}`}
                type="button"
                className="hw-suggestion"
                onClick={() => applySuggestion(suggestion.from, suggestion.to)}
              >
                {suggestion.from} → <strong>{suggestion.to}</strong>
              </button>
            ))}
          </div>
        )}

        <p className="hw-footnote">
          Recognised in {languageLabel} · last read {lastReadAt ? lastReadAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—"} · symbols, brackets and indentation are kept as written
        </p>
      </div>
    </section>
  );
}
