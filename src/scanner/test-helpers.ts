import { scanProject } from "./engine";
import type { ProjectFile, ScanInput, ScanResult } from "./types";

export function makeInput(files: Record<string, string> | ProjectFile[], name = "test-project"): ScanInput {
  return {
    name,
    source: "folder",
    files: Array.isArray(files) ? files : Object.entries(files).map(([path, content]) => ({ path, content })),
  };
}

export function scan(files: Record<string, string> | ProjectFile[], name?: string): ScanResult {
  return scanProject(makeInput(files, name));
}

export function ruleIds(result: ScanResult): string[] {
  return result.findings.map((f) => f.ruleId);
}

export function hasRule(result: ScanResult, ruleId: string): boolean {
  return result.findings.some((f) => f.ruleId === ruleId);
}

export function finding(result: ScanResult, ruleId: string) {
  return result.findings.find((f) => f.ruleId === ruleId);
}
