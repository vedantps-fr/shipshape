export type Severity = "critical" | "high" | "medium" | "low";
export type Category = "secrets" | "data" | "injection" | "config" | "readiness";
export type SourceKind = "github" | "folder" | "demo";

export interface ProjectFile {
  path: string;
  content: string;
}

export interface ScanInput {
  name: string;
  source: SourceKind;
  files: ProjectFile[];
  /** Lockfiles that exist in the project. Their contents are never read, only their paths. */
  lockfiles?: string[];
  branch?: string;
  url?: string;
}

export interface Finding {
  id: string;
  ruleId: string;
  title: string;
  severity: Severity;
  category: Category;
  path: string;
  line: number;
  snippet: string;
  evidence?: string;
  why: string;
  fix: string;
  fixLanguage: string;
  clientExposed: boolean;
}

export interface Verdict {
  label: string;
  tone: "pass" | "warn" | "fail";
  line: string;
}

export interface CategorySummary {
  score: number;
  count: number;
}

export interface ScanSummary {
  score: number;
  verdict: Verdict;
  counts: Record<Severity, number>;
  categories: Record<Category, CategorySummary>;
  total: number;
}

export interface ScanResult {
  findings: Finding[];
  summary: ScanSummary;
  filesScanned: number;
  linesScanned: number;
  durationMs: number;
}

export const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];
export const CATEGORIES: Category[] = ["secrets", "data", "injection", "config", "readiness"];

export const CATEGORY_LABELS: Record<Category, { label: string; blurb: string }> = {
  secrets: { label: "Leaked secrets", blurb: "Keys and tokens that can leave the building" },
  data: { label: "Data access", blurb: "Tables, rules and buckets anyone can read" },
  injection: { label: "Unsafe sinks", blurb: "HTML, eval and shell calls fed by user input" },
  config: { label: "Transport & config", blurb: "Open CORS, plain HTTP and stray logs" },
  readiness: { label: "Launch readiness", blurb: "The unglamorous things that bite on launch day" },
};

export const SEVERITY_WEIGHT: Record<Severity, number> = {
  critical: 12,
  high: 6,
  medium: 3,
  low: 1,
};
