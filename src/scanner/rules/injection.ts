import {
  buildFinding,
  isClientExposed,
  isCommentLine,
  isTestFile,
  lineNumberAt,
  lineOf,
  matches,
  snippetAround,
} from "../helpers";
import type { Finding, ProjectFile } from "../types";

const CODE_FILE = /\.(?:[cm]?[jt]sx?|html?|vue|svelte)$/i;

export function injectionRules(files: ProjectFile[]): Finding[] {
  const findings: Finding[] = [];

  for (const file of files) {
    if (!CODE_FILE.test(file.path) || isTestFile(file.path)) continue;
    if (/\.d\.ts$/.test(file.path) || /(?:vite|vitest|webpack|rollup|eslint|postcss|tailwind)\.config\./i.test(file.path)) continue;
    const content = file.content;
    const inBrowser = isClientExposed(file.path);

    // 1. React raw HTML sink.
    for (const m of matches(/dangerouslySetInnerHTML/g, content)) {
      const line = lineNumberAt(content, m.index);
      if (isCommentLine(lineOf(content, line))) continue;
      const sanitised = /DOMPurify|sanitize(?:Html|HTML)?|sanitize-html|xss\./i.test(content);
      findings.push(
        buildFinding({
          ruleId: "dangerous-html",
          title: sanitised
            ? "dangerouslySetInnerHTML — confirm the value is sanitised"
            : "dangerouslySetInnerHTML renders raw HTML",
          severity: sanitised ? "low" : "medium",
          category: "injection",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: sanitised
            ? "This file mentions a sanitiser, so check that every value passed to dangerouslySetInnerHTML actually goes through it. Any un-sanitised branch is stored XSS."
            : "dangerouslySetInnerHTML injects a string as real HTML. If any part of that string comes from a user, a note, a URL or an LLM response, an attacker can run script in your visitors' sessions.",
          fix: [
            "import DOMPurify from 'dompurify';",
            "",
            "// Option A — render it as text (safest):",
            "<div>{noteHtml}</div>",
            "",
            "// Option B — keep formatting but sanitise first:",
            "<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(noteHtml) }} />",
          ].join("\n"),
          fixLanguage: "tsx",
          clientExposed: inBrowser,
        }),
      );
    }

    // 2. innerHTML / outerHTML / document.write.
    for (const m of matches(
      /\.(?:innerHTML|outerHTML)\s*\+?=\s*(?!\s*["'`]\s*["'`])|document\.write(?:ln)?\s*\(/g,
      content,
    )) {
      const line = lineNumberAt(content, m.index);
      if (isCommentLine(lineOf(content, line))) continue;
      findings.push(
        buildFinding({
          ruleId: "innerhtml-sink",
          title: "HTML built with innerHTML / document.write",
          severity: "medium",
          category: "injection",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: "Assigning HTML strings to innerHTML or document.write turns any user-controlled fragment inside them into executable markup. Prefer textContent, or sanitise with DOMPurify before assigning.",
          fix: [
            "// Safe: text only",
            "el.textContent = value;",
            "",
            "// If the markup is really needed:",
            "import DOMPurify from 'dompurify';",
            "el.innerHTML = DOMPurify.sanitize(value);",
          ].join("\n"),
          fixLanguage: "ts",
          clientExposed: inBrowser,
        }),
      );
    }

    // 3. eval / new Function.
    for (const m of matches(/(?<![.\w$])eval\s*\(|new\s+Function\s*\(/g, content)) {
      const line = lineNumberAt(content, m.index);
      if (isCommentLine(lineOf(content, line))) continue;
      findings.push(
        buildFinding({
          ruleId: "eval-call",
          title: "eval() / new Function() executes arbitrary code",
          severity: "high",
          category: "injection",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: "eval and new Function run whatever string they are handed with full access to the page. If the string can be influenced by a user, a document or an AI response, it is a direct path to script execution.",
          fix: [
            "// Replace eval with an explicit, boring alternative:",
            "const data = JSON.parse(raw);            // for data",
            "const answer = Number(expression);       // for simple maths",
            "// For real formulas, use a tiny parser such as expr-eval / mathjs.",
          ].join("\n"),
          fixLanguage: "ts",
          clientExposed: inBrowser,
        }),
      );
    }

    // 4. postMessage to any origin.
    for (const m of matches(/\.postMessage\s*\([^)\n]*,\s*['"`]\*['"`]\s*\)/g, content)) {
      const line = lineNumberAt(content, m.index);
      if (isCommentLine(lineOf(content, line))) continue;
      findings.push(
        buildFinding({
          ruleId: "postmessage-wildcard",
          title: "postMessage broadcasts to any origin",
          severity: "medium",
          category: "injection",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: "Passing '*' as the target origin sends the payload to whatever page is framing or embedding yours. Name the exact origin you trust, and check event.origin on the receiving side too.",
          fix: [
            "target.postMessage(payload, 'https://your-app.example');",
            "",
            "// On the receiver:",
            "window.addEventListener('message', (event) => {",
            "  if (event.origin !== 'https://your-app.example') return;",
            "  // handle event.data",
            "});",
          ].join("\n"),
          fixLanguage: "ts",
          clientExposed: inBrowser,
        }),
      );
    }

    // 5. target="_blank" without rel="noopener".
    for (const m of matches(/target\s*=\s*['"`]_blank['"`]/g, content)) {
      const line = lineNumberAt(content, m.index);
      const text = lineOf(content, line);
      if (isCommentLine(text)) continue;
      if (/noopener|noreferrer/.test(text)) continue;
      if (/rel\s*=/.test(text)) continue;
      findings.push(
        buildFinding({
          ruleId: "target-blank-noopener",
          title: 'target="_blank" without rel="noopener"',
          severity: "low",
          category: "injection",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: "A new tab opened without noopener can reach back into your page through window.opener. Modern browsers mostly fix this, but older ones and embedded webviews still need the attribute.",
          fix: '<a href={url} target="_blank" rel="noopener noreferrer">Open</a>',
          fixLanguage: "tsx",
          clientExposed: inBrowser,
        }),
      );
    }

    // 6. Shell command built from a template literal.
    for (const m of matches(/\b(?:exec|execSync|execFileSync)\s*\(\s*`[^`]*\$\{/g, content)) {
      const line = lineNumberAt(content, m.index);
      if (isCommentLine(lineOf(content, line))) continue;
      findings.push(
        buildFinding({
          ruleId: "shell-template-exec",
          title: "Shell command built from an interpolated string",
          severity: "medium",
          category: "injection",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: "String interpolation inside exec()/execSync() is the classic command-injection shape: a file name or argument containing ; or $() becomes part of the command. Use execFile/spawn and pass arguments as an array.",
          fix: [
            "import { execFile } from 'node:child_process';",
            "execFile('git', ['log', '--oneline', String(count), branch], callback);",
            "// No shell: arguments are passed as separate strings, not parsed.",
          ].join("\n"),
          fixLanguage: "ts",
          clientExposed: inBrowser,
        }),
      );
    }

    // 7. SQL built by concatenation / interpolation.
    for (const m of matches(/\.(?:query|execute|raw)\s*\(\s*(?:`[^`]*\$\{|['"][^'"]*['"]\s*\+)/gi, content)) {
      const line = lineNumberAt(content, m.index);
      const text = lineOf(content, line);
      if (isCommentLine(text)) continue;
      if (!/\b(?:select|insert|update|delete)\b/i.test(text) && !/\b(?:select|insert|update|delete)\b/i.test(content.slice(m.index, m.index + 160))) continue;
      findings.push(
        buildFinding({
          ruleId: "sql-string-concat",
          title: "SQL query assembled with string concatenation",
          severity: "high",
          category: "injection",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: "Putting user input into a SQL string with + or ${} lets an attacker alter the query (or read tables they should never see). Use parameter placeholders so the driver escapes values.",
          fix: [
            "// Parameterised: the value is sent separately from the SQL",
            "const { rows } = await db.query('select * from notes where id = $1', [noteId]);",
          ].join("\n"),
          fixLanguage: "ts",
          clientExposed: inBrowser,
        }),
      );
    }
  }

  return findings;
}
