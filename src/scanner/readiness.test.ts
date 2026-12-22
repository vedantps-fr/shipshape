import { describe, expect, it } from "vitest";
import { finding, hasRule, scan } from "./test-helpers";

describe("README checks", () => {
  it("flags a missing README as medium", () => {
    const res = scan({ "src/index.ts": "export const x = 1;" });
    const f = finding(res, "readme-missing");
    expect(f?.severity).toBe("medium");
    expect(f?.path).toBe("README.md");
    expect(f?.fix).toContain("npm install");
  });

  it("flags a README with no way to run the app", () => {
    const res = scan({ "README.md": "# My App\n\nA cool app." });
    const f = finding(res, "readme-no-run-instructions");
    expect(f?.severity).toBe("low");
    expect(f?.snippet).toBe("# My App");
  });

  it("accepts a README with install/run instructions", () => {
    const res = scan({ "README.md": "# My App\n\n```bash\npnpm install\npnpm dev\n```" });
    expect(hasRule(res, "readme-no-run-instructions")).toBe(false);
    expect(hasRule(res, "readme-missing")).toBe(false);
  });
});

describe(".env.example", () => {
  it("asks for an example file when code reads env vars", () => {
    const res = scan({ "src/config.ts": "export const url = import.meta.env.VITE_API_URL;" });
    const f = finding(res, "no-env-example");
    expect(f?.severity).toBe("low");
    expect(f?.fix).toContain("VITE_SUPABASE_URL=");
  });

  it("is satisfied by .env.example / .env.sample", () => {
    const res = scan({
      "src/config.ts": "export const url = import.meta.env.VITE_API_URL;",
      ".env.example": "VITE_API_URL=",
    });
    expect(hasRule(res, "no-env-example")).toBe(false);
  });

  it("does not fire when the project does not use env vars", () => {
    const res = scan({ "src/index.ts": "export const x = 1;" });
    expect(hasRule(res, "no-env-example")).toBe(false);
  });
});

describe("tests, licence and lockfile", () => {
  it("flags a project with no tests", () => {
    const res = scan({ "src/index.ts": "export const x = 1;" });
    const f = finding(res, "no-tests");
    expect(f?.severity).toBe("low");
    expect(f?.path).toBe("(project)");
  });

  it("is satisfied by a tests/ folder or a spec file", () => {
    expect(hasRule(scan({ "tests/app.ts": "expect(1).toBe(1);" }), "no-tests")).toBe(false);
    expect(hasRule(scan({ "src/app.spec.tsx": "it('works', () => {})" }), "no-tests")).toBe(false);
    expect(hasRule(scan({ "src/__tests__/util.ts": "export {};" }), "no-tests")).toBe(false);
  });

  it("flags a missing licence", () => {
    const res = scan({ "src/index.ts": "export const x = 1;" });
    expect(finding(res, "no-license")?.path).toBe("LICENSE");
    expect(hasRule(scan({ "LICENSE": "MIT", "src/index.ts": "x" }), "no-license")).toBe(false);
    expect(hasRule(scan({ "LICENSE.md": "MIT", "src/index.ts": "x" }), "no-license")).toBe(false);
  });

  it("flags a manifest without a lockfile", () => {
    const res = scan({ "package.json": "{}", "src/index.ts": "x" });
    const f = finding(res, "no-lockfile");
    expect(f?.severity).toBe("low");
    expect(f?.path).toBe("package-lock.json");
  });

  it("accepts any common lockfile", () => {
    for (const lock of ["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb", "bun.lock"]) {
      const res = scan({ "package.json": "{}", [lock]: "x", "src/index.ts": "x" });
      expect(hasRule(res, "no-lockfile"), lock).toBe(false);
    }
  });

  it("does not ask for a lockfile when there is no manifest", () => {
    const res = scan({ "src/index.ts": "x" });
    expect(hasRule(res, "no-lockfile")).toBe(false);
  });
});

describe("imports", () => {
  it("normalises windows paths and ignores unreadable file shapes", () => {
    const res = scan([{ path: "src\\components\\A.tsx", content: '<div dangerouslySetInnerHTML={{ __html: x }} />' }]);
    expect(res.findings.some((f) => f.path === "src/components/A.tsx" && f.ruleId === "dangerous-html")).toBe(true);
  });
});
