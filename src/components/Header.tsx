import { Github } from "lucide-react";

interface HeaderProps {
  onHome: () => void;
  showAnchors?: boolean;
}

export const REPO_URL = "https://github.com/vedantps-fr/shipshape";

export function BrandMark() {
  return (
    <svg className="brand-svg" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="currentColor" />
      <path
        d="M8.4 16.7l4.6 4.6 10.2-11.2"
        fill="none"
        stroke="#f2eee3"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="25.2" cy="7.6" r="3" fill="#c0351f" />
    </svg>
  );
}

export function Header({ onHome, showAnchors = false }: HeaderProps) {
  return (
    <header className="topbar">
      <button type="button" className="brand" onClick={onHome} aria-label="Shipshape — back to start">
        <BrandMark />
        <span className="brand-name">SHIPSHAPE</span>
      </button>

      <nav className="topnav" aria-label="Primary">
        {showAnchors && (
          <>
            <a href="#checks">What we check</a>
            <a href="#how">How it works</a>
          </>
        )}
        <a className="topnav-gh" href={REPO_URL} target="_blank" rel="noopener noreferrer">
          <Github size={15} aria-hidden="true" />
          GitHub
        </a>
        <span className="topnav-tag">GenHacks &rsquo;26</span>
      </nav>
    </header>
  );
}
