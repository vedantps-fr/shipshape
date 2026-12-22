import { describe, expect, it } from "vitest";
import { finding, hasRule, scan } from "./test-helpers";

const CLEAN_BASE: Record<string, string> = {
  "README.md": "# App\n\nnpm install\nnpm run dev",
  LICENSE: "MIT",
  "package.json": "{}",
  "package-lock.json": "{}",
  "src/app.test.ts": "it('ok', () => {})",
};

describe("Supabase Row Level Security", () => {
  it("flags a table created without RLS", () => {
    const res = scan({
      "supabase/schema.sql": [
        "create table public.notes (",
        "  id uuid primary key,",
        "  user_id uuid not null",
        ");",
      ].join("\n"),
    });
    const f = finding(res, "supabase-rls-missing");
    expect(f?.severity).toBe("high");
    expect(f?.title).toBe('Row Level Security is off for "notes"');
    expect(f?.path).toBe("supabase/schema.sql");
    expect(f?.fix).toContain("alter table public.notes enable row level security;");
  });

  it("accepts RLS enabled in a different SQL file", () => {
    const res = scan({
      "supabase/schema.sql": "create table public.notes (id uuid primary key, user_id uuid);",
      "supabase/migrations/002_rls.sql": "ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;",
    });
    expect(hasRule(res, "supabase-rls-missing")).toBe(false);
  });

  it("handles quoted names and if-not-exists", () => {
    const res = scan({
      "db/schema.sql": 'create table if not exists "public"."flashcards" (id int);',
    });
    expect(finding(res, "supabase-rls-missing")?.title).toBe('Row Level Security is off for "flashcards"');
  });

  it("flags policies that use true", () => {
    const res = scan({
      "supabase/policies.sql": [
        'create policy "public read"',
        "  on public.flashcards for select",
        "  using (true);",
      ].join("\n"),
    });
    const f = finding(res, "supabase-policy-always-true");
    expect(f?.severity).toBe("high");
    expect(f?.title).toBe('Supabase policy "public read" allows every row');
    expect(f?.evidence).toBe("Policy on public.flashcards");
  });

  it("flags with check (true) too", () => {
    const res = scan({
      "supabase/p.sql": 'create policy "w" on public.notes for insert with check (true);',
    });
    expect(hasRule(res, "supabase-policy-always-true")).toBe(true);
  });

  it("ignores policies scoped to auth.uid()", () => {
    const res = scan({
      "supabase/policies.sql": [
        'create policy "own notes" on public.notes for select',
        "  using (auth.uid() = user_id);",
      ].join("\n"),
    });
    expect(hasRule(res, "supabase-policy-always-true")).toBe(false);
  });
});

describe("Firebase rules", () => {
  it("flags open write rules as critical", () => {
    const res = scan({
      "firestore.rules": [
        "rules_version = '2';",
        "service cloud.firestore {",
        "  match /databases/{database}/documents {",
        "    match /{document=**} {",
        "      allow read, write: if true;",
        "    }",
        "  }",
        "}",
      ].join("\n"),
    });
    const f = finding(res, "firebase-open-rules");
    expect(f?.severity).toBe("critical");
    expect(f?.title).toBe("Firebase rules let anyone write");
    expect(f?.line).toBe(5);
  });

  it("flags open read rules as high", () => {
    const res = scan({ "firestore.rules": "allow read: if true;" });
    const f = finding(res, "firebase-open-rules");
    expect(f?.severity).toBe("high");
    expect(f?.title).toBe("Firebase rules let anyone read");
  });

  it("flags JSON database rules with .write: true", () => {
    const res = scan({
      "database.rules.json": '{\n  "rules": {\n    ".read": true,\n    ".write": false\n  }\n}',
    });
    const f = finding(res, "firebase-open-rules");
    expect(f?.title).toBe("Firebase database rules let anyone read");
    expect(f?.line).toBe(3);
    expect(res.findings.filter((x) => x.ruleId === "firebase-open-rules")).toHaveLength(1);
  });

  it("ignores rules that require auth", () => {
    const res = scan({
      "firestore.rules": "allow read, write: if request.auth != null;",
      "database.rules.json": '{"rules": {".read": "auth != null"}}',
    });
    expect(hasRule(res, "firebase-open-rules")).toBe(false);
  });
});

describe("CORS", () => {
  it("flags wildcard Access-Control-Allow-Origin in API code", () => {
    const res = scan({
      "api/feedback.ts": 'res.setHeader("Access-Control-Allow-Origin", "*");',
    });
    const f = finding(res, "cors-wildcard");
    expect(f?.severity).toBe("medium");
    expect(f?.clientExposed).toBe(false);
    expect(f?.path).toBe("api/feedback.ts");
  });

  it("raises severity when credentials are enabled", () => {
    const res = scan({
      "server/app.ts": [
        "app.use(cors({ origin: '*', credentials: true }));",
      ].join("\n"),
    });
    const f = finding(res, "cors-wildcard");
    expect(f?.severity).toBe("high");
    expect(f?.title).toBe("CORS allows every origin with credentials");
  });

  it("ignores an explicit origin allowlist", () => {
    const res = scan({
      "server/app.ts": "app.use(cors({ origin: 'https://myapp.example' }));",
    });
    expect(hasRule(res, "cors-wildcard")).toBe(false);
  });
});

describe("Firebase Admin in client code", () => {
  it("flags firebase-admin imported in a bundled file", () => {
    const res = scan({
      "src/lib/admin.ts": 'import { cert } from "firebase-admin/app";',
    });
    const f = finding(res, "firebase-admin-in-client");
    expect(f?.severity).toBe("critical");
    expect(f?.clientExposed).toBe(true);
  });

  it("allows firebase-admin in server files", () => {
    const res = scan({
      "server/admin.ts": 'import { cert } from "firebase-admin/app";',
    });
    expect(hasRule(res, "firebase-admin-in-client")).toBe(false);
  });
});

describe("baseline", () => {
  it("keeps a clean project clean", () => {
    const res = scan({
      ...CLEAN_BASE,
      "src/App.tsx": "export default function App() { return <h1>Hello</h1>; }",
      "supabase/migrations/001.sql": [
        "create table public.notes (id uuid primary key, user_id uuid);",
        "alter table public.notes enable row level security;",
        'create policy "own" on public.notes for select using (auth.uid() = user_id);',
      ].join("\n"),
    });
    expect(res.findings).toHaveLength(0);
    expect(res.summary.score).toBe(100);
    expect(res.summary.verdict.label).toBe("Clear for takeoff");
  });
});
