import type { Category, Finding, Severity } from "./types";

export function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\.?\//, "");
}

const SERVER_HINTS =
  /(^|\/)(server|backend|api|functions|scripts|tests?|e2e|migrations?|prisma|\.github|docs?|supabase\/functions)(\/|$)|\.(test|spec)\.[cm]?[jt]sx?$/i;
const CLIENT_HINTS =
  /(^|\/)(src|app|pages|components|client|frontend|web|public|hooks|ui|views|screens)\//i;

/** True when a file is (probably) bundled and sent to the browser. */
export function isClientExposed(path: string): boolean {
  const p = normalizePath(path);
  if (/\.(sql|rules|md|mdx|txt|json|ya?ml|toml|lock|css|scss)$/i.test(p)) return false;
  if (/(^|\/)\.env/.test(p)) return false;
  if (SERVER_HINTS.test(p)) return false;
  if (CLIENT_HINTS.test(p)) return true;
  return /\.(html?|tsx|jsx|vue|svelte)$/i.test(p);
}

export function isTestFile(path: string): boolean {
  return /(^|\/)(tests?|__tests__|e2e|specs?)\/|\.(test|spec)\.[cm]?[jt]sx?$/i.test(normalizePath(path));
}

export function isEnvFile(path: string): boolean {
  const base = normalizePath(path).split("/").pop() || "";
  return /^\.env(\..+)?$/i.test(base) && !/\.(example|sample|template|dist)$/i.test(base);
}

export function isExampleEnvFile(path: string): boolean {
  const base = normalizePath(path).split("/").pop() || "";
  return /^\.env\.(example|sample|template)$/i.test(base);
}

export function isPlaceholder(value: string): boolean {
  return /(?:x{4,}|your[_-]|example|placeholder|changeme|change[_-]me|dummy|fake|replace[_-]?me|todo|insert[_-]|0{8,}|<[^>]+>)/i.test(
    value,
  );
}

export function redactValue(value: string): string {
  const v = value.trim();
  if (v.length <= 10) return "••••••";
  return `${v.slice(0, 4)}…${v.slice(-3)}`;
}

/** Shannon entropy in bits per character — used to filter boring "secrets". */
export function shannonEntropy(value: string): number {
  if (!value) return 0;
  const counts = new Map<string, number>();
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let entropy = 0;
  for (const n of counts.values()) {
    const p = n / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

export function lineNumberAt(content: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i++) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/** A single-line snippet centred on a match, with the matched secret masked. */
export function snippetAround(
  content: string,
  index: number,
  _matchLength = 0,
  redactions: string[] = [],
  max = 150,
): string {
  const lineStart = content.lastIndexOf("\n", index) + 1;
  let lineEnd = content.indexOf("\n", index);
  if (lineEnd === -1) lineEnd = content.length;
  const rawLine = content.slice(lineStart, lineEnd);
  let line = rawLine.trim().replace(/\s+/g, " ");
  for (const secret of redactions) {
    if (secret && secret.length >= 8) {
      line = line.split(secret).join(redactValue(secret));
    }
  }
  if (line.length <= max) return line;
  const rel = Math.max(0, index - lineStart);
  const start = Math.max(0, Math.min(rel - Math.floor(max / 3), line.length - max));
  const cut = line.slice(start, start + max);
  return `${start > 0 ? "…" : ""}${cut}${start + max < line.length ? "…" : ""}`;
}

export function lineOf(content: string, lineNumber: number): string {
  return (content.split(/\r?\n/)[lineNumber - 1] ?? "").trim();
}

export function buildFinding(args: {
  ruleId: string;
  title: string;
  severity: Severity;
  category: Category;
  path: string;
  line: number;
  snippet: string;
  evidence?: string;
  why: string;
  fix: string;
  fixLanguage?: string;
  clientExposed?: boolean;
}): Finding {
  return {
    id: `${args.ruleId}:${normalizePath(args.path)}:${args.line}`,
    ruleId: args.ruleId,
    title: args.title,
    severity: args.severity,
    category: args.category,
    path: normalizePath(args.path),
    line: args.line,
    snippet: args.snippet,
    evidence: args.evidence,
    why: args.why,
    fix: args.fix,
    fixLanguage: args.fixLanguage ?? "ts",
    clientExposed: args.clientExposed ?? false,
  };
}

/** Iterate every regex match of a global regex over a file's content. */
export function* matches(re: RegExp, content: string): Generator<RegExpExecArray> {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  const clone = new RegExp(re.source, flags);
  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = clone.exec(content)) !== null && guard < 5000) {
    guard += 1;
    yield m;
    if (m[0].length === 0) clone.lastIndex += 1;
  }
}

export function isCommentLine(line: string): boolean {
  const t = line.trim();
  return t.startsWith("//") || t.startsWith("*") || t.startsWith("/*") || t.startsWith("#") || t.startsWith("<!--");
}
