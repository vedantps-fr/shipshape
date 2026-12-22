# Shipshape — demo video script (≤ 3:00, target 2:35)

Recorded by Vedant. Upload to YouTube (embedding on), add the link to the Devpost submission.
Resolution: 1080p. Show the app in a maximized browser window at 100% zoom. Speak over the recording or add captions.

---

## 0:00 – 0:20 · Hook (landing page, top)

**On screen:** Shipshape home page, hero visible.

**Voice:** "This is the story of every vibe-coded app. It works, the demo is great… and then someone opens DevTools. I'm Vedant, and this is Shipshape: a pre-flight audit that finds what a fast AI build leaves exposed — before you share the link."

## 0:20 – 0:40 · What it checks

**On screen:** scroll slowly through the five "What we check" cards, then the "How it works" box.

**Voice:** "Shipshape runs 37 checks across five categories: leaked secrets, data access, unsafe sinks, open CORS and config, and launch readiness. Everything runs in the browser — no backend, no upload, and secrets are always masked."

## 0:40 – 1:05 · Run the demo scan

**On screen:** scroll back to the scan card, click **Scan the demo app**. Let the checklist animation play for a second, then land on the report.

**Voice:** "Let's run it on the built-in demo app, StudyBuddy — a deliberately leaky study app with seventeen planted mistakes. There it is: 25 out of 100. Grounded."

## 1:05 – 1:55 · Walk the report

**On screen:** point at the score dial and red GROUNDED stamp, the 2 / 6 / 3 / 6 stat boxes, the category bars. Then scroll to the findings: first the red critical card (OpenAI key in `.env`), then the Supabase `service_role` card, then expand a High card (policy `using (true)` or RLS missing) and show the snippet, "Why it matters" and the "Suggested fix" box.

**Voice:** "The report opens with the verdict and a score across every category. The two critical findings are the scary ones. An OpenAI key sits in a committed `.env` file — and because it's prefixed with VITE underscore, Vite bakes it into the browser bundle too. Secrets are never printed in full; you get a masked snippet and a fix.
The Supabase client is using a service_role key, which ignores Row Level Security — that one is marked 'Ships to the browser', because every visitor can read it.
Below that, real Supabase footguns: two tables created with RLS off, and a policy that lets every row through. Every finding gives you the file, the line, why it matters, and a copy-paste fix."
*(Click **Copy fix** on a finding so the button flips to "Copied".)*

## 1:55 – 2:20 · Fix and watch the score climb

**On screen:** click **Mark as fixed** on the critical OpenAI card → score jumps 25 → 37. Tick a few more cards (or all of them) → score reaches 100, stamp changes to green CLEAR FOR TAKEOFF, "Cleared for takeoff" banner appears.

**Voice:** "Here's the part I like. Mark a finding as fixed and the score recalculates live — 25 becomes 37 straight away. Keep going and the verdict flips from Grounded to Clear for takeoff. The fix list at the bottom keeps a record of everything you closed."

## 2:20 – 2:38 · Fix kit, real repos, privacy

**On screen:** click **Download fix kit** (show "Fix kit saved"), then open the downloaded Markdown file in a viewer for two seconds (Optional if time). Then click **New scan**, paste a GitHub URL (e.g. `github.com/vedantps-fr/clause-and-effect`), hit **Run pre-flight check**, and show the result: 99/100 · Clear for takeoff with one low finding.

**Voice:** "When you're done, download the fix kit — a Markdown file with every open finding and its fix, ready to hand to your coding agent. And it works on real repos: paste a public GitHub URL and Shipshape reads it straight from GitHub in the browser — no login, no upload, no code leaving the tab."

## 2:38 – 2:50 · Close

**On screen:** back on the home page, or hold on the report.

**Voice:** "Vibe coding gets you to the demo. Shipshape gets you to launch. Built solo for GenHacks 2026 — the link is in the description. Thanks for watching."

---

## Recording tips

- Do a dry run once fully before recording so the demo-scan animation timing is familiar.
- On the report, the first three critical/high cards are expanded by default; medium/low cards expand on click.
- Export the fix kit before ticking everything off if you want the video to show the full "Priority fixes" list in the Markdown — or just show the file opens.
- Check the final take has: demo scan → score 25 → mark fixed → score 37 → finish → 100 → Clear for takeoff → fix kit download → GitHub scan result.
