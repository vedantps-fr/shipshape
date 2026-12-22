import {
  buildFinding,
  isClientExposed,
  isCommentLine,
  isTestFile,
  lineNumberAt,
  matches,
  snippetAround,
} from "../helpers";
import type { Finding, ProjectFile } from "../types";

const RLS_ENABLE_RE =
  /alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(?:"?public"?\.)?["']?([a-z_][a-z0-9_]*)["']?\s+enable\s+row\s+level\s+security/gi;
const CREATE_TABLE_RE =
  /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:"?public"?\.)?["']?([a-z_][a-z0-9_]*)["']?\s*\(/gi;
const POLICY_BLOCK_RE = /create\s+policy\s+["']?([^"'\n;]+?)["']?\s+on\s+([^\n;]+?)\s+([\s\S]*?);/gi;

const JS_LIKE = /\.(?:[cm]?[jt]sx?|vue|svelte)$/i;

export function dataRules(files: ProjectFile[]): Finding[] {
  const findings: Finding[] = [];
  const sqlFiles = files.filter((f) => /\.sql$/i.test(f.path) && !isTestFile(f.path));

  // 1. Tables created without Row Level Security enabled anywhere in SQL.
  const rlsEnabled = new Set<string>();
  for (const f of sqlFiles) {
    for (const m of matches(RLS_ENABLE_RE, f.content)) rlsEnabled.add(m[1].toLowerCase());
  }

  for (const f of sqlFiles) {
    const content = f.content;

    for (const m of matches(CREATE_TABLE_RE, content)) {
      const table = m[1];
      if (rlsEnabled.has(table.toLowerCase())) continue;
      const line = lineNumberAt(content, m.index);
      findings.push(
        buildFinding({
          ruleId: "supabase-rls-missing",
          title: `Row Level Security is off for "${table}"`,
          severity: "high",
          category: "data",
          path: f.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          evidence: `Table: public.${table}`,
          why: `This creates public.${table} but never runs ALTER TABLE ... ENABLE ROW LEVEL SECURITY. With RLS off, anyone holding your anon key — which ships to every browser — can read and write every row through Supabase's auto-generated API.`,
          fix: [
            `-- supabase/migrations/xxxx_enable_rls.sql`,
            `alter table public.${table} enable row level security;`,
            "",
            `create policy "owners read own ${table}"`,
            `  on public.${table} for select`,
            "  using (auth.uid() = user_id);",
            "",
            `create policy "owners write own ${table}"`,
            `  on public.${table} for all`,
            "  using (auth.uid() = user_id)",
            "  with check (auth.uid() = user_id);",
          ].join("\n"),
          fixLanguage: "sql",
        }),
      );
    }

    // 2. Policies that let every row through.
    for (const m of matches(POLICY_BLOCK_RE, content)) {
      const body = m[3];
      if (!/(?:using|with\s+check)\s*\(\s*true\s*\)/i.test(body)) continue;
      const name = m[1].trim();
      const table = m[2].trim().replace(/\s+/g, " ");
      const line = lineNumberAt(content, m.index);
      findings.push(
        buildFinding({
          ruleId: "supabase-policy-always-true",
          title: `Supabase policy "${name}" allows every row`,
          severity: "high",
          category: "data",
          path: f.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 150),
          evidence: `Policy on ${table}`,
          why: "`using (true)` / `with check (true)` makes the policy match every row for every caller. Even with RLS enabled, this leaves the table as open as if it were off.",
          fix: [
            `drop policy "${name}" on ${table};`,
            "",
            `create policy "${name}"`,
            `  on ${table} for select`,
            "  using (auth.uid() = user_id);",
          ].join("\n"),
          fixLanguage: "sql",
        }),
      );
    }
  }

  // 3. Firebase security rules open to the world.
  const ruleFiles = files.filter(
    (f) => /(^|\/)(firestore\.rules|database\.rules(\.json)?|storage\.rules)$|\.rules$/i.test(f.path) && !isTestFile(f.path),
  );
  for (const f of ruleFiles) {
    const content = f.content;
    const allowRe = /allow\s+(read|write|read\s*,\s*write|write\s*,\s*read)\s*(?::\s*if\s+true|:\s*true|if\s+true)/gi;
    let sawFirebase = false;
    for (const m of matches(allowRe, content)) {
      sawFirebase = true;
      const ops = m[1].toLowerCase();
      const hasWrite = ops.includes("write");
      const line = lineNumberAt(content, m.index);
      findings.push(
        buildFinding({
          ruleId: "firebase-open-rules",
          title: hasWrite
            ? "Firebase rules let anyone write"
            : "Firebase rules let anyone read",
          severity: hasWrite ? "critical" : "high",
          category: "data",
          path: f.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          evidence: `Rule: allow ${ops}: if true`,
          why: hasWrite
            ? "A rule ending in `if true` accepts every request, including unauthenticated writes. Anyone with your project id can overwrite or delete data."
            : "A rule ending in `if true` lets anyone read the data without signing in, including unauthenticated scrapers.",
          fix: [
            "// firestore.rules — require a signed-in user who owns the document",
            "match /users/{userId}/{document=**} {",
            "  allow read, write: if request.auth != null && request.auth.uid == userId;",
            "}",
          ].join("\n"),
          fixLanguage: "js",
        }),
      );
    }
    if (!sawFirebase) {
      for (const m of matches(/["']?\.(read|write)["']?\s*:\s*true/gi, content)) {
        const op = m[1].toLowerCase();
        const hasWrite = op === "write";
        const line = lineNumberAt(content, m.index);
        findings.push(
          buildFinding({
            ruleId: "firebase-open-rules",
            title: hasWrite
              ? "Firebase database rules let anyone write"
              : "Firebase database rules let anyone read",
            severity: hasWrite ? "critical" : "high",
            category: "data",
            path: f.path,
            line,
            snippet: snippetAround(content, m.index, m[0].length, [], 140),
            evidence: `Rule: ".${op}": true`,
            why: `"${m[1]}": true in database.rules.json opens the whole database tree to every request, signed in or not.`,
            fix: [
              "{",
              '  "rules": {',
              '    ".read": "auth != null",',
              '    ".write": "auth != null && auth.uid === data.child(\'owner\').val()"',
              "  }",
              "}",
            ].join("\n"),
            fixLanguage: "json",
          }),
        );
      }
    }
  }

  // 4. Wildcard CORS.
  for (const f of files) {
    if (!JS_LIKE.test(f.path) || isTestFile(f.path) || f.path.endsWith(".d.ts")) continue;
    const content = f.content;
    const wildcardRe =
      /Access-Control-Allow-Origin['"]?\s*[,:=]\s*['"`]\*['"`]|origin\s*:\s*['"`]\*['"`]/gi;
    for (const m of matches(wildcardRe, content)) {
      const line = lineNumberAt(content, m.index);
      const rawLine = content.slice(content.lastIndexOf("\n", m.index) + 1).split("\n")[0];
      if (isCommentLine(rawLine)) continue;
      const withCredentials = /credentials\s*:\s*true/i.test(content);
      findings.push(
        buildFinding({
          ruleId: "cors-wildcard",
          title: withCredentials
            ? "CORS allows every origin with credentials"
            : "CORS allows every origin",
          severity: withCredentials ? "high" : "medium",
          category: "config",
          path: f.path,
          line,
          snippet: snippetAround(content, m.index, m[0].length, [], 140),
          why: withCredentials
            ? "The API answers with Access-Control-Allow-Origin: * while credentials are enabled. Any website can call it on behalf of your signed-in users."
            : "Access-Control-Allow-Origin: * lets any website call this endpoint from a visitor's browser. If the endpoint relies on cookies or sits on a private network, tighten it to your real origins.",
          fix: [
            "const ALLOWED = new Set(['https://your-app.example']);",
            "const origin = req.headers.origin;",
            "res.setHeader('Access-Control-Allow-Origin', origin && ALLOWED.has(origin) ? origin : 'https://your-app.example');",
            "res.setHeader('Vary', 'Origin');",
            "// Do not combine a wildcard origin with credentials: true.",
          ].join("\n"),
          fixLanguage: "ts",
        }),
      );
    }
  }

  // 5. Firebase Admin SDK in browser code.
  for (const f of files) {
    if (!isClientExposed(f.path) || isTestFile(f.path)) continue;
    const exposed = true;
    for (const m of matches(
      /from\s+['"]firebase-admin(?:\/[^'"]*)?['"]|require\(\s*['"]firebase-admin(?:\/[^'"]*)?['"]\s*\)|FIREBASE_PRIVATE_KEY/g,
      f.content,
    )) {
      const line = lineNumberAt(f.content, m.index);
      findings.push(
        buildFinding({
          ruleId: "firebase-admin-in-client",
          title: "Firebase Admin SDK referenced in client code",
          severity: "critical",
          category: "secrets",
          path: f.path,
          line,
          snippet: snippetAround(f.content, m.index, m[0].length, [], 140),
          evidence: "firebase-admin bypasses Security Rules",
          why: "firebase-admin uses a service account and bypasses Firebase Security Rules. It exists for trusted servers only; in a browser bundle its credentials ship to every visitor.",
          fix: [
            "// Move this call to a server route or Cloud Function:",
            "// app/api/admin/route.ts (server only)",
            "import { initializeApp, cert, getApps } from 'firebase-admin/app';",
            "// keep FIREBASE_PRIVATE_KEY in a server-only environment variable",
          ].join("\n"),
          fixLanguage: "ts",
          clientExposed: exposed,
        }),
      );
    }
  }

  return findings;
}
