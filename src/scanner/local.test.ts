import { describe, expect, it } from "vitest";
import { scanProject } from "./engine";
import { readLocalFolder } from "./local";
import { hasRule } from "./test-helpers";

function file(content: string, name: string, relativePath?: string): File {
  const f = new File([content], name, { type: "text/plain" });
  if (relativePath) Object.defineProperty(f, "webkitRelativePath", { value: relativePath });
  return f;
}

describe("readLocalFolder", () => {
  it("reads files picked with a folder and strips the root folder name", async () => {
    const input = await readLocalFolder([
      file("console.log('hi')", "App.tsx", "my-app/src/App.tsx"),
      file("# My App\n\nnpm install\nnpm run dev", "README.md", "my-app/README.md"),
    ]);
    expect(input.name).toBe("my-app");
    expect(input.source).toBe("folder");
    expect(input.files.map((f) => f.path)).toEqual(["README.md", "src/App.tsx"]);
  });

  it("uses file names when there is no folder path", async () => {
    const input = await readLocalFolder([file("export const x = 1;", "util.ts")]);
    expect(input.name).toBe("local-folder");
    expect(input.files[0].path).toBe("util.ts");
  });

  it("skips dependencies, build output, binaries and empty files", async () => {
    const input = await readLocalFolder([
      file("x", "index.js", "app/index.js"),
      file("junk", "bundle.js", "app/node_modules/pkg/bundle.js"),
      file("junk", "bundle.js", "app/dist/assets/bundle.js"),
      file("PNG", "logo.png", "app/public/logo.png"),
      file("", "empty.ts", "app/src/empty.ts"),
      file("lock", "package-lock.json", "app/package-lock.json"),
      file("lock", "yarn.lock", "app/yarn.lock"),
    ]);
    expect(input.files.map((f) => f.path)).toEqual(["index.js"]);
  });

  it("still knows a lockfile exists, but ignores ones inside dependencies", async () => {
    const manifest = file("{}", "package.json", "app/package.json");
    const own = await readLocalFolder([manifest, file("lock", "package-lock.json", "app/package-lock.json")]);
    expect(own.lockfiles).toEqual(["package-lock.json"]);
    expect(hasRule(scanProject(own), "no-lockfile")).toBe(false);

    const nested = await readLocalFolder([manifest, file("lock", "yarn.lock", "app/node_modules/pkg/yarn.lock")]);
    expect(nested.lockfiles).toEqual([]);
    expect(hasRule(scanProject(nested), "no-lockfile")).toBe(true);
  });

  it("keeps dotfiles such as .env and .gitignore", async () => {
    const input = await readLocalFolder([
      file("VITE_API_URL=https://api.acme.dev", ".env", "app/.env"),
      file("node_modules\n.env\n", ".gitignore", "app/.gitignore"),
      file("export const x = 1;", "index.ts", "app/src/index.ts"),
    ]);
    expect(input.files.map((f) => f.path)).toEqual([".env", ".gitignore", "src/index.ts"]);
  });

  it("rejects an empty selection with a helpful message", async () => {
    await expect(readLocalFolder([])).rejects.toThrow(/root folder/i);
    await expect(
      readLocalFolder([file("x", "bundle.js", "app/node_modules/pkg/bundle.js")]),
    ).rejects.toThrow(/root folder/i);
  });
});
