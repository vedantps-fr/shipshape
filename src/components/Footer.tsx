import { REPO_URL } from "./Header";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <p className="footer-brand">
          <strong>Shipshape</strong> — the pre-launch audit for vibe-coded apps.
        </p>
        <p className="footer-meta">
          Built for GenHacks 2026 <span aria-hidden="true">·</span> No code leaves your browser{" "}
          <span aria-hidden="true">·</span>{" "}
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
            Source on GitHub
          </a>
        </p>
      </div>
    </footer>
  );
}
