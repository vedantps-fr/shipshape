import { describe, expect, it } from "vitest";
import { decodeJwtPayload } from "./rules/secrets";
import { buildFixKit } from "./report";
import { finding, hasRule, makeInput, scan } from "./test-helpers";

const B64_HEADER = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
const B64_SERVICE =
  "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRlbW9wcm9qIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoyMDAwMDAwMDAwfQ";
const B64_ANON =
  "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRlbW9wcm9qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MjAwMDAwMDAwMH0";
const SIG = "c2hpcHNoYXBlLWRlbW8tc2lnbmF0dXJlLTAwMDE";
const SERVICE_JWT = [B64_HEADER, B64_SERVICE, SIG].join(".");
const ANON_JWT = [B64_HEADER, B64_ANON, SIG].join(".");
// Fake keys are assembled at runtime so the repo never holds a token-shaped literal.
const FAKE_OPENAI = ["sk", "proj", "abc123def456ghi789jkl012mno345pqr"].join("-");
const FAKE_OPENAI_X = ["sk", "proj", "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"].join("-");

function key(prefix: string, body = "shipshapeDemoKeyNotReal7Qm2Xr9Tk4Vb"): string {
  return [prefix, body].join("");
}

describe("secret token rules", () => {
  it("flags an OpenAI key and marks client-exposed files", () => {
    const res = scan({ "src/lib/ai.ts": `export const key = "${key("sk-proj-")}";` });
    const f = finding(res, "openai-key");
    expect(f?.severity).toBe("critical");
    expect(f?.clientExposed).toBe(true);
    expect(f?.line).toBe(1);
    expect(f?.snippet).not.toContain("shipshapeDemoKeyNotReal7Qm2Xr9Tk4Vb");
    expect(f?.snippet).toContain("…");
  });

  it("flags server-side keys as critical too, but not as client-exposed", () => {
    const res = scan({ "lib/ai.ts": `const k = "${key("sk-ant-")}";` });
    const f = finding(res, "anthropic-key");
    expect(f?.severity).toBe("critical");
    expect(f?.clientExposed).toBe(false);
  });

  it("flags GitHub, AWS, Stripe, Google, Slack and SendGrid tokens", () => {
    const files = {
      "src/tokens.ts": [
        `const gh = "${"ghp"}_${"A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0"}";`,
        `const aws = "${"AKIA"}${"IOSFODNN7Q7R4T2X"}";`,
        `const stripe = "${"sk_live"}${"_"}${"51AbCdEfGhIjKlMnOpQrStUvWxYz012345"}";`,
        `const google = "${"AIza"}${"SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q"}";`,
        `const slack = "${"xoxb"}${"-"}${"123456789012-abcdefghijklmnop"}";`,
        `const sendgrid = "${"SG"}${"."}${"abcdefghijklmnop"}${"."}${"qrstuvwxyz0123456789ABCDEFG"}";`,
      ].join("\n"),
    };
    const res = scan(files);
    for (const rule of [
      "github-token",
      "aws-access-key",
      "stripe-live-key",
      "google-api-key",
      "slack-token",
      "sendgrid-key",
    ]) {
      expect(hasRule(res, rule), rule).toBe(true);
    }
    expect(finding(res, "github-token")?.line).toBe(1);
    expect(finding(res, "sendgrid-key")?.line).toBe(6);
  });

  it("flags private key blocks and database URLs with passwords", () => {
    const res = scan({
      "server/pem.ts": 'const key = `-----BEGIN RSA PRIVATE KEY-----\nMIIE...`;',
      "server/db.ts": 'const url = "postgresql://admin:s3cr3tPassw0rd@db.acme-corp.dev:5432/app";',
    });
    expect(finding(res, "private-key-block")?.severity).toBe("critical");
    const db = finding(res, "db-connection-string");
    expect(db?.severity).toBe("high");
    expect(db?.snippet).not.toContain("s3cr3tPassw0rd");
  });

  it("ignores placeholder values and examples", () => {
    const res = scan({
      "src/lib/ai.ts": [
        `const key = "${FAKE_OPENAI_X}";`,
        'const apiKey = "your_api_key_here_placeholder";',
        "const real = import.meta.env.VITE_API_KEY;",
      ].join("\n"),
    });
    expect(hasRule(res, "openai-key")).toBe(false);
    expect(hasRule(res, "hardcoded-credential")).toBe(false);
  });
});

describe("Supabase keys", () => {
  it("decodes a JWT payload", () => {
    expect(decodeJwtPayload(SERVICE_JWT)?.role).toBe("service_role");
    expect(decodeJwtPayload(ANON_JWT)?.role).toBe("anon");
    expect(decodeJwtPayload("not.a.jwt")).toBeNull();
  });

  it("flags a service_role JWT in client code as critical", () => {
    const res = scan({
      "src/lib/supabase.ts": [
        'import { createClient } from "@supabase/supabase-js";',
        `export const supabase = createClient("https://x.supabase.co", "${SERVICE_JWT}");`,
      ].join("\n"),
    });
    const f = finding(res, "supabase-service-role-key");
    expect(f?.severity).toBe("critical");
    expect(f?.clientExposed).toBe(true);
    expect(f?.line).toBe(2);
    expect(f?.evidence).toContain("service_role");
    expect(f?.snippet).not.toContain(SERVICE_JWT);
    expect(f?.fix).toContain("Rotate");
  });

  it("does not flag the public anon key", () => {
    const res = scan({
      "src/lib/supabase.ts": `export const key = "${ANON_JWT}";`,
    });
    expect(hasRule(res, "supabase-service-role-key")).toBe(false);
  });

  it("flags service-role variable names in client code", () => {
    const res = scan({
      "src/lib/admin.ts": "const key = import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY;",
    });
    const f = finding(res, "service-role-in-client");
    expect(f?.severity).toBe("critical");
    expect(f?.clientExposed).toBe(true);
  });

  it("does not flag service-role names in server-only files", () => {
    const res = scan({
      "server/admin.ts": "const key = process.env.SUPABASE_SERVICE_ROLE_KEY;",
    });
    expect(hasRule(res, "service-role-in-client")).toBe(false);
  });
});

describe("hard-coded credentials", () => {
  it("catches a generic password assignment in server code", () => {
    const res = scan({
      "server/auth.ts": 'const password = "Xk9#mP2vL8qR4tW7";',
    });
    const f = finding(res, "hardcoded-credential");
    expect(f?.severity).toBe("medium");
    expect(f?.clientExposed).toBe(false);
    expect(f?.snippet).not.toContain("Xk9#mP2vL8qR4tW7");
  });

  it("raises the severity when the credential ships to the browser", () => {
    const res = scan({
      "src/config.ts": 'export const apiKey = "Xk9mP2vL8qR4tW7zB3nQ";',
    });
    const f = finding(res, "hardcoded-credential");
    expect(f?.severity).toBe("high");
    expect(f?.clientExposed).toBe(true);
  });

  it("skips env lookups, weak values and provider tokens already covered", () => {
    const res = scan({
      "server/ok.ts": [
        "const password = process.env.DB_PASSWORD;",
        'const secret = "aaaaaaaaaaaaaaaaaaaa";',
        'const token = "short";',
        'const api_key = "changeme_changeme_changeme";',
      ].join("\n"),
    });
    expect(hasRule(res, "hardcoded-credential")).toBe(false);
  });

  it("does not double-report provider tokens through the generic rule", () => {
    const res = scan({ "lib/ai.ts": `const apiKey = "${key("sk-proj-")}";` });
    expect(hasRule(res, "openai-key")).toBe(true);
    expect(hasRule(res, "hardcoded-credential")).toBe(false);
  });

  it("ignores commented-out credentials", () => {
    const res = scan({ "server/auth.ts": '// const password = "Xk9#mP2vL8qR4tW7";' });
    expect(hasRule(res, "hardcoded-credential")).toBe(false);
  });
});

describe("env files", () => {
  it("flags a committed .env and lists the variable names", () => {
    const res = scan({
      ".env": ["VITE_SUPABASE_URL=https://x.supabase.co", `OPENAI_API_KEY=${key("sk-proj-")}`].join("\n"),
      "src/App.tsx": "export default function App() { return null; }",
    });
    const f = finding(res, "env-file-committed");
    expect(f?.severity).toBe("high");
    expect(f?.evidence).toContain("VITE_SUPABASE_URL");
    expect(f?.snippet).not.toContain("sk-proj-");
  });

  it("ignores .env.example / .env.sample / .env.template", () => {
    const res = scan({
      ".env.example": "VITE_API_URL=\nVITE_OPENAI_API_KEY=",
      ".env.sample": "VITE_API_URL=",
      ".env.template": "VITE_API_URL=",
      "README.md": "npm install\nnpm run dev",
      "package.json": "{}",
      "package-lock.json": "{}",
      "LICENSE": "MIT",
      "src/a.test.ts": "test('x', () => {})",
    });
    expect(hasRule(res, "env-file-committed")).toBe(false);
  });

  it("flags VITE_ secrets but allows public anon/publishable keys", () => {
    const res = scan({
      ".env.local": [
        "VITE_SUPABASE_URL=https://x.supabase.co",
        `VITE_OPENAI_API_KEY=${FAKE_OPENAI}`,
        "VITE_SUPABASE_ANON_KEY=public-anon-key-value-1234567890",
        "VITE_STRIPE_PUBLISHABLE_KEY=pk_test_1234567890abcdefghij",
        "VITE_SUPABASE_SERVICE_ROLE_KEY=super-secret-value-1234567890",
      ].join("\n"),
    });
    const titles = res.findings.filter((f) => f.ruleId === "client-secret-env-var").map((f) => f.title);
    expect(titles).toEqual([
      "VITE_OPENAI_API_KEY is exposed to every browser",
      "VITE_SUPABASE_SERVICE_ROLE_KEY is exposed to every browser",
    ]);
    expect(hasRule(res, "openai-key")).toBe(true);
  });

  it("flags .gitignore that does not ignore .env files", () => {
    const res = scan({
      ".env": "VITE_API_URL=https://api.example.com",
      ".gitignore": "node_modules\ndist\n",
      "src/a.ts": "export const x = import.meta.env.VITE_API_URL;",
    });
    const f = finding(res, "gitignore-missing-env");
    expect(f?.severity).toBe("medium");
    expect(f?.path).toBe(".gitignore");
    expect(f?.fix).toContain(".env");
  });

  it("does not flag a .gitignore that covers .env", () => {
    const res = scan({
      ".env": "VITE_API_URL=https://api.example.com",
      ".gitignore": "node_modules\n.env\n.env.*\n!.env.example\n",
      "src/a.ts": "export const x = import.meta.env.VITE_API_URL;",
    });
    expect(hasRule(res, "gitignore-missing-env")).toBe(false);
  });

  it("works when there is no .gitignore at all", () => {
    const res = scan({ ".env": "VITE_API_URL=https://api.example.com" });
    expect(finding(res, "gitignore-missing-env")?.snippet).toBe("missing .gitignore");
  });
});

describe("fix kit report", () => {
  it("builds a markdown report with priorities and resolved items", () => {
    const input = makeInput({ ".env": `OPENAI_API_KEY=${FAKE_OPENAI}` }, "demo");
    const res = scan(input.files);
    const first = res.findings[0];
    const md = buildFixKit(input, res);
    expect(md).toContain("# Shipshape pre-launch audit — demo");
    expect(md).toContain("## Priority fixes");
    expect(md).toContain("### 1. [CRITICAL]");
    expect(md).toContain(`- **Where:** \`${first.path}:${first.line}\``);
    expect(md).toContain("Suggested fix");
    expect(md).toContain("Generated by Shipshape");

    const after = buildFixKit(input, res, new Set([first.id]), new Date("2026-12-23T00:00:00Z"));
    expect(after).toContain("## Fixed during review");
    expect(after).toContain("- Scanned: 2026-12-23");
    expect(after).toContain("Open issues:");
  });

  it("celebrates when nothing is left open", () => {
    const input = makeInput({
      "README.md": "# Clean\n\nnpm install\nnpm run dev",
      LICENSE: "MIT",
      "src/clean.ts": "export const answer = 42;",
      "src/clean.test.ts": "import { expect, it } from 'vitest'; it('works', () => expect(42).toBe(42));",
    });
    const res = scan(input.files);
    expect(res.findings).toHaveLength(0);
    const md = buildFixKit(input, res, new Set());
    expect(md).toContain("## Nothing left to fix");
    expect(md).toContain("Every check passed. Ship it.");
  });
});
