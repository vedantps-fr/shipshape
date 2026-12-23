import { afterEach, describe, expect, it, vi } from "vitest";
import { scanProject } from "./engine";
import { fetchGitHubRepo } from "./github";
import { hasRule } from "./test-helpers";

function mockRepo(tree: { path: string; type: string; size?: number }[]) {
  const fetched: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    fetched.push(url);
    if (url.includes("/git/trees/")) return new Response(JSON.stringify({ tree }));
    if (url.startsWith("https://api.github.com/")) {
      return new Response(JSON.stringify({ default_branch: "main", full_name: "acme/app" }));
    }
    return new Response("{}");
  });
  return fetched;
}

afterEach(() => vi.unstubAllGlobals());

describe("lockfiles in GitHub scans", () => {
  it("does not report a missing lockfile when the repo has one, even a very large one", async () => {
    const fetched = mockRepo([
      { path: "package.json", type: "blob", size: 2 },
      { path: "package-lock.json", type: "blob", size: 900_000 },
    ]);
    const input = await fetchGitHubRepo("acme/app");
    expect(input.files.map((f) => f.path)).toEqual(["package.json"]);
    expect(hasRule(scanProject(input), "no-lockfile")).toBe(false);
    expect(fetched.some((url) => url.endsWith("package-lock.json"))).toBe(false);
  });

  it("still reports a repo that really has no lockfile", async () => {
    mockRepo([{ path: "package.json", type: "blob", size: 2 }]);
    expect(hasRule(scanProject(await fetchGitHubRepo("acme/app")), "no-lockfile")).toBe(true);
  });
});
