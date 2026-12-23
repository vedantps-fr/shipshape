import type { Finding, ProjectFile } from "../types";
import { configRules } from "./config";
import { dataRules } from "./data";
import { injectionRules } from "./injection";
import { readinessRules } from "./readiness";
import { secretsRules } from "./secrets";

const MAX_PER_RULE = 8;

const SEVERITY_RANK: Record<Finding["severity"], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const CATEGORY_RANK: Record<Finding["category"], number> = {
  secrets: 0,
  data: 1,
  injection: 2,
  config: 3,
  readiness: 4,
};

export function compareFindings(a: Finding, b: Finding): number {
  return (
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    CATEGORY_RANK[a.category] - CATEGORY_RANK[b.category] ||
    a.path.localeCompare(b.path) ||
    a.line - b.line ||
    a.title.localeCompare(b.title)
  );
}

/** De-duplicate, cap noisy rules, and put the scariest things first. */
export function finalizeFindings(raw: Finding[]): Finding[] {
  const seen = new Map<string, number>();
  const perRule = new Map<string, number>();
  const kept: Finding[] = [];

  for (const finding of [...raw].sort(compareFindings)) {
    const count = perRule.get(finding.ruleId) ?? 0;
    if (count >= MAX_PER_RULE) continue;
    perRule.set(finding.ruleId, count + 1);

    const base = finding.id;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    kept.push(n === 1 ? finding : { ...finding, id: `${base}#${n}` });
  }

  return kept.sort(compareFindings);
}

export function runAllRules(files: ProjectFile[], lockfiles: string[] = []): Finding[] {
  const raw: Finding[] = [
    ...secretsRules(files),
    ...dataRules(files),
    ...injectionRules(files),
    ...configRules(files),
    ...readinessRules(files, lockfiles),
  ];
  return finalizeFindings(raw);
}
