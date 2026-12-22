import type { Verdict } from "../scanner/types";

interface ScoreDialProps {
  score: number;
  verdict: Verdict;
  size?: number;
}

export function ScoreDial({ score, verdict, size = 168 }: ScoreDialProps) {
  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const dash = (clamped / 100) * circumference;

  return (
    <div
      className={`dial dial--${verdict.tone}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Shipshape score ${clamped} out of 100 — ${verdict.label}`}
    >
      <svg viewBox="0 0 160 160" aria-hidden="true">
        <circle className="dial-track" cx="80" cy="80" r={radius} />
        <circle
          className="dial-value"
          cx="80"
          cy="80"
          r={radius}
          strokeDasharray={`${dash} ${circumference}`}
          transform="rotate(-90 80 80)"
        />
      </svg>
      <div className="dial-center">
        <span className="dial-number">{clamped}</span>
        <span className="dial-of">/100</span>
      </div>
    </div>
  );
}
