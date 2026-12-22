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
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i;

export function configRules(files: ProjectFile[]): Finding[] {
  const findings: Finding[] = [];

  for (const file of files) {
    if (!CODE_FILE.test(file.path) || isTestFile(file.path) || file.path.endsWith(".d.ts")) continue;
    const content = file.content;
    const inBrowser = isClientExposed(file.path);

    // 1. Plain-HTTP API calls (excluding localhost).
    const httpCallRe =
      /(?:fetch|axios\.(?:get|post|put|patch|delete))\s*\(\s*['"`]http:\/\/([^\s'"`)]+)/gi;
    for (const m of matches(httpCallRe, content)) {
      const rest = m[1] ?? "";
      if (LOCAL_HOST.test(rest)) continue;
      const line = lineNumberAt(content, m.index);
      if (isCommentLine(lineOf(content, line))) continue;
      findings.push(
        buildFinding({
          ruleId: "http-api-url",
          title: "API call uses plain HTTP",
          severity: "low",
          category: "config",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: "Requests over plain http:// can be read and modified on the network, and browsers block them from HTTPS pages as mixed content. Switch the URL to https://.",
          fix: "const API_URL = 'https://api.your-app.example'; // https, not http",
          fixLanguage: "ts",
          clientExposed: inBrowser,
        }),
      );
    }

    // 2. Sensitive-looking values logged to the console.
    for (const m of matches(/console\.(?:log|info|debug|dir|warn|error)\s*\(/g, content)) {
      const line = lineNumberAt(content, m.index);
      const text = lineOf(content, line);
      if (isCommentLine(text)) continue;
      if (!/(token|secret|password|passwd|api[_-]?key|session|credential|authorization|bearer)/i.test(text)) continue;
      findings.push(
        buildFinding({
          ruleId: "console-log-sensitive",
          title: "Sensitive-looking value written to the console",
          severity: "low",
          category: "config",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: "Debug logs have a habit of surviving into production. Tokens, sessions and keys printed to the console leak into shared screens, browser extensions and log collectors.",
          fix: "// Remove the log, or log a non-sensitive identifier instead:\nconsole.debug('auth state changed', { userId: user?.id });",
          fixLanguage: "ts",
          clientExposed: inBrowser,
        }),
      );
    }

    // 3. Session tokens kept in localStorage.
    for (const m of matches(
      /localStorage\.setItem\s*\(\s*['"`][^'"`]*(?:token|jwt|session|auth)[^'"`]*['"`]/gi,
      content,
    )) {
      const line = lineNumberAt(content, m.index);
      if (isCommentLine(lineOf(content, line))) continue;
      findings.push(
        buildFinding({
          ruleId: "token-in-localstorage",
          title: "Auth token stored in localStorage",
          severity: "low",
          category: "config",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: "Any script that runs on your page (including a dependency or an XSS bug) can read localStorage. Session tokens belong in an HttpOnly, Secure, SameSite cookie so JavaScript never sees them.",
          fix: [
            "// Server route: set an HttpOnly cookie instead of returning the token",
            "res.setHeader('Set-Cookie', `session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600`);",
            "// Client: do not store access tokens in localStorage.",
          ].join("\n"),
          fixLanguage: "ts",
          clientExposed: inBrowser,
        }),
      );
    }
  }

  return findings;
}
