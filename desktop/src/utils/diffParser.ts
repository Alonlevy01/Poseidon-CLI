export interface SideBySideRow {
  kind: "hunk" | "context" | "change";
  oldLineNum: number | null;
  newLineNum: number | null;
  oldText: string | null;
  newText: string | null;
  oldType: "context" | "del" | "empty" | "hunk";
  newType: "context" | "add" | "empty" | "hunk";
}

export interface ParsedDiffFile {
  filePath: string;
  added: number;
  removed: number;
  rows: SideBySideRow[];
}

const HUNK_RE = /^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@(.*)$/;

/**
 * Parse a standard Git unified diff into per-file side-by-side rows.
 */
export function parseUnifiedDiff(diffText: string): ParsedDiffFile[] {
  const raw = (diffText || "").replace(/\r\n/g, "\n");
  if (!raw.trim()) return [];

  const lines = raw.split("\n");
  const files: ParsedDiffFile[] = [];
  let current: ParsedDiffFile | null = null;

  let oldCursor = 0;
  let newCursor = 0;
  let delQueue: Array<{ num: number; text: string }> = [];
  let addQueue: Array<{ num: number; text: string }> = [];

  const flushQueues = () => {
    if (!current) return;
    const count = Math.max(delQueue.length, addQueue.length);
    for (let i = 0; i < count; i++) {
      const d = delQueue[i];
      const a = addQueue[i];
      current.rows.push({
        kind: "change",
        oldLineNum: d ? d.num : null,
        newLineNum: a ? a.num : null,
        oldText: d ? d.text : null,
        newText: a ? a.text : null,
        oldType: d ? "del" : "empty",
        newType: a ? "add" : "empty",
      });
    }
    delQueue = [];
    addQueue = [];
  };

  const ensureCurrent = (fallbackPath = "patch.diff") => {
    if (!current) {
      current = { filePath: fallbackPath, added: 0, removed: 0, rows: [] };
      files.push(current);
    }
  };

  for (const line of lines) {
    if (line.startsWith("diff --git ")) {
      flushQueues();
      const parts = line.split(" ");
      const bPath = parts[3]?.startsWith("b/") ? parts[3].slice(2) : parts[3] || "unknown";
      current = { filePath: bPath, added: 0, removed: 0, rows: [] };
      files.push(current);
      continue;
    }

    if (line.startsWith("--- ")) {
      const candidate = line.slice(4).trim().replace(/^a\//, "");
      if (!current && candidate && candidate !== "/dev/null") {
        current = { filePath: candidate, added: 0, removed: 0, rows: [] };
        files.push(current);
      }
      continue;
    }

    if (line.startsWith("+++ ")) {
      const candidate = line.slice(4).trim().replace(/^b\//, "");
      if (candidate && candidate !== "/dev/null") {
        if (!current) {
          current = { filePath: candidate, added: 0, removed: 0, rows: [] };
          files.push(current);
        } else {
          current.filePath = candidate;
        }
      }
      continue;
    }

    if (line.startsWith("index ") || line.startsWith("new file mode") || line.startsWith("deleted file mode")) {
      continue;
    }

    const hunkMatch = HUNK_RE.exec(line);
    if (hunkMatch) {
      flushQueues();
      ensureCurrent();
      oldCursor = Number.parseInt(hunkMatch[1], 10);
      newCursor = Number.parseInt(hunkMatch[2], 10);
      current!.rows.push({
        kind: "hunk",
        oldLineNum: null,
        newLineNum: null,
        oldText: line,
        newText: line,
        oldType: "hunk",
        newType: "hunk",
      });
      continue;
    }

    if (line.startsWith("-") && !line.startsWith("---")) {
      ensureCurrent();
      current!.removed += 1;
      delQueue.push({ num: oldCursor++, text: line.slice(1) });
      continue;
    }

    if (line.startsWith("+") && !line.startsWith("+++")) {
      ensureCurrent();
      current!.added += 1;
      addQueue.push({ num: newCursor++, text: line.slice(1) });
      continue;
    }

    if (line.startsWith(" ") || (current && current.rows.length > 0 && !line.startsWith("\\"))) {
      flushQueues();
      ensureCurrent();
      const text = line.startsWith(" ") ? line.slice(1) : line;
      current!.rows.push({
        kind: "context",
        oldLineNum: oldCursor++,
        newLineNum: newCursor++,
        oldText: text,
        newText: text,
        oldType: "context",
        newType: "context",
      });
    }
  }

  flushQueues();
  return files;
}

export interface CodeToken {
  text: string;
  cls: string;
}

const KEYWORDS = new Set([
  "def",
  "class",
  "return",
  "import",
  "from",
  "as",
  "if",
  "elif",
  "else",
  "for",
  "while",
  "in",
  "not",
  "and",
  "or",
  "try",
  "except",
  "finally",
  "with",
  "async",
  "await",
  "nonlocal",
  "yield",
  "raise",
  "pass",
  "break",
  "continue",
  "const",
  "let",
  "var",
  "function",
  "export",
  "interface",
  "type",
  "fn",
  "pub",
  "struct",
  "impl",
  "match",
  "True",
  "False",
  "None",
  "true",
  "false",
  "null",
]);

const TOKEN_RE = /(#.*$|\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

/**
 * Lightweight deterministic code line tokenizer for syntax-colored diff & file previews.
 */
export function tokenizeCodeLine(line: string): CodeToken[] {
  if (!line) return [{ text: "", cls: "text-slate-300" }];
  const tokens: CodeToken[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, idx), cls: "text-slate-300" });
    }
    const word = match[0];
    let cls = "text-slate-200";
    if (word.startsWith("#") || word.startsWith("//")) {
      cls = "text-slate-500 italic";
    } else if (word.startsWith('"') || word.startsWith("'") || word.startsWith("`")) {
      cls = "text-amber-300";
    } else if (/^\d/.test(word)) {
      cls = "text-purple-300";
    } else if (KEYWORDS.has(word)) {
      cls = "text-cyan-300 font-medium";
    }
    tokens.push({ text: word, cls });
    lastIndex = idx + word.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), cls: "text-slate-300" });
  }
  return tokens;
}
