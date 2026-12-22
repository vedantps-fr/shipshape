import { Check, LoaderCircle } from "lucide-react";

interface ScanningProps {
  percent: number;
  detail: string;
}

const STEPS = [
  { label: "Fetching the source", start: 0, done: 78 },
  { label: "Hunting for leaked keys and tokens", start: 78, done: 83 },
  { label: "Checking tables, RLS and Firebase rules", start: 83, done: 86 },
  { label: "Inspecting sinks, config and launch readiness", start: 86, done: 90 },
  { label: "Compiling the report", start: 90, done: 100 },
];

export function Scanning({ percent, detail }: ScanningProps) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <section className="scanning" aria-live="polite" aria-busy="true">
      <div className="scanning-card">
        <p className="eyebrow">
          <span className="eyebrow-mark" aria-hidden="true" />
          Pre-flight check running
        </p>
        <h1 className="scanning-title">Running the checklist&hellip;</h1>
        <p className="scanning-detail">{detail || "Getting ready"}</p>

        <div
          className="progress"
          role="progressbar"
          aria-label="Scan progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
        >
          <div className="progress-fill" style={{ width: `${value}%` }} />
        </div>
        <div className="progress-meta">
          <span className="mono-label">{value}%</span>
          <span className="mono-label">Shipshape</span>
        </div>

        <ul className="scan-steps">
          {STEPS.map((step) => {
            const state = value >= step.done ? "done" : value >= step.start ? "active" : "pending";
            return (
              <li key={step.label} className={`scan-step scan-step--${state}`}>
                <span className="scan-step-icon" aria-hidden="true">
                  {state === "done" ? (
                    <Check size={14} />
                  ) : state === "active" ? (
                    <LoaderCircle size={14} className="spin" />
                  ) : null}
                </span>
                <span className="scan-step-label">{step.label}</span>
                <span className="scan-step-state mono-label">
                  {state === "done" ? "done" : state === "active" ? "running" : "queued"}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
