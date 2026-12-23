/** Paths that are never worth reading: build output, dependencies, binaries, lockfiles. */
export const SKIP_DIR =
  /(^|\/)(node_modules|dist|build|out|\.next|\.nuxt|\.output|\.git|coverage|vendor|\.cache|\.turbo|\.svelte-kit|\.vercel|storybook-static|__pycache__|\.venv|venv|target)(\/|$)/i;

export const SKIP_FILE =
  /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|npm-shrinkwrap\.json|composer\.lock|poetry\.lock|uv\.lock|Cargo\.lock|Gemfile\.lock)$|\.(png|jpe?g|gif|webp|ico|bmp|avif|svg|woff2?|ttf|eot|otf|mp[34]|mov|avi|webm|wav|ogg|flac|pdf|zip|gz|tgz|rar|7z|wasm|exe|dll|so|dylib|pyc|class|jar|lock|map)$|(^|\/)(\.DS_Store|Thumbs\.db)$/i;

const LOCKFILE =
  /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|npm-shrinkwrap\.json|composer\.lock|poetry\.lock|uv\.lock|Cargo\.lock|Gemfile\.lock|go\.sum)$/i;

/** A project's own lockfile. We skip its contents, but the readiness check needs to know it exists. */
export function isLockfilePath(path: string): boolean {
  const p = path.replace(/\\/g, "/");
  return LOCKFILE.test(p) && !SKIP_DIR.test(p);
}

export function isSkippedPath(path: string): boolean {
  const p = path.replace(/\\/g, "/");
  return SKIP_DIR.test(p) || SKIP_FILE.test(p);
}

export function displayNameFromFolder(files: { webkitRelativePath?: string; name: string }[]): string {
  const first = files.find((f) => (f.webkitRelativePath || "").includes("/"));
  if (first?.webkitRelativePath) return first.webkitRelativePath.split("/")[0];
  return "local-folder";
}
