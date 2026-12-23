import { MAX_FILE_BYTES, MAX_FILES } from "./engine";
import { displayNameFromFolder, isLockfilePath, isSkippedPath } from "./filters";
import type { ProjectFile, ScanInput } from "./types";

type RelativeFile = File & { webkitRelativePath?: string };

/**
 * Reads text files picked from a local folder (or a multi-file selection).
 * Nothing leaves the browser: File.text() is purely local.
 */
export async function readLocalFolder(fileList: FileList | File[]): Promise<ScanInput> {
  const all = Array.from(fileList) as RelativeFile[];
  const candidates = all
    .filter((file) => !isSkippedPath(file.webkitRelativePath || file.name))
    .filter((file) => file.size > 0 && file.size <= MAX_FILE_BYTES)
    .slice(0, MAX_FILES);

  if (candidates.length === 0) {
    throw new Error("No readable text files were found in that folder. Pick the project's root folder.");
  }

  const files: ProjectFile[] = [];
  for (const file of candidates) {
    const relative = file.webkitRelativePath || file.name;
    const path = relative.includes("/") ? relative.split("/").slice(1).join("/") : relative;
    if (!path) continue;
    try {
      const content = await file.text();
      if (content.length > 0 && !content.includes("\u0000")) {
        files.push({ path, content });
      }
    } catch {
      // Skip files the browser refuses to read.
    }
  }

  if (files.length === 0) {
    throw new Error("Couldn't read any text files from that folder. Pick the project's root folder.");
  }

  const lockfiles = all
    .map((file) => file.webkitRelativePath || file.name)
    .filter(isLockfilePath)
    .map((path) => (path.includes("/") ? path.split("/").slice(1).join("/") : path));

  files.sort((a, b) => a.path.localeCompare(b.path));
  return {
    name: displayNameFromFolder(all),
    source: "folder",
    files,
    lockfiles,
  };
}
