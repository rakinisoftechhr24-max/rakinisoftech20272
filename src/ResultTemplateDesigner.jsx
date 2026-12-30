import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist/build/pdf.mjs";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { AlertTriangle, FileDown, Loader2, MousePointerClick, Save, Trash2, Upload, X } from "lucide-react";
import {
  TEMPLATE_FIELD_GROUPS,
  TEMPLATE_FIELD_LABELS,
  createTemplateResultsPdf,
  downloadBytes,
} from "./resultPdf.js";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const SAMPLE_RESULT = {
  institution: { name: "Riverdale Academy", address: "12 Riverside Avenue · Pune" },
  examName: "Mid-Term Examination",
  className: "Grade 10 · A",
  academicYear: "2026-27",
  studentName: "Aarav Sharma",
  enrollmentNo: "RK20240081",
  hallTicket: "HT-081",
  total: 412,
  maxTotal: 500,
  percentage: 82.4,
  grade: "A+",
  division: "Distinction",
  resultStatus: "PASS",
  backlogSubjects: [],
  subjects: [
    { name: "Mathematics", internal: 22, external: 68, hasPractical: false, practicalInternal: 0, practicalExternal: 0, total: 90, max: 100, passed: true },
    { name: "Science", internal: 20, external: 60, hasPractical: true, practicalInternal: 22, practicalExternal: 20, total: 122, max: 150, passed: true },
    { name: "English", internal: 18, external: 62, hasPractical: false, practicalInternal: 0, practicalExternal: 0, total: 80, max: 100, passed: true },
  ],
};

function markerLabel(key, labels) {
  return (labels[key] || key)
    .replace(/^Table · /, "")
    .replace(/ column$/, "");
}

function dataUrlBytes(dataUrl) {
  const base64 = String(dataUrl).split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The template could not be read."));
    reader.readAsDataURL(file);
  });
}

export default function ResultTemplateDesigner({
  api,
  config,
  onSaved,
  onToast,
  template: templateProp,
  fieldGroups = TEMPLATE_FIELD_GROUPS,
  fieldLabels = TEMPLATE_FIELD_LABELS,
  sample = SAMPLE_RESULT,
  saveTemplate: saveTemplateProp,
  buildPdf = createTemplateResultsPdf,
  heading = "Official result template",
  description = "Upload the PDF provided by the examination office, then click on the page to place each value.",
  emptyTitle = "No template uploaded",
  emptyText = "Results currently use the built-in official statement layout. Upload the examination office PDF to match their format.",
  templateName = "result template",
}) {
  const template = templateProp ?? config?.template ?? null;
  const saveTemplate = saveTemplateProp || ((body) => api.saveTemplate(body));
  const [fields, setFields] = useState(template?.fields || []);
  const [rowHeight, setRowHeight] = useState(template?.rowHeight || 18);
  const [fileName, setFileName] = useState(template?.fileName || "");
  const [dataUrl, setDataUrl] = useState(template?.dataUrl || "");
  const [pageSize, setPageSize] = useState({ width: template?.pageWidth || 595.28, height: template?.pageHeight || 841.89 });
  const [activeKey, setActiveKey] = useState("studentName");
  const [size, setSize] = useState(10);
  const [align, setAlign] = useState("left");
  const [bold, setBold] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => {
    setFields(template?.fields || []);
    setRowHeight(template?.rowHeight || 18);
    setFileName(template?.fileName || "");
    setDataUrl(template?.dataUrl || "");
    setPageSize({ width: template?.pageWidth || 595.28, height: template?.pageHeight || 841.89 });
  }, [template]);

  useEffect(() => {
    let cancelled = false;
    if (!dataUrl) {
      const canvas = canvasRef.current;
      if (canvas) canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
      return undefined;
    }
    (async () => {
      try {
        const document_ = await pdfjs.getDocument({ data: dataUrlBytes(dataUrl) }).promise;
        const page = await document_.getPage(1);
        const base = page.getViewport({ scale: 1 });
        const targetWidth = Math.min(760, wrapRef.current?.clientWidth || 760);
        const viewport = page.getViewport({ scale: targetWidth / base.width });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const context = canvas.getContext("2d");
        await page.render({ canvasContext: context, viewport }).promise;
        if (!cancelled) setPageSize({ width: base.width, height: base.height });
      } catch (renderError) {
        if (!cancelled) setError(renderError.message || "The template preview failed.");
      }
    })();
    return () => { cancelled = true; };
  }, [dataUrl]);

  const place = (event) => {
    if (!dataUrl || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * pageSize.width;
    const y = ((event.clientY - rect.top) / rect.height) * pageSize.height;
    setFields((current) => [
      ...current.filter((field) => field.key !== activeKey),
      {
        key: activeKey,
        label: fieldLabels[activeKey] || activeKey,
        x: Math.round(x),
        y: Math.round(y),
        size,
        align,
        bold,
      },
    ]);
  };

  const updateField = (key, patch) => setFields((current) => current.map((field) => (field.key === key ? { ...field, ...patch } : field)));

  const save = async () => {
    if (!dataUrl) {
      setError(`Upload the official ${templateName} first.`);
      return;
    }
    if (!fields.length) {
      setError("Place at least one field on the template.");
      return;
    }
    setBusy("save");
    setError("");
    try {
      await saveTemplate({ fileName, dataUrl, pageWidth: pageSize.width, pageHeight: pageSize.height, fields, rowHeight });
      await onSaved?.();
      onToast?.(`Official ${templateName} saved. New PDFs use it automatically.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const removeTemplate = async () => {
    setBusy("remove");
    try {
      await saveTemplate({});
      setDataUrl("");
      setFields([]);
      await onSaved?.();
      onToast?.(`Template removed. ${templateName === "result template" ? "Results" : "Hall tickets"} use the default layout.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  const downloadSample = async () => {
    setBusy("sample");
    setError("");
    try {
      const bytes = await buildPdf([sample], { dataUrl, fields, rowHeight });
      downloadBytes(bytes, "template-sample.pdf");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="rm-grid-two rm-template">
      <div className="rm-panel">
        <div className="rm-panel-head">
          <div>
            <h3>{heading}</h3>
            <span className="rm-muted">{description}</span>
          </div>
          {template && <span className="rm-status rm-status-published">Active</span>}
        </div>

        {error && <div className="rm-alert"><AlertTriangle size={15} /> {error}</div>}

        <div className="rm-upload">
          <label className="rm-btn rm-btn-ghost">
            <Upload size={15} /> {dataUrl ? "Replace template PDF" : "Upload template PDF"}
            <input
              type="file"
              accept="application/pdf"
              hidden
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                if (!/\.pdf$/i.test(file.name)) {
                  setError("Choose a PDF file.");
                  return;
                }
                if (file.size > 4 * 1024 * 1024) {
                  setError("The template must be smaller than 4 MB.");
                  return;
                }
                const url = await readFileAsDataUrl(file);
                setDataUrl(url);
                setFileName(file.name);
                setError("");
              }}
            />
          </label>
          {fileName && <span className="rm-muted">{fileName}</span>}
        </div>

        <div className="rm-canvas-wrap" ref={wrapRef}>
          {dataUrl ? (
            <div className="rm-canvas-frame">
              <canvas ref={canvasRef} className="rm-canvas" onClick={place} />
              {fields.map((field) => (
                <span
                  key={field.key}
                  className="rm-marker"
                  style={{
                    left: `${(field.x / pageSize.width) * 100}%`,
                    top: `${(field.y / pageSize.height) * 100}%`,
                  }}
                >
                  {markerLabel(field.key, fieldLabels)}
                </span>
              ))}
            </div>
          ) : (
            <div className="rm-canvas-empty">
              <FileDown size={26} />
              <strong>{emptyTitle}</strong>
              <p>{emptyText}</p>
            </div>
          )}
        </div>

        {dataUrl && (
          <p className="rm-muted rm-footnote">
            <MousePointerClick size={13} /> Choose a field below, then click the page where its value should print.
          </p>
        )}
      </div>

      <div className="rm-panel">
        <div className="rm-panel-head">
          <h3>Field placement</h3>
          <span className="rm-muted">{fields.length} placed</span>
        </div>

        <div className="rm-form-grid">
          <label>
            <span>Field</span>
            <select value={activeKey} onChange={(event) => setActiveKey(event.target.value)}>
              {fieldGroups.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.keys.map((key) => <option key={key} value={key}>{fieldLabels[key]}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label><span>Font size</span><input type="number" min="5" max="48" value={size} onChange={(event) => setSize(Number(event.target.value))} /></label>
          <label>
            <span>Align</span>
            <select value={align} onChange={(event) => setAlign(event.target.value)}>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </label>
          <label className="rm-check"><input type="checkbox" checked={bold} onChange={(event) => setBold(event.target.checked)} /><span>Bold</span></label>
          <label><span>Table row height</span><input type="number" min="8" max="40" value={rowHeight} onChange={(event) => setRowHeight(Number(event.target.value))} /></label>
        </div>

        <div className="rm-table-wrap">
          <table className="rm-table">
            <thead><tr><th>Field</th><th>X</th><th>Y</th><th>Size</th><th>Align</th><th /></tr></thead>
            <tbody>
              {fields.map((field) => (
                <tr key={field.key}>
                  <td className="rm-strong">{fieldLabels[field.key] || field.key}</td>
                  <td><input type="number" value={field.x} onChange={(event) => updateField(field.key, { x: Number(event.target.value) })} /></td>
                  <td><input type="number" value={field.y} onChange={(event) => updateField(field.key, { y: Number(event.target.value) })} /></td>
                  <td><input type="number" value={field.size} onChange={(event) => updateField(field.key, { size: Number(event.target.value) })} /></td>
                  <td>
                    <select value={field.align} onChange={(event) => updateField(field.key, { align: event.target.value })}>
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </td>
                  <td>
                    <button type="button" className="rm-icon-btn" onClick={() => setFields((current) => current.filter((entry) => entry.key !== field.key))} aria-label="Remove field">
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
              {!fields.length && <tr><td colSpan={6} className="rm-muted">No fields placed yet.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="rm-actions">
          <button type="button" className="rm-btn rm-btn-primary" onClick={save} disabled={busy === "save"}>
            {busy === "save" ? <Loader2 size={15} className="rm-spin" /> : <Save size={15} />} Save template
          </button>
          <button type="button" className="rm-btn" onClick={downloadSample} disabled={!dataUrl || !fields.length || busy === "sample"}>
            {busy === "sample" ? <Loader2 size={15} className="rm-spin" /> : <FileDown size={15} />} Download sample
          </button>
          {template && (
            <button type="button" className="rm-btn rm-btn-ghost" onClick={removeTemplate} disabled={busy === "remove"}>
              <X size={15} /> Remove template
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
