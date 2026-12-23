import { NavLink, Link } from "react-router-dom";
import { setTheme, useTheme } from "../lib/theme";
import styles from "./Shell.module.css";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function Shell({ onSearch }: { onSearch: () => void }) {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <header className={styles.shell}>
      <div className={styles.inner}>
        <Link className={styles.brand} to="/">
          <img src={`${import.meta.env.BASE_URL}block_i.png`} alt="" width="20" height="25" />
          <span>Illinois Transfer Portal Scouting Board</span>
        </Link>
        <nav aria-label="Main" className={styles.nav}>
          <NavLink to="/" end>Board</NavLink>
          <NavLink to="/methodology">Methodology</NavLink>
        </nav>
        <div className={styles.tools}>
          <button type="button" className={styles.search} onClick={onSearch} aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            <span>Search players</span>
            <kbd>{isMac ? "⌘K" : "Ctrl K"}</kbd>
          </button>
          <button type="button" className={styles.theme} onClick={() => setTheme(next)} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </div>
    </header>
  );
}

function SunIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <circle cx="9" cy="9" r="3.4" />
      <path d="M9 1.5v1.8M9 14.7v1.8M1.5 9h1.8M14.7 9h1.8M3.7 3.7l1.3 1.3M13 13l1.3 1.3M3.7 14.3L5 13M13 5l1.3-1.3" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M15.2 11.1A6.6 6.6 0 0 1 6.9 2.8a6.6 6.6 0 1 0 8.3 8.3z" />
    </svg>
  );
}
