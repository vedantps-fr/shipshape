import { MAX_FILE_BYTES, MAX_FILES } from "./engine";
import { isLockfilePath, isSkippedPath } from "./filters";
import type { ProjectFile, ScanInput } from "./types";

export interface RepoRef {
  owner: string;
  repo: string;
  branch?: string;
}

export type GitHubErrorKind = "invalid" | "not-found" | "rate-limit" | "empty" | "network" | "unknown";

export class GitHubError extends Error {
  kind: GitHubErrorKind;
  constructor(message: string, kind: GitHubErrorKind) {
    super(message);
    this.name = "GitHubError";
    this.kind = kind;
  }
}

export interface ScanProgress {
  step: "parse" | "repo" | "tree" | "fetch" | "scan";
  detail: string;
  percent?: number;
}

/**
 * Accepts:
 *  - https://github.com/owner/repo
 *  - https://github.com/owner/repo/tree/some-branch
 *  - github.com/owner/repo(.git)
 *  - owner/repo
 */
export function parseRepoUrl(input: string): RepoRef | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^\s?#]+?))?\/?(?:[?#].*)?$/i,
  );
  if (urlMatch) {
    return {
      owner: urlMatch[1],
      repo: urlMatch[2],
      branch: urlMatch[3] ? decodeURIComponent(urlMatch[3]) : undefined,
    };
  }

  const shortMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (shortMatch && shortMatch[1] !== "." && shortMatch[2] !== ".") {
    return { owner: shortMatch[1], repo: shortMatch[2] };
  }
  return null;
}

interface GitHubTreeEntry {
  path: string;
  type: string;
  size?: number;
}

interface GitHubRepoInfo {
  default_branch: string;
  full_name: string;
}

interface GitHubTreeResponse {
  tree: GitHubTreeEntry[];
  truncated?: boolean;
}

const API = "https://api.github.com";

async function apiGet<T>(url: string, owner: string, repo: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
    });
  } catch {
    throw new GitHubError("Couldn't reach GitHub. Check your connection and try again.", "network");
  }

  if (res.status === 404) {
    throw new GitHubError(
      `github.com/${owner}/${repo} wasn't found. Make sure it's a public repo and the spelling is right.`,
      "not-found",
    );
  }
  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers.get("x-ratelimit-remaining");
    if (remaining === "0" || res.status === 429) {
      throw new GitHubError(
        "GitHub's public API rate limit was hit for your network. Wait a few minutes, or scan a local folder instead — that never touches GitHub.",
        "rate-limit",
      );
    }
    throw new GitHubError("GitHub refused the request (403). Try again in a moment.", "unknown");
  }
  if (!res.ok) {
    throw new GitHubError(`GitHub answered with ${res.status}. Try again in a moment.`, "unknown");
  }
  return (await res.json()) as T;
}

function encodeBranch(branch: string): string {
  return branch.split("/").map(encodeURIComponent).join("/");
}

export async function fetchGitHubRepo(
  input: string,
  onProgress?: (progress: ScanProgress) => void,
): Promise<ScanInput> {
  onProgress?.({ step: "parse", detail: "Reading the repository address", percent: 4 });
  const ref = parseRepoUrl(input);
  if (!ref) {
    throw new GitHubError(
      "That doesn't look like a GitHub repo. Paste something like github.com/owner/repo.",
      "invalid",
    );
  }

  onProgress?.({ step: "repo", detail: `Looking up ${ref.owner}/${ref.repo}`, percent: 10 });
  const info = await apiGet<GitHubRepoInfo>(`${API}/repos/${ref.owner}/${ref.repo}`, ref.owner, ref.repo);
  const branch = ref.branch ?? info.default_branch;

  onProgress?.({ step: "tree", detail: `Listing files on ${branch}`, percent: 18 });
  const tree = await apiGet<GitHubTreeResponse>(
    `${API}/repos/${ref.owner}/${ref.repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    ref.owner,
    ref.repo,
  );

  const blobs = (tree.tree ?? [])
    .filter(
      (entry) =>
        entry.type === "blob" &&
        !isSkippedPath(entry.path) &&
        (entry.size === undefined || entry.size <= MAX_FILE_BYTES),
    )
    .slice(0, MAX_FILES);

  const lockfiles = (tree.tree ?? [])
    .filter((entry) => entry.type === "blob" && isLockfilePath(entry.path))
    .map((entry) => entry.path);

  if (blobs.length === 0) {
    throw new GitHubError("That repo has no readable source files to scan.", "empty");
  }

  const files: ProjectFile[] = [];
  let cursor = 0;
  let done = 0;
  const total = blobs.length;
  const branchPath = encodeBranch(branch);

  async function worker(): Promise<void> {
    while (cursor < total) {
      const index = cursor;
      cursor += 1;
      const blob = blobs[index];
      const rawUrl = `https://raw.githubusercontent.com/${ref!.owner}/${ref!.repo}/${branchPath}/${blob.path
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`;
      try {
        const res = await fetch(rawUrl);
        if (res.ok) {
          const text = await res.text();
          if (text.length > 0 && text.length <= MAX_FILE_BYTES && !text.includes("\u0000")) {
            files.push({ path: blob.path, content: text });
          }
        }
      } catch {
        // A single unreadable file should not abort the whole scan.
      }
      done += 1;
      if (done % 4 === 0 || done === total) {
        onProgress?.({
          step: "fetch",
          detail: `Reading files ${done} / ${total}`,
          percent: 20 + Math.round((done / total) * 55),
        });
      }
    }
  }

  onProgress?.({ step: "fetch", detail: `Reading files 0 / ${total}`, percent: 20 });
  await Promise.all(Array.from({ length: Math.min(8, total) }, () => worker()));

  if (files.length === 0) {
    throw new GitHubError("None of the files in that repo could be read as text.", "empty");
  }

  files.sort((a, b) => a.path.localeCompare(b.path));
  onProgress?.({ step: "scan", detail: `Scanning ${files.length} files`, percent: 80 });

  return {
    name: `${ref.owner}/${ref.repo}`,
    source: "github",
    branch,
    url: `https://github.com/${ref.owner}/${ref.repo}`,
    files,
    lockfiles,
  };
}
