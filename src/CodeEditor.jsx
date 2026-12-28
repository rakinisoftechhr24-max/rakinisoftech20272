import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import monaco from "./monacoSetup.js";

const CodeEditor = forwardRef(function CodeEditor({ value, language, onChange, onCursor, readOnly = false, className = "" }, ref) {
  const hostRef = useRef(null);
  const editorRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const onCursorRef = useRef(onCursor);
  onChangeRef.current = onChange;
  onCursorRef.current = onCursor;

  useEffect(() => {
    const editor = monaco.editor.create(hostRef.current, {
      value,
      language,
      theme: "rakini-code",
      readOnly,
      automaticLayout: true,
      fontSize: 13,
      lineHeight: 21,
      fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
      fontLigatures: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      padding: { top: 14, bottom: 18 },
      tabSize: 4,
      insertSpaces: true,
      renderWhitespace: "selection",
      smoothScrolling: true,
      cursorBlinking: "smooth",
      cursorSmoothCaretAnimation: "on",
      bracketPairColorization: { enabled: true },
      guides: { bracketPairs: true, indentation: true },
      scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
      overviewRulerBorder: false,
      fixedOverflowWidgets: true,
      suggest: { showWords: true },
    });
    editorRef.current = editor;

    const contentSubscription = editor.onDidChangeModelContent(() => {
      onChangeRef.current?.(editor.getValue());
    });
    const cursorSubscription = editor.onDidChangeCursorPosition((event) => {
      onCursorRef.current?.({ line: event.position.lineNumber, column: event.position.column });
    });
    onCursorRef.current?.({ line: 1, column: 1 });

    return () => {
      contentSubscription.dispose();
      cursorSubscription.dispose();
      editor.dispose();
      editorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (value !== editor.getValue()) {
      editor.setValue(value);
    }
  }, [value]);

  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (model) monaco.editor.setModelLanguage(model, language);
  }, [language]);

  useEffect(() => {
    editorRef.current?.updateOptions({ readOnly });
  }, [readOnly]);

  useImperativeHandle(ref, () => ({
    focus() {
      editorRef.current?.focus();
    },
    getEditor() {
      return editorRef.current;
    },
    setMarkers(diagnostics = []) {
      const model = editorRef.current?.getModel();
      if (!model) return;
      monaco.editor.setModelMarkers(model, "rakini-run", diagnostics.map((diagnostic) => ({
        startLineNumber: Math.max(1, diagnostic.line || 1),
        startColumn: Math.max(1, diagnostic.column || 1),
        endLineNumber: Math.max(1, diagnostic.line || 1),
        endColumn: Math.max(1, diagnostic.column || 1) + 80,
        message: diagnostic.message,
        severity: diagnostic.severity === 2 ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
        source: "compiler",
      })));
    },
    clearMarkers() {
      const model = editorRef.current?.getModel();
      if (model) monaco.editor.setModelMarkers(model, "rakini-run", []);
    },
    revealLine(line) {
      const editor = editorRef.current;
      if (!editor) return;
      editor.revealLineInCenter(Math.max(1, line));
      editor.setPosition({ lineNumber: Math.max(1, line), column: 1 });
      editor.focus();
    },
    highlightLine(line) {
      const editor = editorRef.current;
      const model = editor?.getModel();
      if (!editor || !model) return;
      const lineNumber = Math.min(Math.max(1, line), model.getLineCount());
      editor._rakiniDebugDecorations = editor.deltaDecorations(editor._rakiniDebugDecorations || [], [{
        range: new monaco.Range(lineNumber, 1, lineNumber, 1),
        options: { isWholeLine: true, className: "cl-debug-line", glyphMarginClassName: "cl-debug-glyph" },
      }]);
      editor.revealLineInCenter(lineNumber);
    },
    clearHighlight() {
      const editor = editorRef.current;
      if (!editor) return;
      editor.deltaDecorations(editor._rakiniDebugDecorations || [], []);
      editor._rakiniDebugDecorations = [];
    },
    replaceAll(text) {
      const editor = editorRef.current;
      const model = editor?.getModel();
      if (!editor || !model) return;
      editor.pushUndoStop();
      editor.executeEdits("handwriting", [{
        range: model.getFullModelRange(),
        text,
        forceMoveMarkers: true,
      }]);
      editor.pushUndoStop();
    },
    insertAtCursor(text) {
      const editor = editorRef.current;
      const selection = editor?.getSelection();
      if (!editor || !selection) return;
      editor.pushUndoStop();
      editor.executeEdits("handwriting", [{ range: selection, text, forceMoveMarkers: true }]);
      editor.pushUndoStop();
      editor.focus();
    },
    append(text) {
      const editor = editorRef.current;
      const model = editor?.getModel();
      if (!editor || !model) return;
      const lastLine = model.getLineCount();
      const lastColumn = model.getLineMaxColumn(lastLine);
      editor.pushUndoStop();
      editor.executeEdits("handwriting", [{
        range: new monaco.Range(lastLine, lastColumn, lastLine, lastColumn),
        text: `\n${text}`,
        forceMoveMarkers: true,
      }]);
      editor.pushUndoStop();
    },
    getValue() {
      return editorRef.current?.getValue() ?? "";
    },
  }), []);

  return <div className={`cl-editor-host${className ? ` ${className}` : ""}`} ref={hostRef} />;
});

export default CodeEditor;
