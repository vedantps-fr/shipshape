# Shipshape

**The pre-launch audit for vibe-coded apps.**

You vibed the app. Now find what you left exposed.

Shipshape scans a public GitHub repo or a local project folder for the mistakes AI-built apps ship with: API keys hard-coded in files that get bundled into the browser, Supabase tables without Row Level Security, open Firebase rules, raw-HTML sinks, wildcard CORS and the launch-readiness basics. It grades the project out of 100, explains every finding with its file and line, and hands you a copy-paste fix.

Everything runs in the browser. No backend, no analytics, no code uploaded.

> Built for **GenHacks 2026** — track: **AI, Agentic Systems, Cybersecurity, and Dev Tools**.
>
> **Demo video (2:43):** [youtu.be/YJw9cJx6VGE](https://youtu.be/YJw9cJx6VGE)

---

## Why this exists

Vibe coding gets you to a working demo fast. The last 10% — keys, row-level security, env files, README steps — is the part the demo never shows. Those gaps fail in the same five places over and over, and they are exactly the things a rushed builder (or a coding agent) forgets to check.

Shipshape is the pre-flight checklist that catches them before someone else does.

## What it checks

37 deterministic rules across five categories. Every finding carries a file, a line number, a masked snippet, a plain-English reason and a suggested fix.

| Category | What it catches | Rules |
| --- | --- | --- |
| **Leaked secrets** | OpenAI, Anthropic, GitHub, AWS, Stripe, Google, Slack and SendGrid keys, private keys, database URLs, Supabase `service_role` JWTs, hard-coded credentials, committed `.env` files, secret values behind `VITE_` / `NEXT_PUBLIC_` prefixes | 15 |
| **Data access** | Supabase tables created without `ENABLE ROW LEVEL SECURITY`, policies that use `using (true)` / `with check (true)`, Firebase rules with `if true`, wildcard CORS (with or without credentials), `firebase-admin` in client code | 5 |
| **Unsafe sinks** | `dangerouslySetInnerHTML`, `innerHTML` / `document.write`, `eval` / `new Function`, wildcard `postMessage`, `target="_blank"` without `noopener`, shell commands built from template strings, SQL built by concatenation | 7 |
| **Transport & config** | Plain-HTTP API calls, sensitive-looking `console.log`s, tokens parked in `localStorage` | 3 |
| **Launch readiness** | `.gitignore` that does not cover `.env`, missing README or no run instructions, missing `.env.example`, no tests, no licence, no lockfile | 7 |

Files that ship to the browser are marked with a **Ships to the browser** chip, so you know which findings a visitor can read straight from DevTools.

### How the score works

Start at 100 and subtract for each open finding:

| Severity | Deduction |
| --- | --- |
| Critical | 12 |
| High | 6 |
| Medium | 3 |
| Low | 1 |

- **Any critical finding ⇒ `Grounded`**, whatever the score says.
- Score ≥ 85 with no criticals ⇒ `Clear for takeoff`.
- Score 60–84 ⇒ `Minor turbulence`.
- Below 60 ⇒ `Grounded`.

Mark findings as fixed in the report to watch the score climb live, then download the generated Markdown fix kit.

## Privacy

- **GitHub scans** read public files straight from GitHub's public API and `raw.githubusercontent.com` in your browser. No token is needed, nothing is stored on a server.
- **Local folder scans** use `File.text()` in the tab. The files never leave the browser.
- **Secrets are never printed in full.** Snippets show masked values (`sk-p…4Vb`) in the UI, the findings and the exported fix kit. The demo project's fake credentials are assembled at runtime, so no real-looking key sits in this repository either.

## Quickstart

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # 102 Vitest tests
npm run build      # type-check + production bundle in dist/
npm run preview    # serve the production build
```

There are no environment variables and no keys to configure.

## Using it

1. **Paste a public GitHub URL** — `github.com/owner/repo` (a `/tree/<branch>` URL works too) — or **open a local folder**, or hit **Scan the demo app**.
2. Watch the pre-flight checklist run.
3. Read the report: score, verdict, severity counts, category bars and the findings list. Filter by severity or click a stat card.
4. Expand a finding for the exact snippet, why it matters and a suggested fix (with a **Copy fix** button).
5. Tick **Mark as fixed** as you resolve things — the score and verdict update immediately.
6. **Download fix kit** to get a Markdown file with every open finding and fix, plus a checklist of what you resolved, ready to hand to your coding agent or paste into a PR.

### Try the demo

Click **Scan the demo app** to scan `studybuddy-demo`, a fictional, deliberately leaky study app that ships inside the bundle. It has 17 planted findings across all five categories (including a Supabase `service_role` JWT in client code, an OpenAI key in a committed `.env`, two tables without RLS and an `eval()` quiz checker), holds a score of **25/100 · Grounded**, and walks up to 100 as you tick items off.

## Architecture

```
src/
  App.tsx                  view state machine: home → scanning → report
  components/
    Header, Footer         brand, nav, GenHacks tag
    Hero                   landing page, scan form, "what we check" and "how it works"
    Scanning               progress bar + checklist steps
    Report                 score dial, verdict stamp, stats, filters, fix-kit download
    FindingCard            expandable finding with snippet, why, fix, copy + mark fixed
    ScoreDial              SVG gauge
  lib/download.ts          blob download, clipboard copy, slugify
  scanner/
    types.ts               shared types, categories, severity weights
    helpers.ts             path heuristics, entropy, masking, snippet windows, finding builder
    filters.ts             paths skipped during ingestion (node_modules, dist, binaries, lockfiles)
    engine.ts              scanProject(input) → findings + summary + stats
    scoring.ts             summarize(findings) → score, verdict, counts, category scores
    rules/
      secrets.ts           tokens, JWTs, generic credentials, env files, .gitignore
      data.ts              Supabase RLS, policies, Firebase rules, CORS, firebase-admin
      injection.ts         HTML sinks, eval, postMessage, _blank, shell/SQL injection
      config.ts            plain HTTP, console leaks, localStorage tokens
      readiness.ts         README, .env.example, tests, licence, lockfile
      index.ts             aggregation, de-dupe, per-rule cap, ordering
    github.ts              parseRepoUrl + fetchGitHubRepo (REST + raw, concurrency 8)
    local.ts               readLocalFolder (File API, folder-relative paths)
    demo.ts                the fictional StudyBuddy project and its fake keys
    report.ts              buildFixKit → Markdown
  styles.css               the whole "inspection sheet" design system
```

### Ingestion limits

GitHub and local scans skip `node_modules`, build output, lockfiles, binaries and source maps. Each file is capped at 200 KB and 400 files per scan; minified bundles are skipped on GitHub by the 200 KB limit. GitHub's unauthenticated API allows 60 requests per hour per IP — if that runs out, Shipshape says so and suggests scanning a local folder, which needs no network at all.

### Adding a rule

Write a function in the relevant `src/scanner/rules/*.ts` file that returns `Finding[]` with `buildFinding(...)`, add tests next to the existing `*.test.ts` files, and you're done — scoring, ordering, masking and the fix kit pick it up automatically.

## Testing

```bash
npm test
```

102 Vitest tests cover every rule (positive and negative cases), credential masking, env-file and `.gitignore` edge cases, path normalisation, scoring maths and verdict bands, GitHub URL parsing and error handling, local-folder reading, the fix-kit report and the full demo project scan.

## Limitations

- Shipshape is a fast heuristic static review, not a penetration test. Findings are traceable to a file and line so you can judge them yourself; expect occasional false positives (and some logic bugs are out of scope by design).
- Rules are tuned for JavaScript/TypeScript web apps with Supabase or Firebase, plus SQL files and common server patterns. Python/Go/Rust frameworks are only lightly covered.
- GitHub scanning works on public repositories without a token. Private repos can be scanned with **Open a local folder**.
- The scan reads the default branch (or the branch named in a `/tree/<branch>` URL); it does not clone history, so secrets deleted long ago won't be found.

## Built with

- [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) + [Vite 6](https://vite.dev/)
- [Vitest](https://vitest.dev/) for tests
- [lucide-react](https://lucide.dev/) for icons
- [Fontsource](https://fontsource.org/): Space Grotesk and JetBrains Mono
- GitHub REST API and `raw.githubusercontent.com` for repository ingestion
- Plain CSS (custom "inspection sheet" design system, no UI framework)

No backend, no database, no third-party AI API: every rule runs locally in the browser.

## Team

Built solo by **Vedant PS** for GenHacks 2026 — [github.com/vedantps-fr](https://github.com/vedantps-fr).

## Licence

[MIT](./LICENSE)
