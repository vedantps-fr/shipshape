# GenHacks 2026 — Devpost submission copy

Status: **SUBMITTED to GenHacks 2026 on 24 Dec 2026 — Devpost shows SUBMITTED, 5/5 steps done.** Still editable until the deadline (27 Dec 2026, 03:30 IST). Project: https://devpost.com/software/shipshape-fhvp7q
Deadline: 27 Dec 2026, 03:30 IST (26 Dec 2026, 5:00 PM ET). Track to pick: **AI, Agentic Systems, Cybersecurity, and Dev Tools**.

> Do not submit until the user has given the final go-ahead.

---

## Name

Shipshape

## Tagline (short description)

The pre-launch audit for vibe-coded apps: find leaked keys, open tables and unsafe sinks before you share the link.

## About (long description)

You vibed the app. Now find what you left exposed.

Shipshape is a pre-launch audit for apps built fast with AI. Paste a public GitHub repo — or open a local folder — and it reads the project like a pre-flight checklist: API keys that get bundled into the browser, Supabase tables created without Row Level Security, Firebase rules that let anyone write, raw-HTML sinks, wildcard CORS and the launch-readiness basics that get skipped at 2 a.m.

It returns a score out of 100 with a clear verdict (Clear for takeoff / Minor turbulence / Grounded), a breakdown across five categories, and a findings list where every item shows its file and line, a masked snippet (secrets are never printed in full), why it matters in plain English and a copy-paste fix. Tick items off as you fix them and the score climbs live; then download a Markdown fix kit to hand straight to your coding agent.

37 deterministic rules run entirely in the browser. There is no backend, no analytics and no code uploaded: GitHub scans read public files straight from GitHub's API, and folder scans never leave the tab. Hit "Scan the demo app" to try it on a deliberately leaky fictional study app.

## The problem it solves

Vibe-coded apps fail in the same five places: secrets that ship client-side, database tables with no row-level security, unsafe HTML/eval sinks, permissive CORS, and missing launch basics (.env ignored, no .env.example, no README run steps, no tests, no licence). These are invisible in a demo and obvious to an attacker. Shipshape turns that into a two-minute checklist.

## How we built it

- **React 19 + TypeScript + Vite 6**, plain CSS "inspection sheet" design system, lucide-react icons, Space Grotesk + JetBrains Mono via Fontsource.
- **Pure scanner core** (`src/scanner/`): a rule engine that works on a `ProjectFile[]` array and returns typed `Finding` objects with file, line, masked snippet, evidence, rationale and a suggested fix.
- **Five rule families**: secrets/JWTs/env files (15 rules), data access: Supabase RLS, policies, Firebase rules, CORS, firebase-admin (5), injection sinks (7), transport & config (3), launch readiness (7) — 37 rules total.
- **Smart masking**: every secret is redacted to a short prefix/suffix (`sk-p…4Vb`) before it appears in a snippet, evidence line or the exported fix kit. Supabase JWTs are decoded (never printed) to check the `role` claim so the public anon key isn't flagged, only `service_role`.
- **Client-side GitHub ingestion**: repo metadata and recursive tree from the GitHub REST API, file contents from `raw.githubusercontent.com` with 8-way concurrency, skipping dependencies, build output, binaries and lockfiles, capped at 400 files / 200 KB each.
- **Local folder ingestion**: `File.text()` with `webkitRelativePath` handling — works for private projects and never touches the network.
- **Fictional demo repo assembled at runtime**: the fake OpenAI key and Supabase JWTs are built from parts in `src/scanner/demo.ts`, so no real-looking secret sits in the repository source.
- **Scoring + live recalculation**: critical 12 / high 6 / medium 3 / low 1; any critical ⇒ Grounded; the report recomputes score, verdict, stat counts and category bars as you mark items fixed.
- **Fix kit export**: Markdown report of every open finding with fix + a "Fixed during review" checklist; includes source, scan stats and verdict.
- **102 Vitest tests** covering every rule (positive + negative cases), masking, scoring, URL parsing, local folder reading, report generation and the full demo scan.

## Challenges we ran into

- Making static checks feel trustworthy rather than noisy: every rule needed a crisp scope (e.g. only flag `service_role` JWTs, not the public anon key; only flag `innerHTML` when it is not just being cleared; treat `VITE_`/`NEXT_PUBLIC_`-prefixed secrets as browser-exposed but allow public anon/publishable keys).
- Masking secrets everywhere while still keeping snippets useful — the redaction has to survive the UI, the evidence line, the exported fix kit and tests.
- Keeping the demo reliable offline and rate-limit-free: the built-in StudyBuddy project has 17 planted issues across all five categories and needs no network.
- Building a GitHub reader without a token that stays inside the public API rate limit and still feels fast.

## Accomplishments we're proud of

- 37 working rules across 5 categories, 102 passing tests, a full demo scan with 17 findings and a live score (25/100 → 100 as you fix).
- A polished, responsive, accessible interface with a distinct visual identity (inspection sheet / pre-flight stamp) instead of a generic dashboard.
- Privacy by architecture: no backend, no upload, masked secrets, works offline with a local folder.
- A real GitHub repo scan works end-to-end in the browser (tested on a 31-file React repo).

## What we learned

- Vibe-coded projects leak in predictable ways, and the highest-value checks are the boring ones (env handling, RLS, raw HTML, CORS).
- Heuristics need clear ownership: every finding has to point at a file and line so a human can confirm it quickly.
- Redaction, scanning and reporting are much easier to test when the scanner is a pure function over `{ path, content }` files.

## What's next for Shipshape

- Optional AI-assisted fix PRs (the Markdown fix kit is already agent-ready).
- Dependency and CI checks, more frameworks (Django, Rails, Express route auth heuristics).
- GitHub App / token flow for scanning private repos directly from a URL.
- A shareable report link (client-side encoded) and team dashboards.

## Built with

react, typescript, vite, vitest, lucide-react, fontsource, github-api, css

## Links

- GitHub repo: https://github.com/vedantps-fr/shipshape
- Live demo (GitHub Pages): https://vedantps-fr.github.io/shipshape/
- Demo video: https://youtu.be/YJw9cJx6VGE — "Shipshape: Find What Your Vibe-Coded App Left Exposed | GenHacks 2026" (2:43, embedding on, verified 24 Dec 2026).
- Devpost project page: https://devpost.com/software/shipshape-fhvp7q
- GenHacks submission: `1363593-shipshape` (4/5 steps done; track: AI, Agentic Systems, Cybersecurity, and Dev Tools). Finalization: https://devpost.com/submit-to/31787-genhacks/manage/submissions/1363593-shipshape/finalization

## Submission checklist (GenHacks)

- [x] Register on Devpost (done 23 Dec 2026, solo, source Devpost, terms accepted).
- [x] Project built, 102 tests passing, production build verified.
- [x] Demo video recorded by Vedant: https://youtu.be/YJw9cJx6VGE (2:43, ≤ 3 min, embedding on).
- [x] Security scan of tree + git history; make repo public; flip Pages on; verify live URL.
- [x] Fill the Devpost project page (this copy), pick track **AI, Agentic Systems, Cybersecurity, and Dev Tools**.
- [x] User gave final go-ahead ("Yes, submit"); ticked the Official Rules + Devpost ToS agreement and submitted on 24 Dec 2026 — Devpost shows **SUBMITTED**, 5/5 steps done.
