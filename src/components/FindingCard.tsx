import { useState } from "react";
import { Check, ChevronDown, Copy, RotateCcw, ShieldAlert } from "lucide-react";
import { copyText } from "../lib/download";
import type { Finding } from "../scanner/types";

const SEVERITY_LABEL: Record<Finding["severity"], string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

interface FindingCardProps {
  finding: Finding;
  resolved: boolean;
  onToggle: () => void;
}

export function FindingCard({ finding, resolved, onToggle }: FindingCardProps) {
  const [open, setOpen] = useState(finding.severity === "critical" || finding.severity === "high");
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const ok = await copyText(finding.fix);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  }

  return (
    <article className={`finding finding--${finding.severity}${resolved ? " is-resolved" : ""}`}>
      <header className="finding-head">
        <button
          type="button"
          className="finding-toggle"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          <span className={`sev sev--${finding.severity}`}>{SEVERITY_LABEL[finding.severity]}</span>
          <span className="finding-title">{finding.title}</span>
          <ChevronDown size={18} className={`finding-chev${open ? " is-open" : ""}`} aria-hidden="true" />
        </button>
        <div className="finding-sub">
          <code className="finding-loc">
            {finding.path}:{finding.line}
          </code>
          {finding.clientExposed && <span className="chip chip--exposed">Ships to the browser</span>}
        </div>
      </header>

      {open && (
        <div className="finding-body">
          {finding.evidence && (
            <p className="finding-evidence">
              <ShieldAlert size={14} aria-hidden="true" />
              {finding.evidence}
            </p>
          )}

          <pre className="code code--snippet" tabIndex={0} aria-label="Code snippet">
            <code>{finding.snippet}</code>
          </pre>

          <div className="finding-cols">
            <div className="finding-col">
              <h4>Why it matters</h4>
              <p className="finding-why">{finding.why}</p>
            </div>
            <div className="finding-col">
              <div className="fix-head">
                <h4>Suggested fix</h4>
                <button
                  type="button"
                  className="copy-btn"
                  onClick={handleCopy}
                  aria-label={`Copy fix for ${finding.title}`}
                >
                  {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                  {copied ? "Copied" : "Copy fix"}
                </button>
              </div>
              <pre className="code code--fix" tabIndex={0} aria-label="Suggested fix">
                <code>{finding.fix}</code>
              </pre>
            </div>
          </div>
        </div>
      )}

      <footer className="finding-foot">
        <span className="finding-rule mono-label">rule · {finding.ruleId}</span>
        <button
          type="button"
          className={`fix-toggle${resolved ? " is-on" : ""}`}
          onClick={onToggle}
          aria-pressed={resolved}
        >
          {resolved ? <RotateCcw size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
          {resolved ? "Move back to open" : "Mark as fixed"}
        </button>
      </footer>
    </article>
  );
}
