import { useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, Download, RotateCcw } from "lucide-react";
import { downloadText, slugify } from "../lib/download";
import { buildFixKit } from "../scanner/report";
import { summarize } from "../scanner/scoring";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  SEVERITIES,
  type ScanInput,
  type ScanResult,
  type Severity,
} from "../scanner/types";
import { FindingCard } from "./FindingCard";
import { ScoreDial } from "./ScoreDial";

type Filter = "all" | Severity;

interface ReportProps {
  input: ScanInput;
  result: ScanResult;
  onReset: () => void;
}

const SOURCE_LABEL: Record<ScanInput["source"], string> = {
  github: "GitHub",
  folder: "Local folder",
  demo: "Demo app",
};

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

function toneForScore(score: number): "good" | "mid" | "bad" {
  if (score >= 85) return "good";
  if (score >= 60) return "mid";
  return "bad";
}

export function Report({ input, result, onReset }: ReportProps) {
  const [resolved, setResolved] = useState<Set<string>>(() => new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [saved, setSaved] = useState(false);

  const openFindings = useMemo(() => result.findings.filter((f) => !resolved.has(f.id)), [result, resolved]);
  const fixedFindings = useMemo(() => result.findings.filter((f) => resolved.has(f.id)), [result, resolved]);
  const summary = useMemo(() => summarize(openFindings), [openFindings]);
  const filtered = filter === "all" ? openFindings : openFindings.filter((f) => f.severity === filter);

  function toggleResolved(id: string) {
    setResolved((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleDownload() {
    const markdown = buildFixKit(input, result, resolved);
    downloadText(`shipshape-${slugify(input.name)}-fix-kit.md`, markdown);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  }

  function handleFilter(next: Filter) {
    setFilter((current) => (current === next ? "all" : next));
  }

  return (
    <section className="report" aria-label="Scan report">
      <div className="report-top">
        <button type="button" className="back-btn" onClick={onReset}>
          <ArrowLeft size={15} aria-hidden="true" />
          New scan
        </button>

        <div className="report-meta">
          <span className="source-pill">
            {SOURCE_LABEL[input.source]}
            {input.branch ? ` · ${input.branch}` : ""}
          </span>
          <h1 className="report-name">{input.name}</h1>
          <p className="report-sub">
            {result.filesScanned} files · {result.linesScanned.toLocaleString("en-US")} lines · scanned in{" "}
            {result.durationMs} ms
          </p>
        </div>

        <button type="button" className="btn btn--primary btn--small" onClick={handleDownload}>
          {saved ? <CheckCircle2 size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
          {saved ? "Fix kit saved" : "Download fix kit"}
        </button>
      </div>

      <div className="summary-card">
        <div className="summary-score">
          <ScoreDial score={summary.score} verdict={summary.verdict} />
          <div className={`stamp stamp--${summary.verdict.tone}`} aria-hidden="true">
            {summary.verdict.label}
          </div>
        </div>

        <div className="summary-body">
          <p className="verdict-line">{summary.verdict.line}</p>

          <div className="stat-grid" role="group" aria-label="Findings by severity">
            {SEVERITIES.map((severity) => (
              <button
                key={severity}
                type="button"
                className={`stat stat--${severity}${filter === severity ? " is-active" : ""}`}
                onClick={() => handleFilter(severity)}
                aria-pressed={filter === severity}
              >
                <span className="stat-num">{summary.counts[severity]}</span>
                <span className="stat-label">{SEVERITY_LABEL[severity]}</span>
              </button>
            ))}
          </div>

          <div className="cat-list" aria-label="Category scores">
            {CATEGORIES.map((category) => {
              const cat = summary.categories[category];
              return (
                <div className="cat-row" key={category}>
                  <div className="cat-head">
                    <span className="cat-name">{CATEGORY_LABELS[category].label}</span>
                    <span className="cat-count">
                      {cat.count === 0 ? "clear" : `${cat.count} open`}
                    </span>
                    <span className="cat-score">{cat.score}</span>
                  </div>
                  <div className="cat-bar" aria-hidden="true">
                    <span
                      className={`cat-fill cat-fill--${toneForScore(cat.score)}`}
                      style={{ width: `${cat.score}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="filter-row" role="group" aria-label="Filter open findings">
        <button
          type="button"
          className={`filter-chip${filter === "all" ? " is-active" : ""}`}
          onClick={() => setFilter("all")}
          aria-pressed={filter === "all"}
        >
          All open <span>{summary.total}</span>
        </button>
        {SEVERITIES.map((severity) => (
          <button
            key={severity}
            type="button"
            className={`filter-chip filter-chip--${severity}${filter === severity ? " is-active" : ""}`}
            onClick={() => handleFilter(severity)}
            aria-pressed={filter === severity}
          >
            {SEVERITY_LABEL[severity]} <span>{summary.counts[severity]}</span>
          </button>
        ))}
      </div>

      {openFindings.length === 0 ? (
        <div className="cleared-banner">
          <CheckCircle2 size={22} aria-hidden="true" />
          <div>
            <h2>Cleared for takeoff.</h2>
            <p>Nothing left open. Download the fix kit to keep a record of what changed.</p>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-filter">
          <p>
            No {SEVERITY_LABEL[filter as Severity].toLowerCase()} findings left.{" "}
            <button type="button" onClick={() => setFilter("all")}>
              Show all open findings
            </button>
          </p>
        </div>
      ) : (
        <div className="findings">
          {filtered.map((finding) => (
            <FindingCard
              key={finding.id}
              finding={finding}
              resolved={resolved.has(finding.id)}
              onToggle={() => toggleResolved(finding.id)}
            />
          ))}
        </div>
      )}

      {fixedFindings.length > 0 && (
        <section className="fixed-list" aria-label="Fixed during review">
          <h2>
            Fixed during review <span>{fixedFindings.length}</span>
          </h2>
          <ul>
            {fixedFindings.map((finding) => (
              <li key={finding.id}>
                <CheckCircle2 size={15} aria-hidden="true" />
                <span className="fixed-title">{finding.title}</span>
                <code className="fixed-loc">
                  {finding.path}:{finding.line}
                </code>
                <button type="button" onClick={() => toggleResolved(finding.id)} aria-label={`Restore ${finding.title}`}>
                  <RotateCcw size={13} aria-hidden="true" />
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
