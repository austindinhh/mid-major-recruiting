import { useSyncExternalStore } from "react";

// index.html sets data-theme before first paint (saved choice, else the system setting).
// Until someone picks a theme, the page keeps following the system setting.
export type Theme = "light" | "dark";
const KEY = "theme";
const system = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();

const saved = (): Theme | null => {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
};
const resolve = (): Theme => saved() ?? (system.matches ? "dark" : "light");
const apply = () => {
  document.documentElement.dataset.theme = resolve();
  listeners.forEach((l) => l());
};
system.addEventListener("change", apply);

export function setTheme(theme: Theme) {
  try { localStorage.setItem(KEY, theme); } catch { /* private mode: the choice lasts for this page only */ }
  document.documentElement.dataset.theme = theme;
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (notify) => { listeners.add(notify); return () => listeners.delete(notify); },
    () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
  );
}

export const useDarkMode = () => useTheme() === "dark";
