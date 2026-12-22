import { buildFinding, isExampleEnvFile, isTestFile, normalizePath } from "../helpers";
import type { Finding, ProjectFile } from "../types";

const RUN_INSTRUCTIONS =
  /(npm|pnpm|yarn|bun)\s+(install|i|ci|run|dev|start|build)\b|pip\s+install|python\s+-m\s+\w|poetry\s+install|uv\s+(sync|run)|cargo\s+(run|build)|go\s+run|docker(?:\s+compose|-compose)|make\s+\w|deno\s+(run|task)|bundle\s+exec/i;

function basename(path: string): string {
  return normalizePath(path).split("/").pop() || "";
}

export function readinessRules(files: ProjectFile[]): Finding[] {
  const findings: Finding[] = [];
  const paths = files.map((f) => normalizePath(f.path));

  // 1. README present and useful.
  const readme = files.find((f) => /^readme(\.(md|mdx|txt))?$/i.test(normalizePath(f.path)));
  if (!readme) {
    findings.push(
      buildFinding({
        ruleId: "readme-missing",
        title: "No README — nobody can run this",
        severity: "medium",
        category: "readiness",
        path: "README.md",
        line: 1,
        snippet: "(file missing)",
        why: "There is no README at the root of the repo. Judges, users and future-you will open this repo and have no idea what it does or how to start it.",
        fix: [
          "# Project name",
          "One line on what it does and who it is for.",
          "",
          "## Run it",
          "npm install",
          "cp .env.example .env   # fill in the values",
          "npm run dev",
        ].join("\n"),
        fixLanguage: "md",
      }),
    );
  } else {
    const content = readme.content;
    const firstLine = content.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() ?? "(empty README)";
    const hasRun = RUN_INSTRUCTIONS.test(content);
    if (!content.trim() || !hasRun) {
      findings.push(
        buildFinding({
          ruleId: "readme-no-run-instructions",
          title: "README does not say how to run the app",
          severity: "low",
          category: "readiness",
          path: readme.path,
          line: 1,
          snippet: firstLine.slice(0, 120),
          why: "The README exists but has no install or start command. A visitor cannot get from `git clone` to a running app without guessing.",
          fix: [
            "## Run it locally",
            "npm install",
            "cp .env.example .env   # add your keys",
            "npm run dev",
          ].join("\n"),
          fixLanguage: "md",
        }),
      );
    }
  }

  // 2. .env.example for projects that read environment variables.
  const usesEnv = files.some(
    (f) =>
      !isTestFile(f.path) &&
      /\.(?:[cm]?[jt]sx?|vue|svelte|py|go|rs)$/i.test(f.path) &&
      /(?:import\.meta\.env|process\.env|os\.environ|os\.getenv|env::var)/.test(f.content),
  );
  const hasExampleEnv = files.some((f) => isExampleEnvFile(f.path));
  if (usesEnv && !hasExampleEnv) {
    findings.push(
      buildFinding({
        ruleId: "no-env-example",
        title: "No .env.example for the variables the app needs",
        severity: "low",
        category: "readiness",
        path: ".env.example",
        line: 1,
        snippet: "(file missing)",
        why: "The code reads environment variables, but there is no .env.example. Anyone cloning the repo has to reverse-engineer which variables are required — and is more likely to commit a real .env by accident.",
        fix: [
          "# .env.example — copy to .env and fill in",
          "VITE_SUPABASE_URL=",
          "VITE_SUPABASE_ANON_KEY=",
          "# server-only (never prefix with VITE_):",
          "OPENAI_API_KEY=",
        ].join("\n"),
        fixLanguage: "bash",
      }),
    );
  }

  // 3. Tests.
  const hasTests = files.some(
    (f) =>
      /(^|\/)(tests?|__tests__|e2e|specs?)\//i.test(normalizePath(f.path)) ||
      /\.(test|spec)\.[cm]?[jt]sx?$/i.test(f.path),
  );
  if (!hasTests) {
    findings.push(
      buildFinding({
        ruleId: "no-tests",
        title: "No tests in the repository",
        severity: "low",
        category: "readiness",
        path: "(project)",
        line: 1,
        snippet: "0 test files found",
        why: "Nothing in this repo checks that the app still works. One quick smoke test for the most important flow catches more regressions than none.",
        fix: [
          "// src/smoke.test.ts",
          "import { describe, expect, it } from 'vitest';",
          "describe('smoke', () => {",
          "  it('renders the home page', () => {",
          "    expect(1 + 1).toBe(2);",
          "  });",
          "});",
        ].join("\n"),
        fixLanguage: "ts",
      }),
    );
  }

  // 4. Licence.
  const hasLicense = paths.some((p) => /(^|\/)licen[cs]e(\.(md|txt))?$/i.test(p));
  if (!hasLicense) {
    findings.push(
      buildFinding({
        ruleId: "no-license",
        title: "No licence file",
        severity: "low",
        category: "readiness",
        path: "LICENSE",
        line: 1,
        snippet: "(file missing)",
        why: "Without a LICENSE, others (and some companies) cannot legally reuse or contribute to the code, even if the repo is public.",
        fix: "// Add a LICENSE file at the repo root. MIT is a common permissive default:\n// Copyright (c) 2026 <your name> — MIT License (see choosealicense.com).",
        fixLanguage: "md",
      }),
    );
  }

  // 5. Lockfile when a package manifest exists.
  const manifests = ["package.json", "Cargo.toml", "pyproject.toml", "go.mod", "Gemfile", "composer.json"];
  const hasManifest = paths.some((p) => manifests.includes(basename(p)) && !p.includes("node_modules/"));
  const lockfiles = [
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "bun.lockb",
    "bun.lock",
    "npm-shrinkwrap.json",
    "Cargo.lock",
    "poetry.lock",
    "uv.lock",
    "go.sum",
    "Gemfile.lock",
    "composer.lock",
  ];
  const hasLock = paths.some((p) => lockfiles.includes(basename(p)));
  if (hasManifest && !hasLock) {
    findings.push(
      buildFinding({
        ruleId: "no-lockfile",
        title: "Dependencies are not pinned (no lockfile)",
        severity: "low",
        category: "readiness",
        path: lockfiles[0],
        line: 1,
        snippet: "(file missing)",
        why: "There is a package manifest but no lockfile. A fresh clone can resolve newer, broken or compromised dependency versions than the ones you tested with.",
        fix: "npm install   # then commit package-lock.json\n# or: pnpm install && git add pnpm-lock.yaml",
        fixLanguage: "bash",
      }),
    );
  }

  return findings;
}
