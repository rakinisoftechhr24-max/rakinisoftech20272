// Only visually ambiguous glyphs are normalised. Words are never replaced:
// whatever the recogniser read is what reaches the editor.
const SYMBOL_REPLACEMENTS = [
  [/[\u201c\u201d\u201e\u00ab\u00bb\u2033]/g, '"'],
  [/[\u2018\u2019\u201a\u2032]/g, "'"],
  [/[\u2013\u2014\u2212]/g, "-"],
  [/\u00a0/g, " "],
  [/[\u00d7\u2715\u2716\u22c5]/g, "*"],
  [/\u00f7/g, "/"],
  [/\u2026/g, "..."],
  [/\u2264/g, "<="],
  [/\u2265/g, ">="],
  [/\u2260/g, "!="],
  [/\u2192/g, "->"],
  [/\u21d2/g, "=>"],
  [/\u00b7/g, "."],
  [/\uff08/g, "("],
  [/\uff09/g, ")"],
  [/\uff1a/g, ":"],
  [/\uff1b/g, ";"],
  [/\uff0c/g, ","],
];

export function normalizeSymbols(text) {
  return String(text || "").replace(/[^\x00-\x7F]/g, (character) => (
    SYMBOL_REPLACEMENTS.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), character)
  ));
}

export function linesToCode(lines) {
  return lines
    .map((line) => String(line.text ?? "").replace(/\s+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd();
}

const COMMON_KEYWORDS = `return if else elif for while def class import from as with try except finally raise
pass break continue global lambda yield print input int float double char string bool boolean void main public
private static final const let var new true false null nil none and or not in is switch case default this self
super extends implements interface function fun val when object data struct enum type async await throw catch
foreach echo puts printf include using namespace package func fmt import export default async await select
insert update delete where order group by join limit`.split(/\s+/);

const LANGUAGE_KEYWORDS = {
  python: ["def", "return", "print", "input", "range", "len", "self", "elif", "except", "finally", "lambda", "yield", "import", "from"],
  javascript: ["function", "const", "let", "return", "console", "require", "export", "default", "async", "await", "class"],
  typescript: ["interface", "type", "const", "let", "return", "export", "implements", "private", "public"],
  java: ["public", "private", "static", "void", "class", "import", "System", "String", "return", "new"],
  c: ["include", "printf", "scanf", "return", "int", "main", "void", "struct", "typedef"],
  cpp: ["include", "iostream", "std", "cout", "cin", "return", "int", "main", "vector", "string"],
  csharp: ["using", "namespace", "class", "Console", "static", "void", "Main", "string", "public"],
  go: ["package", "import", "func", "fmt", "return", "struct", "range", "make"],
  rust: ["fn", "let", "mut", "println", "match", "impl", "struct", "enum", "use"],
  kotlin: ["fun", "val", "var", "println", "when", "data", "class", "object", "override"],
  php: ["echo", "function", "public", "private", "class", "return", "foreach", "array"],
  ruby: ["def", "end", "puts", "class", "module", "require", "each", "do"],
  swift: ["func", "let", "var", "guard", "print", "struct", "class", "import", "return"],
  dart: ["void", "final", "print", "class", "import", "Future", "async", "await", "var"],
  r: ["function", "print", "cat", "library", "data.frame", "return", "for", "while", "if"],
};

export function keywordsFor(languageId) {
  const extra = LANGUAGE_KEYWORDS[languageId] || [];
  return [...new Set([...COMMON_KEYWORDS, ...extra])];
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    let last = previous[0];
    previous[0] = row;
    for (let col = 1; col <= b.length; col += 1) {
      const saved = previous[col];
      previous[col] = Math.min(
        previous[col] + 1,
        previous[col - 1] + 1,
        last + (a[row - 1] === b[col - 1] ? 0 : 1),
      );
      last = saved;
    }
  }
  return previous[b.length];
}

/**
 * Returns optional "did you mean" chips for words the recogniser was unsure
 * about. Nothing here is applied automatically - the writer decides.
 */
export function suggestKeywords(text, languageId, limit = 3) {
  const keywords = keywordsFor(languageId);
  const suggestions = [];
  const seen = new Set();
  for (const token of String(text || "").match(/[A-Za-z_]{3,}/g) || []) {
    if (seen.has(token)) continue;
    seen.add(token);
    if (keywords.some((keyword) => keyword.toLowerCase() === token.toLowerCase())) continue;
    let best = null;
    let bestDistance = token.length >= 6 ? 2 : 1;
    for (const keyword of keywords) {
      const distance = editDistance(token.toLowerCase(), keyword.toLowerCase());
      if (distance < bestDistance) {
        best = keyword;
        bestDistance = distance;
      }
    }
    if (best) suggestions.push({ from: token, to: best });
    if (suggestions.length >= limit) break;
  }
  return suggestions;
}

export const SYMBOL_PALETTE = [
  "(", ")", "{", "}", "[", "]", "<", ">", "=", "==", "!=", "+", "-", "*", "/", "%",
  ":", ";", ",", ".", '"', "'", "_", "#", "->", "=>", "&&", "||", "!", "@", "&", "$",
];
