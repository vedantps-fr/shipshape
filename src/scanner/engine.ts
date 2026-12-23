import { normalizePath } from "./helpers";
import { runAllRules } from "./rules";
import { summarize } from "./scoring";
import type { ProjectFile, ScanInput, ScanResult } from "./types";

export const MAX_FILES = 400;
export const MAX_FILE_BYTES = 200_000;

function now(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

export function scanProject(input: ScanInput): ScanResult {
  const started = now();
  const files: ProjectFile[] = input.files
    .map((f) => ({ path: normalizePath(f.path), content: f.content }))
    .filter((f) => typeof f.content === "string" && f.content.length > 0 && f.path.length > 0);

  const findings = runAllRules(files, input.lockfiles);
  const summary = summarize(findings);
  const linesScanned = files.reduce((sum, f) => sum + f.content.split(/\r?\n/).length, 0);

  return {
    findings,
    summary,
    filesScanned: files.length,
    linesScanned,
    durationMs: Math.max(1, Math.round(now() - started)),
  };
}
