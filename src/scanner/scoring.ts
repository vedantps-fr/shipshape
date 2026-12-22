import {
  CATEGORIES,
  SEVERITIES,
  SEVERITY_WEIGHT,
  type Category,
  type CategorySummary,
  type Finding,
  type ScanSummary,
  type Severity,
  type Verdict,
} from "./types";

export function verdictFor(score: number, counts: Record<Severity, number>): Verdict {
  if (counts.critical > 0) {
    return {
      label: "Grounded",
      tone: "fail",
      line: `${counts.critical} critical issue${counts.critical === 1 ? "" : "s"} would let a stranger into your app. Fix ${counts.critical === 1 ? "it" : "them"} before you share the link.`,
    };
  }
  if (score >= 85) {
    return {
      label: "Clear for takeoff",
      tone: "pass",
      line: "No blockers found. Tidy the remaining notes when you get a minute.",
    };
  }
  if (score >= 60) {
    return {
      label: "Minor turbulence",
      tone: "warn",
      line: "Nothing fatal, but the high-severity items are worth fixing before you post the link.",
    };
  }
  return {
    label: "Grounded",
    tone: "fail",
    line: "Too many things are left open to share this link safely. Work through the list below.",
  };
}

export function summarize(findings: Finding[]): ScanSummary {
  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  const penalties: Record<Category, number> = {
    secrets: 0,
    data: 0,
    injection: 0,
    config: 0,
    readiness: 0,
  };

  for (const finding of findings) {
    counts[finding.severity] += 1;
    penalties[finding.category] += SEVERITY_WEIGHT[finding.severity];
  }

  const totalPenalty = SEVERITIES.reduce((sum, s) => sum + SEVERITY_WEIGHT[s] * counts[s], 0);
  const score = Math.max(0, 100 - totalPenalty);

  const categories = {} as Record<Category, CategorySummary>;
  for (const category of CATEGORIES) {
    const count = findings.filter((f) => f.category === category).length;
    categories[category] = { score: Math.max(0, 100 - penalties[category]), count };
  }

  return {
    score,
    verdict: verdictFor(score, counts),
    counts,
    categories,
    total: findings.length,
  };
}
