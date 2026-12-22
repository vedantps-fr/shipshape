import type { ScanInput } from "./types";

/**
 * A fictional, deliberately leaky "vibe-coded" study app used for the demo scan.
 * Every credential below is fake and assembled at runtime, so no real-looking
 * key ever sits in the repo as a literal string.
 */
const JWT_HEADER = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
const JWT_PAYLOAD_ANON =
  "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRlbW9wcm9qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MjAwMDAwMDAwMH0";
const JWT_PAYLOAD_SERVICE =
  "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRlbW9wcm9qIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoyMDAwMDAwMDAwfQ";
const JWT_SIG = "c2hpcHNoYXBlLWRlbW8tc2lnbmF0dXJlLTAwMDE";

const DEMO_ANON_JWT = [JWT_HEADER, JWT_PAYLOAD_ANON, JWT_SIG].join(".");
const DEMO_SERVICE_JWT = [JWT_HEADER, JWT_PAYLOAD_SERVICE, JWT_SIG].join(".");
const DEMO_OPENAI_KEY = ["sk", "proj", "shipshapeDemoKeyNotReal7Qm2Xr9Tk4Vb"].join("-");

const README = ["# StudyBuddy", "", "An AI study buddy: paste your notes, get flashcards and a quiz. Built with React, Supabase and OpenAI.", "", "Made for the GenHacks demo."].join("\n");

const GITIGNORE = ["node_modules", "dist"].join("\n");

const ENV_FILE = [
  "VITE_SUPABASE_URL=https://demoproj.supabase.co",
  `VITE_SUPABASE_ANON_KEY=${DEMO_ANON_JWT}`,
  `VITE_OPENAI_API_KEY=${DEMO_OPENAI_KEY}`,
].join("\n");

const PACKAGE_JSON = JSON.stringify(
  {
    name: "studybuddy",
    private: true,
    version: "0.1.0",
    type: "module",
    scripts: { dev: "vite", build: "vite build" },
    dependencies: { "@supabase/supabase-js": "^2.45.0", react: "^19.0.0", "react-dom": "^19.0.0" },
  },
  null,
  2,
);

const SUPABASE_CLIENT = [
  'import { createClient } from "@supabase/supabase-js";',
  "",
  "// The quick version from the tutorial: one client for everything.",
  "export const supabase = createClient(",
  `  "${"https://demoproj.supabase.co"}",`,
  `  "${DEMO_SERVICE_JWT}",`,
  ");",
  "",
  "export async function loadNotes(userId: string) {",
  '  const { data } = await supabase.from("notes").select("*").eq("user_id", userId);',
  "  return data ?? [];",
  "}",
].join("\n");

const QUIZ = [
  "// Quick maths check for generated quiz questions.",
  "export function checkAnswer(expression: string, expected: number): boolean {",
  "  try {",
  "    const actual = eval(expression);",
  "    return Number(actual) === expected;",
  "  } catch {",
  "    return false;",
  "  }",
  "}",
  "",
  "export function scoreQuiz(questions: { prompt: string; expected: number }[], answers: string[]) {",
  "  return questions.filter((q, i) => checkAnswer(answers[i] ?? '', q.expected)).length;",
  "}",
].join("\n");

const NOTE_CARD = [
  "type NoteCardProps = {",
  "  title: string;",
  "  html: string;",
  "  sourceUrl: string;",
  "};",
  "",
  "export function NoteCard({ title, html, sourceUrl }: NoteCardProps) {",
  "  return (",
  '    <article className="note-card">',
  "      <h3>{title}</h3>",
  '      <div className="note-body" dangerouslySetInnerHTML={{ __html: html }} />',
  "      <a href={sourceUrl} target=\"_blank\">",
  "        Open source",
  "      </a>",
  "    </article>",
  "  );",
  "}",
].join("\n");

const APP = [
  'import { useEffect, useState } from "react";',
  'import { NoteCard } from "./components/NoteCard";',
  'import { loadNotes, supabase } from "./lib/supabase";',
  'import { scoreQuiz } from "./lib/quiz";',
  "",
  "type Note = { id: string; title: string; body: string };",
  "",
  "export default function App() {",
  "  const [notes, setNotes] = useState<Note[]>([]);",
  "  const [score, setScore] = useState(0);",
  "",
  "  useEffect(() => {",
  '    const userId = localStorage.getItem("studybuddy_user") ?? "";',
  "    loadNotes(userId).then((rows) => setNotes(rows as Note[]));",
  "  }, []);",
  "",
  "  async function askTutor(question: string) {",
  '    const res = await fetch("https://demoproj.supabase.co/functions/v1/tutor", {',
  '      method: "POST",',
  '      headers: { "Content-Type": "application/json" },',
  "      body: JSON.stringify({ question }),",
  "    });",
  "    return res.json();",
  "  }",
  "",
  "  return (",
  '    <main className="app">',
  "      <h1>StudyBuddy</h1>",
  '      <p className="score">Quiz score: {score} / {notes.length}</p>',
  "      <button onClick={() => setScore(scoreQuiz([], []))}>Check quiz</button>",
  "      {notes.map((note) => (",
  '        <NoteCard key={note.id} title={note.title} html={note.body} sourceUrl={`${import.meta.env.VITE_SUPABASE_URL}/notes/${note.id}`} />',
  "      ))}",
  "      <button onClick={() => void askTutor(\"Explain chapter 1\")}>Ask the tutor</button>",
  "      <button onClick={() => void supabase.auth.signOut()}>Sign out</button>",
  "    </main>",
  "  );",
  "}",
].join("\n");

const SCHEMA_SQL = [
  "-- StudyBuddy schema",
  "create table public.notes (",
  "  id uuid primary key default gen_random_uuid(),",
  "  user_id uuid references auth.users not null,",
  "  title text not null,",
  "  body text not null,",
  "  created_at timestamptz default now()",
  ");",
  "",
  "create table public.flashcards (",
  "  id uuid primary key default gen_random_uuid(),",
  "  note_id uuid references public.notes(id) on delete cascade,",
  "  question text not null,",
  "  answer text not null",
  ");",
].join("\n");

const POLICIES_SQL = [
  "-- Keep it simple: let the app read every flashcard.",
  'create policy "public read flashcards"',
  "  on public.flashcards for select",
  "  using (true);",
].join("\n");

const FEEDBACK_API = [
  'import type { VercelRequest, VercelResponse } from "@vercel/node";',
  "",
  "export default function handler(req: VercelRequest, res: VercelResponse) {",
  '  res.setHeader("Access-Control-Allow-Origin", "*");',
  '  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");',
  '  res.setHeader("Access-Control-Allow-Headers", "Content-Type");',
  '  if (req.method === "OPTIONS") return res.status(204).end();',
  "  // ...store feedback...",
  "  return res.status(200).json({ ok: true });",
  "}",
].join("\n");

export const DEMO_REPO: ScanInput = {
  name: "studybuddy-demo",
  source: "demo",
  branch: "main",
  files: [
    { path: "README.md", content: README },
    { path: ".gitignore", content: GITIGNORE },
    { path: ".env", content: ENV_FILE },
    { path: "package.json", content: PACKAGE_JSON },
    { path: "src/App.tsx", content: APP },
    { path: "src/components/NoteCard.tsx", content: NOTE_CARD },
    { path: "src/lib/quiz.ts", content: QUIZ },
    { path: "src/lib/supabase.ts", content: SUPABASE_CLIENT },
    { path: "api/feedback.ts", content: FEEDBACK_API },
    { path: "supabase/schema.sql", content: SCHEMA_SQL },
    { path: "supabase/policies.sql", content: POLICIES_SQL },
  ],
};
