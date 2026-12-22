import { useCallback, useEffect, useRef, useState } from "react";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { Hero } from "./components/Hero";
import { Report } from "./components/Report";
import { Scanning } from "./components/Scanning";
import { DEMO_REPO } from "./scanner/demo";
import { scanProject } from "./scanner/engine";
import { fetchGitHubRepo, GitHubError, type ScanProgress } from "./scanner/github";
import { readLocalFolder } from "./scanner/local";
import type { ScanInput, ScanResult } from "./scanner/types";

type View =
  | { name: "home" }
  | { name: "scanning" }
  | { name: "report"; input: ScanInput; result: ScanResult };

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export function App() {
  const [view, setView] = useState<View>({ name: "home" });
  const [progress, setProgress] = useState<{ percent: number; detail: string }>({
    percent: 0,
    detail: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [lastUrl, setLastUrl] = useState("");
  const runIdRef = useRef(0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [view.name]);

  const finishScan = useCallback(async (input: ScanInput, runId: number) => {
    const stillCurrent = () => runId === runIdRef.current;

    setProgress({ percent: 80, detail: "Hunting for leaked keys and tokens" });
    await sleep(320);
    if (!stillCurrent()) return;

    setProgress({ percent: 83, detail: "Checking tables, RLS and Firebase rules" });
    await sleep(320);
    if (!stillCurrent()) return;

    setProgress({ percent: 86, detail: "Reviewing HTML sinks, CORS and launch readiness" });
    await sleep(320);
    if (!stillCurrent()) return;

    setProgress({ percent: 91, detail: "Compiling the report" });
    const result = scanProject(input);
    await sleep(360);
    if (!stillCurrent()) return;

    setProgress({ percent: 100, detail: "Done" });
    setView({ name: "report", input, result });
  }, []);

  const run = useCallback(
    async (fetcher: (onProgress: (progress: ScanProgress) => void) => Promise<ScanInput>) => {
      const runId = ++runIdRef.current;
      setError(null);
      setProgress({ percent: 3, detail: "Warming up the checklist" });
      setView({ name: "scanning" });
      try {
        const input = await fetcher((update) => {
          if (runId !== runIdRef.current) return;
          setProgress((previous) => ({
            percent: Math.max(previous.percent, update.percent ?? previous.percent),
            detail: update.detail,
          }));
        });
        if (runId !== runIdRef.current) return;
        await finishScan(input, runId);
      } catch (caught) {
        if (runId !== runIdRef.current) return;
        const message =
          caught instanceof GitHubError || caught instanceof Error
            ? caught.message
            : "Something went wrong while scanning. Try again.";
        setError(message);
        setView({ name: "home" });
      }
    },
    [finishScan],
  );

  const handleGithub = useCallback(
    (url: string) => {
      setLastUrl(url);
      void run((onProgress) => fetchGitHubRepo(url, onProgress));
    },
    [run],
  );

  const handleDemo = useCallback(() => {
    void run(async (onProgress) => {
      onProgress({ step: "parse", detail: "Opening the demo project", percent: 8 });
      await sleep(260);
      onProgress({ step: "fetch", detail: "Reading 11 files from studybuddy-demo", percent: 44 });
      await sleep(340);
      onProgress({ step: "scan", detail: "Scanning 11 files", percent: 78 });
      await sleep(200);
      return DEMO_REPO;
    });
  }, [run]);

  const handleFolder = useCallback(
    (files: FileList) => {
      void run(async (onProgress) => {
        onProgress({ step: "parse", detail: "Reading the local folder", percent: 10 });
        const input = await readLocalFolder(files);
        onProgress({ step: "scan", detail: `Scanning ${input.files.length} files`, percent: 78 });
        await sleep(220);
        return input;
      });
    },
    [run],
  );

  const handleReset = useCallback(() => {
    runIdRef.current += 1;
    setError(null);
    setView({ name: "home" });
  }, []);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header onHome={handleReset} showAnchors={view.name === "home"} />
      <div id="main">
        {view.name === "home" && (
          <Hero
            onGithub={handleGithub}
            onFolder={handleFolder}
            onDemo={handleDemo}
            error={error}
            initialUrl={lastUrl}
            onClearError={() => setError(null)}
          />
        )}
        {view.name === "scanning" && <Scanning percent={progress.percent} detail={progress.detail} />}
        {view.name === "report" && <Report input={view.input} result={view.result} onReset={handleReset} />}
      </div>
      <Footer />
    </div>
  );
}
