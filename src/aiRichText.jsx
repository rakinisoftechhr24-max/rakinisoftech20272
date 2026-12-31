import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

export function MathBlock({ expression, display }) {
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
  const pattern = /(\$[^$]+\$|\*\*[^*]+\*\*|`[^`]+`|(?<![\w])_[^_\n]+_(?![\w]))/g;
  let cursor = 0;
  let match = pattern.exec(text);
  let key = 0;
  while (match) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const token = match[0];
    if (token.startsWith("$")) nodes.push(<MathBlock key={key} expression={token.slice(1, -1)} />);
    else if (token.startsWith("**")) nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith("_")) nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    else nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    key += 1;
    cursor = match.index + token.length;
    match = pattern.exec(text);
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

export function RichText({ text }) {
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

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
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
    // Administrator answers arrive as markdown tables, so consecutive pipe rows are
    // collected and rendered as a real table instead of a wall of paragraphs.
    if (line.trim().startsWith("|")) {
      flushList();
      const rows = [];
      let cursor = index;
      while (cursor < lines.length && lines[cursor].trim().startsWith("|")) {
        const cells = lines[cursor].trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
        if (!cells.every((cell) => /^:?-{2,}:?$/.test(cell))) rows.push(cells);
        cursor += 1;
      }
      index = cursor - 1;
      const [header, ...body] = rows;
      blocks.push(
        <div key={`table-${key}`} className="ai-table-wrap">
          <table>
            {header && <thead><tr>{header.map((cell, cellIndex) => <th key={cellIndex}><Inline text={cell} /></th>)}</tr></thead>}
            <tbody>
              {body.map((row, rowIndex) => (
                <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><Inline text={cell} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      key += 1;
      continue;
    }
    // A display formula may be followed by a short note on the same line, so the
    // trailing text is rendered after the formula instead of breaking the match.
    const display = line.trim().match(/^\$\$(.+?)\$\$\s*(.*)$/);
    if (display) {
      flushList();
      blocks.push(<div key={`display-${key}`} className="ai-display-math"><MathBlock expression={display[1]} display /></div>);
      const note = display[2].replace(/^[—–-]\s*/, "");
      if (note) blocks.push(<p key={`display-note-${key}`}><Inline text={note} /></p>);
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
