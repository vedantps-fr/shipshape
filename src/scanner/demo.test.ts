import { describe, expect, it } from "vitest";
import { DEMO_REPO } from "./demo";
import { scanProject } from "./engine";

const result = scanProject(DEMO_REPO);
const byRule = (ruleId: string) => result.findings.filter((f) => f.ruleId === ruleId);

describe("demo repo (StudyBuddy)", () => {
  it("scans every demo file", () => {
    expect(result.filesScanned).toBe(DEMO_REPO.files.length);
    expect(result.linesScanned).toBeGreaterThan(120);
  });

  it("finds the planted critical issues", () => {
    const service = byRule("supabase-service-role-key");
    expect(service).toHaveLength(1);
    expect(service[0].path).toBe("src/lib/supabase.ts");
    expect(service[0].clientExposed).toBe(true);
    expect(service[0].severity).toBe("critical");

    const openai = byRule("openai-key");
    expect(openai).toHaveLength(1);
    expect(openai[0].path).toBe(".env");
    expect(openai[0].severity).toBe("critical");
  });

  it("finds the data-access issues", () => {
    const rls = byRule("supabase-rls-missing");
    expect(rls.map((f) => f.evidence).sort()).toEqual([
      "Table: public.flashcards",
      "Table: public.notes",
    ]);
    expect(byRule("supabase-policy-always-true")).toHaveLength(1);
  });

  it("finds secrets, sinks and config issues", () => {
    expect(byRule("env-file-committed")).toHaveLength(1);
    expect(byRule("client-secret-env-var").map((f) => f.title)).toEqual([
      "VITE_OPENAI_API_KEY is exposed to every browser",
    ]);
    expect(byRule("dangerous-html")).toHaveLength(1);
    expect(byRule("eval-call")).toHaveLength(1);
    expect(byRule("cors-wildcard")).toHaveLength(1);
    expect(byRule("gitignore-missing-env")).toHaveLength(1);
  });

  it("does not flag the anon key or clean files", () => {
    // The anon JWT is public by design; only the service_role one should fire.
    expect(byRule("supabase-service-role-key")).toHaveLength(1);
    expect(result.findings.some((f) => f.path === "src/App.tsx")).toBe(false);
    expect(result.findings.some((f) => f.path === "package.json" && f.ruleId !== "no-lockfile")).toBe(false);
  });

  it("finds the launch-readiness nits", () => {
    expect(byRule("readme-no-run-instructions")).toHaveLength(1);
    expect(byRule("target-blank-noopener")).toHaveLength(1);
    expect(byRule("no-tests")).toHaveLength(1);
    expect(byRule("no-license")).toHaveLength(1);
    expect(byRule("no-env-example")).toHaveLength(1);
    expect(byRule("no-lockfile")).toHaveLength(1);
  });

  it("produces a grounded verdict with every category represented", () => {
    expect(result.summary.verdict.tone).toBe("fail");
    expect(result.summary.verdict.label).toBe("Grounded");
    expect(result.summary.counts.critical).toBe(2);
    expect(result.summary.counts.high).toBeGreaterThanOrEqual(5);
    expect(result.summary.score).toBeGreaterThan(0);
    expect(result.summary.score).toBeLessThan(60);
    for (const category of ["secrets", "data", "injection", "config", "readiness"] as const) {
      expect(result.summary.categories[category].count).toBeGreaterThan(0);
      expect(result.summary.categories[category].score).toBeLessThan(100);
    }
  });

  it("sorts critical findings first and never prints a full secret", () => {
    expect(result.findings[0].severity).toBe("critical");
    expect(result.findings[result.findings.length - 1].severity).toBe("low");
    for (const finding of result.findings) {
      expect(finding.snippet).not.toContain("shipshapeDemoKeyNotReal7Qm2Xr9Tk4Vb");
      expect(finding.snippet).not.toContain("eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRlbW9wcm9qIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsIm");
    }
  });

  it("gives every finding a unique id, a line number and a fix", () => {
    const ids = result.findings.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const finding of result.findings) {
      expect(finding.line).toBeGreaterThan(0);
      expect(finding.why.length).toBeGreaterThan(30);
      expect(finding.fix.length).toBeGreaterThan(10);
      expect(finding.path.length).toBeGreaterThan(0);
    }
  });
});
