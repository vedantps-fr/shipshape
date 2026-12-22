import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Code2,
  Database,
  FlaskConical,
  FolderOpen,
  Github,
  KeyRound,
  ListChecks,
  Lock,
  Rocket,
  Settings2,
  ShieldCheck,
  Wrench,
} from "lucide-react";

interface HeroProps {
  onGithub: (url: string) => void;
  onFolder: (files: FileList) => void;
  onDemo: () => void;
  error: string | null;
  initialUrl: string;
  onClearError: () => void;
}

const CHECKS = [
  {
    n: "01",
    title: "Leaked secrets",
    icon: KeyRound,
    body: "OpenAI, Anthropic, Stripe, AWS, GitHub and Google keys, private keys and database URLs — flagged wherever they sit, and marked when they ship to the browser.",
    example: "sk-p… found in src/lib/ai.ts",
  },
  {
    n: "02",
    title: "Data access",
    icon: Database,
    body: "Supabase tables created without Row Level Security, policies that use (true), and Firebase rules that let anyone read or write.",
    example: "create table public.notes (no RLS)",
  },
  {
    n: "03",
    title: "Unsafe sinks",
    icon: Code2,
    body: "dangerouslySetInnerHTML, innerHTML, eval, wildcard postMessage, interpolated shell commands and SQL built by string concatenation.",
    example: "eval(expression) in quiz scoring",
  },
  {
    n: "04",
    title: "Transport & config",
    icon: Settings2,
    body: "Wildcard CORS, plain-HTTP API calls, session tokens parked in localStorage and debug logs that print credentials.",
    example: 'Access-Control-Allow-Origin: "*"',
  },
  {
    n: "05",
    title: "Launch readiness",
    icon: Rocket,
    body: "A README with no run command, no .env.example, no tests, no licence, no lockfile — the boring things that bite on launch day.",
    example: "README without npm install",
  },
];

const STEPS = [
  {
    n: "1",
    title: "Point it at the code",
    body: "Paste a public GitHub URL — we read it straight from GitHub's public API, no login needed — or open a local folder. Folder files stay inside this tab.",
  },
  {
    n: "2",
    title: "It reads like a checklist",
    body: "37 rules check secrets, data access, unsafe sinks, transport/config and launch readiness. Every hit keeps its file, line number and a masked snippet — secrets are never printed in full.",
  },
  {
    n: "3",
    title: "Fix, tick off, export",
    body: "Mark items as fixed and watch the score climb to 100. Then download a Markdown fix kit you can hand straight to your coding agent.",
  },
];

export function Hero({ onGithub, onFolder, onDemo, error, initialUrl, onClearError }: HeroProps) {
  const [url, setUrl] = useState(initialUrl);
  const folderRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUrl(initialUrl);
  }, [initialUrl]);

  useEffect(() => {
    const input = folderRef.current;
    if (!input) return;
    // Non-standard attributes, set imperatively so React does not drop them.
    input.setAttribute("webkitdirectory", "");
    input.setAttribute("directory", "");
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onGithub(url);
  }

  function handleFolder(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (files && files.length > 0) onFolder(files);
    event.target.value = "";
  }

  return (
    <div>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="eyebrow-mark" aria-hidden="true" />
            Pre-flight audit for vibe-coded apps
          </p>
          <h1>
            You vibed the app.
            <br />
            <span className="hl">Now find what you left exposed.</span>
          </h1>
          <p className="lede">
            Paste a public GitHub repo or open a local folder. Shipshape reads it like a pre-flight checklist —
            leaked keys that ship to the browser, tables anyone can read, raw HTML sinks — and hands you a fix
            for every line.
          </p>
          <ul className="hero-points">
            <li>
              <Lock size={14} aria-hidden="true" /> Runs in this tab. Your code is never uploaded.
            </li>
            <li>
              <ListChecks size={14} aria-hidden="true" /> 37 checks across 5 categories, tuned for AI-built apps.
            </li>
            <li>
              <Wrench size={14} aria-hidden="true" /> Every finding comes with a copy-paste fix.
            </li>
          </ul>
        </div>

        <div className="scan-wrap">
          <form className="scan-card" onSubmit={handleSubmit} noValidate>
            <div className="scan-card-head">
              <span className="tag">01</span>
              <span className="mono-label">Where&rsquo;s the code?</span>
            </div>

            <label className="field-label" htmlFor="repo-url">
              Public GitHub repo
            </label>
            <div className={`repo-field${error ? " has-error" : ""}`}>
              <Github size={17} aria-hidden="true" />
              <input
                id="repo-url"
                name="repo"
                type="text"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="github.com/you/your-app"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  if (error) onClearError();
                }}
                aria-describedby="repo-hint"
                aria-invalid={error ? true : undefined}
              />
            </div>

            <button type="submit" className="btn btn--primary btn--wide">
              Run pre-flight check
              <ArrowUpRight size={17} aria-hidden="true" />
            </button>

            <div className="or-divider" aria-hidden="true">
              <span>or</span>
            </div>

            <div className="alt-actions">
              <button type="button" className="btn btn--ghost" onClick={() => folderRef.current?.click()}>
                <FolderOpen size={16} aria-hidden="true" />
                Open a local folder
              </button>
              <button type="button" className="btn btn--ghost" onClick={onDemo}>
                <FlaskConical size={16} aria-hidden="true" />
                Scan the demo app
              </button>
            </div>

            <input
              ref={folderRef}
              type="file"
              multiple
              className="visually-hidden"
              onChange={handleFolder}
              tabIndex={-1}
              aria-label="Choose a local project folder"
            />

            <p id="repo-hint" className="scan-note">
              <ShieldCheck size={14} aria-hidden="true" />
              GitHub scans read public files straight from GitHub. Folder scans never leave this browser.
            </p>

            {error && (
              <div className="scan-error" role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
          </form>

          <div className="scan-ticket" aria-hidden="true">
            <span>No code uploaded</span>
            <i />
            <span>Browser-only scan</span>
            <i />
            <span>37 checks</span>
          </div>
        </div>
      </section>

      <section id="checks" className="section checks-section">
        <div className="section-head">
          <p className="eyebrow">
            <span className="eyebrow-mark" aria-hidden="true" />
            What we check
          </p>
          <h2>Five places vibe-coded apps break.</h2>
          <p className="section-lede">
            Every rule reads your source the way a careful reviewer would — deterministic, explainable, and
            printed with the exact line it came from.
          </p>
        </div>

        <ol className="checks-grid">
          {CHECKS.map((check) => {
            const Icon = check.icon;
            return (
              <li className="check-card" key={check.n}>
                <div className="check-top">
                  <span className="check-n">{check.n}</span>
                  <Icon size={20} aria-hidden="true" />
                </div>
                <h3>{check.title}</h3>
                <p>{check.body}</p>
                <code className="check-example">{check.example}</code>
              </li>
            );
          })}
        </ol>
      </section>

      <section id="how" className="section how-section">
        <div className="how-card">
          <div className="section-head">
            <p className="eyebrow">
              <span className="eyebrow-mark" aria-hidden="true" />
              How it works
            </p>
            <h2>From repo to fix kit in one scan.</h2>
          </div>

          <blockquote className="how-quote">
            Vibe coding gets you to a working demo fast. The last 10% — keys, row-level security, env files — is
            the part a demo never shows. Shipshape is the checklist that catches it before someone else does.
          </blockquote>

          <ol className="how-steps">
            {STEPS.map((step) => (
              <li key={step.n} className="how-step">
                <span className="step-n" aria-hidden="true">
                  {step.n}
                </span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
