import {
  buildFinding,
  isClientExposed,
  isCommentLine,
  isEnvFile,
  isExampleEnvFile,
  isPlaceholder,
  isTestFile,
  lineNumberAt,
  lineOf,
  matches,
  redactValue,
  shannonEntropy,
  snippetAround,
} from "../helpers";
import type { Finding, ProjectFile } from "../types";

interface TokenRule {
  id: string;
  title: string;
  re: RegExp;
  provider: string;
}

const TOKEN_RULES: TokenRule[] = [
  {
    id: "openai-key",
    title: "OpenAI API key hard-coded in source",
    re: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{24,}\b/g,
    provider: "OpenAI",
  },
  {
    id: "anthropic-key",
    title: "Anthropic API key hard-coded in source",
    re: /\bsk-ant-[A-Za-z0-9_-]{24,}\b/g,
    provider: "Anthropic",
  },
  {
    id: "github-token",
    title: "GitHub token hard-coded in source",
    re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{22,}\b/g,
    provider: "GitHub",
  },
  {
    id: "aws-access-key",
    title: "AWS access key hard-coded in source",
    re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    provider: "AWS",
  },
  {
    id: "stripe-live-key",
    title: "Stripe live secret key hard-coded in source",
    re: /\b[sr]k_live_[0-9A-Za-z]{24,}\b/g,
    provider: "Stripe",
  },
  {
    id: "google-api-key",
    title: "Google API key hard-coded in source",
    re: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    provider: "Google",
  },
  {
    id: "slack-token",
    title: "Slack token hard-coded in source",
    re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
    provider: "Slack",
  },
  {
    id: "sendgrid-key",
    title: "SendGrid API key hard-coded in source",
    re: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g,
    provider: "SendGrid",
  },
  {
    id: "private-key-block",
    title: "Private key block committed to the repo",
    re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/g,
    provider: "private",
  },
  {
    id: "db-connection-string",
    title: "Database URL with a password committed",
    re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqps?):\/\/[^:\s'"`<>]+:[^@\s'"`<>]+@[^\s'"`<>]+/g,
    provider: "database",
  },
];

const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;

interface JwtPayload {
  role?: string;
  [key: string]: unknown;
}

export function decodeJwtPayload(token: string): JwtPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = atob(padded);
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === "object" ? (parsed as JwtPayload) : null;
  } catch {
    return null;
  }
}

function looksLikeProviderToken(value: string): boolean {
  return /^(?:sk-|ghp_|gho_|ghu_|ghs_|ghr_|github_pat_|AKIA|ASIA|AIza|xox[baprs]-|SG\.|[sr]k_live_|eyJ|-----BEGIN)/.test(
    value,
  );
}

function articleFor(word: string): string {
  return /^[aeiou]/i.test(word) ? "An" : "A";
}

function providerEnvName(provider: string): string {
  return provider.toUpperCase().replace(/[^A-Z]+/g, "_").replace(/^_+|_+$/g, "");
}

function tokenFix(provider: string, exposed: boolean): string {
  const envName = providerEnvName(provider);
  if (exposed) {
    return [
      `// 1. Rotate the key in your ${provider} dashboard — assume it is compromised.`,
      "// 2. Delete it from the client code and call the provider from a server route.",
      "// 3. Keep the key in a server-only variable (never VITE_ / NEXT_PUBLIC_):",
      `const ${envName}_API_KEY = process.env.${envName}_API_KEY;`,
    ].join("\n");
  }
  return [
    `// 1. Rotate the key in your ${provider} dashboard — git history keeps old copies.`,
    "// 2. Move it into .env (which must be in .gitignore) and read it at runtime:",
    `const ${envName}_API_KEY = process.env.${envName}_API_KEY;`,
    "// 3. Purge it from history with git filter-repo before making the repo public.",
  ].join("\n");
}

export function secretsRules(files: ProjectFile[]): Finding[] {
  const findings: Finding[] = [];
  const hasCommittedEnv = files.some((f) => isEnvFile(f.path));

  for (const file of files) {
    const content = file.content;
    const exposed = isClientExposed(file.path);
    const envFile = isEnvFile(file.path);
    const exampleEnv = isExampleEnvFile(file.path);

    // A. Provider-shaped tokens and private keys, in any non-test file.
    if (!isTestFile(file.path) && !exampleEnv) {
      for (const rule of TOKEN_RULES) {
        for (const m of matches(rule.re, content)) {
          const value = m[0];
          if (isPlaceholder(value)) continue;
          const line = lineNumberAt(content, m.index);
          const isDb = rule.id === "db-connection-string";
          const inEnv = envFile;

          let severity: Finding["severity"] = "critical";
          let denyReason: string;
          let fix = tokenFix(rule.provider, exposed && !isDb);

          if (isDb) {
            severity = "high";
            denyReason = exposed
              ? "A database connection string with a username and password is readable in a file that ships to the browser. Anyone can connect straight to the database."
              : "A database connection string with a username and password is committed to the repository. Anyone with repo access can connect straight to the database.";
            fix = [
              "// 1. Rotate the database password now — treat it as leaked.",
              "// 2. Keep the URL in a server-only variable:",
              "const DATABASE_URL = process.env.DATABASE_URL;",
              "// 3. Never prefix it with VITE_ / NEXT_PUBLIC_.",
            ].join("\n");
          } else if (inEnv) {
            denyReason = `${articleFor(rule.provider)} ${rule.provider} credential is sitting in a committed .env file. Once it is in git, deleting the line later does not remove it from history.`;
          } else if (exposed) {
            denyReason = `${articleFor(rule.provider)} ${rule.provider} credential is hard-coded in a file that is bundled into your front-end, so every visitor can read it in the page source. Anyone with this key can use your ${rule.provider} account at your expense.`;
          } else {
            denyReason = `${articleFor(rule.provider)} ${rule.provider} credential is hard-coded in your repository. Anyone with access to the code (or the git history once it is public) can use it.`;
          }

          findings.push(
            buildFinding({
              ruleId: rule.id,
              title: rule.title,
              severity,
              category: "secrets",
              path: file.path,
              line,
              snippet: snippetAround(content, m.index, value.length, [value]),
              evidence: `${rule.provider} credential · ${redactValue(value)}`,
              why: denyReason,
              fix,
              fixLanguage: "ts",
              clientExposed: exposed,
            }),
          );
        }
      }
    }

    // B. Supabase service_role JWTs (decoded, never printed in full).
    for (const m of matches(JWT_RE, content)) {
      const token = m[0];
      if (isPlaceholder(token)) continue;
      const payload = decodeJwtPayload(token);
      if (!payload || payload.role !== "service_role") continue;
      const line = lineNumberAt(content, m.index);
      findings.push(
        buildFinding({
          ruleId: "supabase-service-role-key",
          title: "Supabase service_role key exposed",
          severity: "critical",
          category: "secrets",
          path: file.path,
          line,
          snippet: snippetAround(content, m.index, token.length, [token]),
          evidence: `JWT role: service_role · ${redactValue(token)}`,
          why: exposed
            ? "This JWT carries the service_role claim, which ignores Row Level Security, and it sits in a file that ships to the browser. Every visitor can read it and read, edit or delete every row in your database."
            : "This JWT carries the service_role claim, which ignores Row Level Security. Keeping it anywhere near client code or a committed file risks exposing your entire database.",
          fix: [
            "// service_role bypasses Row Level Security. Never use it in the browser.",
            "// 1. Rotate the JWT secret: Supabase → Project Settings → API → JWT Settings.",
            "// 2. On the client use only the anon / publishable key:",
            "createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);",
            "// 3. Do admin work in an Edge Function / server route with RLS-friendly checks.",
          ].join("\n"),
          fixLanguage: "ts",
          clientExposed: exposed,
        }),
      );
    }

    // C. Service-role naming in client code (e.g. VITE_...SERVICE_ROLE_KEY usage).
    if (exposed && !envFile && !isTestFile(file.path)) {
      const serviceRe = /\b(?:[A-Z_]*SUPABASE_SERVICE_ROLE(?:_KEY)?|service_role)\b/g;
      for (const m of matches(serviceRe, content)) {
        const line = lineNumberAt(content, m.index);
        const text = lineOf(content, line);
        if (isCommentLine(text)) continue;
        findings.push(
          buildFinding({
            ruleId: "service-role-in-client",
            title: "Service-role Supabase key referenced in client code",
            severity: "critical",
            category: "secrets",
            path: file.path,
            line,
            snippet: snippetAround(content, m.index, m[0].length, [], 140),
            evidence: `Reference: ${m[0]}`,
            why: "The service_role key bypasses Row Level Security. Referencing it from a client-side file means it will end up in the JavaScript bundle that every visitor downloads.",
            fix: [
              "// Client code gets the anon key only; RLS decides what it can read.",
              "const supabase = createClient(",
              "  import.meta.env.VITE_SUPABASE_URL,",
              "  import.meta.env.VITE_SUPABASE_ANON_KEY,",
              ");",
              "// Run privileged queries from an Edge Function or server route instead.",
            ].join("\n"),
            fixLanguage: "ts",
            clientExposed: true,
          }),
        );
      }
    }

    // D. Generic hard-coded credentials (for files that are not env files).
    if (!envFile && !exampleEnv && !isTestFile(file.path)) {
      const genericRe =
        /\b(api[_-]?key|apikey|client[_-]?secret|access[_-]?token|auth[_-]?token|password|passwd|private[_-]?key)\b\s*[:=]\s*(['"`])([^'"`\n]{12,})\2/gi;
      for (const m of matches(genericRe, content)) {
        const value = m[3];
        const line = lineNumberAt(content, m.index);
        const text = lineOf(content, line);
        if (isCommentLine(text)) continue;
        if (looksLikeProviderToken(value)) continue;
        if (/^(?:process\.env|import\.meta\.env|os\.environ|env\.|\$\{|\{\{|<|!\[)/.test(value)) continue;
        if (isPlaceholder(value)) continue;
        if (shannonEntropy(value) < 3.3) continue;
        findings.push(
          buildFinding({
            ruleId: "hardcoded-credential",
            title: exposed
              ? "Hard-coded credential in a client file"
              : "Hard-coded credential in source",
            severity: exposed ? "high" : "medium",
            category: "secrets",
            path: file.path,
            line,
            snippet: snippetAround(content, m.index, m[0].length, [value, m[0]]),
            evidence: `Credential · ${redactValue(value)}`,
            why: exposed
              ? `The "${m[1]}" value is hard-coded in code that ships to the browser. It is visible in the bundle and can be used by anyone who opens DevTools.`
              : `The "${m[1]}" value is committed in source. Once the repo is public (or shared) it is readable by anyone and survives in git history.`,
            fix: [
              "// Read it from the environment and keep it out of git:",
              "// .env  (add .env to .gitignore)",
              "MY_SECRET=replace-me",
              "",
              "// code (server-side only)",
              "const secret = process.env.MY_SECRET;",
            ].join("\n"),
            fixLanguage: "ts",
            clientExposed: exposed,
          }),
        );
      }
    }

    // E. Committed .env files.
    if (envFile) {
      const lines = content.split(/\r?\n/);
      const keys: string[] = [];
      let firstKeyLine = 0;
      let firstKeyText = "";
      lines.forEach((raw, idx) => {
        const m = raw.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!m) return;
        keys.push(m[1]);
        if (!firstKeyLine) {
          firstKeyLine = idx + 1;
          const val = m[2].trim().replace(/^['"]|['"]$/g, "");
          firstKeyText = `${m[1]}=${val ? redactValue(val) : '""'}`;
        }
      });
      findings.push(
        buildFinding({
          ruleId: "env-file-committed",
          title: `Committed env file (.env) exposes ${keys.length || "environment"} variable${keys.length === 1 ? "" : "s"}`,
          severity: "high",
          category: "secrets",
          path: file.path,
          line: Math.max(1, firstKeyLine),
          snippet: firstKeyText || ".env",
          evidence: keys.length ? `Variables: ${keys.slice(0, 6).join(", ")}${keys.length > 6 ? "…" : ""}` : undefined,
          why: "Environment files belong outside git. Every value in this file is already in your repository history, and any variable prefixed with VITE_, NEXT_PUBLIC_ or REACT_APP_ is baked into the public bundle as well.",
          fix: [
            "git rm --cached .env",
            "printf '\\n# local secrets\\n.env\\n.env.local\\n' >> .gitignore",
            "git commit -m 'chore: stop tracking env files'",
            "cp .env .env.example   # then replace values with placeholders and commit that",
          ].join("\n"),
          fixLanguage: "bash",
          clientExposed: false,
        }),
      );
    }

    // F. Sensitive values behind public env prefixes (VITE_, NEXT_PUBLIC_ ...).
    if (/\.env(\..+)?$/i.test(file.path) || exampleEnv) {
      const exposedPrefix = /^(VITE_|NEXT_PUBLIC_|REACT_APP_|PUBLIC_|GATSBY_|EXPO_PUBLIC_|NUXT_PUBLIC_)/;
      const sensitive = /(SECRET|SERVICE_ROLE|PRIVATE|PASSWORD|PASSWD|ACCESS_KEY|AUTH_TOKEN|API_KEY|TOKEN|CREDENTIAL)/;
      const safe = /(ANON|PUBLISHABLE|FIREBASE_API_KEY|GOOGLE_MAPS|MAPS_API|MAPBOX|POSTHOG|SENTRY_DSN|SUPABASE_URL|SITE_URL|APP_URL|GA_ID|MEASUREMENT_ID|SUPABASE_ANON)/;
      content.split(/\r?\n/).forEach((raw, idx) => {
        const m = raw.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!m) return;
        const key = m[1];
        if (!exposedPrefix.test(key)) return;
        if (!sensitive.test(key)) return;
        if (safe.test(key)) return;
        const val = m[2].trim().replace(/^['"]|['"]$/g, "");
        const placeholder = !val || isPlaceholder(val);
        // In an example file a placeholder is fine; in a real env file any value is risky.
        if (exampleEnv && placeholder) return;
        if (!exampleEnv && placeholder) return;
        const prefix = key.match(exposedPrefix)?.[1] ?? "VITE_";
        findings.push(
          buildFinding({
            ruleId: "client-secret-env-var",
            title: `${key} is exposed to every browser`,
            severity: "high",
            category: "secrets",
            path: file.path,
            line: idx + 1,
            snippet: `${key}=${redactValue(val)}`,
            evidence: `${prefix} variables are inlined at build time`,
            why: `${prefix} variables are not secret: the bundler inlines them into the JavaScript your visitors download. Anyone can read ${key} from DevTools and reuse it.`,
            fix: [
              `# 1. Rename it without the public prefix so it stays server-side:`,
              `${key.replace(exposedPrefix, "")}=replace-me   # server-only env, no VITE_/NEXT_PUBLIC_`,
              "",
              "// 2. Call the provider from a server route / Edge Function and return only what the UI needs.",
            ].join("\n"),
            fixLanguage: "bash",
            clientExposed: true,
          }),
        );
      });
    }
  }

  // G. .gitignore does not cover .env files, while the project uses them.
  if (hasCommittedEnv || files.some((f) => f.path === ".env.example" || f.path === ".env.sample")) {
    const gitignore = files.find((f) => /^(?:.*\/)?\.gitignore$/.test(f.path) && !f.path.includes("/"));
    const ignoreText = gitignore?.content ?? "";
    const ignoresEnv =
      /(^|\n)\s*\*?\.env(\.\*|\.local|\.\*\.local|\/?)?\s*(\n|$)/m.test(ignoreText) &&
      !/^\s*!\.env(?:\.local)?\s*$/m.test(ignoreText);
    if (!ignoresEnv) {
      findings.push(
        buildFinding({
          ruleId: "gitignore-missing-env",
          title: ".gitignore does not cover .env files",
          severity: "medium",
          category: "readiness",
          path: gitignore ? gitignore.path : ".gitignore",
          line: 1,
          snippet: gitignore ? lineOf(gitignore.content, 1) || ".gitignore" : "missing .gitignore",
          why: "Your project uses .env files but .gitignore does not exclude them. The next committed secret is one `git add .` away.",
          fix: [
            "# .gitignore",
            ".env",
            ".env.*",
            "!.env.example",
          ].join("\n"),
          fixLanguage: "bash",
          clientExposed: false,
        }),
      );
    }
  }

  return findings;
}
