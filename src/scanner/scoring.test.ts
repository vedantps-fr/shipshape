import { describe, expect, it } from "vitest";
import { fetchGitHubRepo, GitHubError, parseRepoUrl } from "./github";
import { summarize, verdictFor } from "./scoring";
import type { Finding } from "./types";

function makeFinding(partial: Partial<Finding>): Finding {
  return {
    id: partial.id ?? `x:${Math.random()}`,
    ruleId: "test-rule",
    title: "Test finding",
    severity: "low",
    category: "config",
    path: "src/a.ts",
    line: 1,
    snippet: "x",
    why: "why",
    fix: "fix",
    fixLanguage: "ts",
    clientExposed: false,
    ...partial,
  };
}

describe("summarize", () => {
  it("gives a clean project a perfect score", () => {
    const s = summarize([]);
    expect(s.score).toBe(100);
    expect(s.total).toBe(0);
    expect(s.verdict.label).toBe("Clear for takeoff");
    expect(s.verdict.tone).toBe("pass");
    expect(s.categories.secrets.score).toBe(100);
  });

  it("weights severities: critical 12, high 6, medium 3, low 1", () => {
    const s = summarize([
      makeFinding({ severity: "critical", category: "secrets" }),
      makeFinding({ severity: "high", category: "data" }),
      makeFinding({ severity: "medium", category: "injection" }),
      makeFinding({ severity: "low", category: "readiness" }),
    ]);
    expect(s.score).toBe(100 - 12 - 6 - 3 - 1);
    expect(s.counts).toEqual({ critical: 1, high: 1, medium: 1, low: 1 });
    expect(s.categories.secrets).toEqual({ score: 88, count: 1 });
    expect(s.categories.data).toEqual({ score: 94, count: 1 });
    expect(s.categories.injection).toEqual({ score: 97, count: 1 });
    expect(s.categories.readiness).toEqual({ score: 99, count: 1 });
    expect(s.categories.config).toEqual({ score: 100, count: 0 });
  });

  it("never goes below zero and floors each category at zero", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      makeFinding({ id: `c${i}`, severity: "critical", category: "secrets" }),
    );
    const s = summarize(many);
    expect(s.score).toBe(0);
    expect(s.categories.secrets.score).toBe(0);
    expect(s.verdict.tone).toBe("fail");
  });

  it("any critical issue means Grounded, even with a high score", () => {
    const s = summarize([makeFinding({ severity: "critical" })]);
    expect(s.score).toBe(88);
    expect(s.verdict.label).toBe("Grounded");
    expect(s.verdict.tone).toBe("fail");
  });

  it("bands scores into warn and pass when there are no criticals", () => {
    expect(verdictFor(85, { critical: 0, high: 0, medium: 0, low: 0 }).tone).toBe("pass");
    expect(verdictFor(84, { critical: 0, high: 0, medium: 0, low: 0 }).tone).toBe("warn");
    expect(verdictFor(60, { critical: 0, high: 0, medium: 0, low: 0 }).tone).toBe("warn");
    expect(verdictFor(59, { critical: 0, high: 0, medium: 0, low: 0 }).tone).toBe("fail");
  });

  it("score increases as findings are resolved", () => {
    const findings = [
      makeFinding({ id: "a", severity: "critical", category: "secrets" }),
      makeFinding({ id: "b", severity: "high", category: "data" }),
      makeFinding({ id: "c", severity: "medium", category: "injection" }),
    ];
    const before = summarize(findings).score;
    const after = summarize(findings.slice(1)).score;
    expect(after).toBeGreaterThan(before);
    expect(after - before).toBe(12);
  });
});

describe("parseRepoUrl", () => {
  it("parses full URLs, .git suffix, www. and branches", () => {
    expect(parseRepoUrl("https://github.com/vedantps-fr/sift")).toEqual({ owner: "vedantps-fr", repo: "sift", branch: undefined });
    expect(parseRepoUrl("github.com/owner/repo.git")).toEqual({ owner: "owner", repo: "repo", branch: undefined });
    expect(parseRepoUrl("https://www.github.com/owner/repo/tree/feature/login")).toEqual({
      owner: "owner",
      repo: "repo",
      branch: "feature/login",
    });
    expect(parseRepoUrl("https://github.com/owner/repo/tree/dev")).toEqual({ owner: "owner", repo: "repo", branch: "dev" });
    expect(parseRepoUrl("https://github.com/owner/repo?tab=readme")).toEqual({ owner: "owner", repo: "repo", branch: undefined });
  });

  it("parses owner/repo shorthand", () => {
    expect(parseRepoUrl("owner/repo")).toEqual({ owner: "owner", repo: "repo" });
    expect(parseRepoUrl("  owner/repo  ")).toEqual({ owner: "owner", repo: "repo" });
  });

  it("rejects junk and non-GitHub URLs", () => {
    for (const bad of ["", "hello world", "https://gitlab.com/owner/repo", "https://github.com/only-owner", "owner/repo/extra", "."]) {
      expect(parseRepoUrl(bad), bad).toBeNull();
    }
  });
});

describe("fetchGitHubRepo error handling", () => {
  it("rejects invalid input before touching the network", async () => {
    await expect(fetchGitHubRepo("not a repo")).rejects.toMatchObject({ kind: "invalid" });
    await expect(fetchGitHubRepo("https://gitlab.com/a/b")).rejects.toBeInstanceOf(GitHubError);
  });
});
