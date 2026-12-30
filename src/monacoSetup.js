import * as monaco from "monaco-editor";
import editorWorker from "monaco-editor/editor/editor.worker?worker";
import jsonWorker from "monaco-editor/language/json/json.worker?worker";
import cssWorker from "monaco-editor/language/css/css.worker?worker";
import htmlWorker from "monaco-editor/language/html/html.worker?worker";
import tsWorker from "monaco-editor/language/typescript/ts.worker?worker";

self.MonacoEnvironment = {
  getWorker(_workerId, label) {
    if (label === "json") return new jsonWorker();
    if (label === "css" || label === "scss" || label === "less") return new cssWorker();
    if (label === "html" || label === "handlebars" || label === "razor") return new htmlWorker();
    if (label === "typescript" || label === "javascript") return new tsWorker();
    return new editorWorker();
  },
};

monaco.editor.defineTheme("rakini-code", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "comment", foreground: "7f849c" },
    { token: "keyword", foreground: "b9a8ff" },
    { token: "string", foreground: "9ce0c0" },
    { token: "number", foreground: "f2b880" },
    { token: "type", foreground: "8ec8f2" },
    { token: "function", foreground: "a9c8ff" },
  ],
  colors: {
    "editor.background": "#161927",
    "editor.foreground": "#e3e6f2",
    "editor.lineHighlightBackground": "#1e2233",
    "editorLineNumber.foreground": "#565b74",
    "editorLineNumber.activeForeground": "#b9bdd3",
    "editor.selectionBackground": "#3b3f66",
    "editorCursor.foreground": "#b9a8ff",
    "editorIndentGuide.background1": "#242840",
    "editorWidget.background": "#1b1f2f",
    "editorGutter.background": "#161927",
    "editorError.foreground": "#ff7a85",
    "editorWarning.foreground": "#f2c46b",
  },
});

if (!monaco.languages.getLanguages().some((language) => language.id === "latex")) {
  monaco.languages.register({ id: "latex" });
}

monaco.languages.setMonarchTokensProvider("latex", {
  tokenizer: {
    root: [
      [/%.*$/, "comment"],
      [/\\[a-zA-Z@]+/, "keyword"],
      [/\\./, "keyword"],
      [/[{}[\]]/, "delimiter"],
      [/\b\d+\b/, "number"],
    ],
  },
});

export default monaco;
