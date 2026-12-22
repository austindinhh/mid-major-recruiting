import { useSyncExternalStore } from "react";

// On/off board preferences kept per browser. Player pages ignore them.
function createPref(key: string, fallback: boolean) {
  const listeners = new Set<() => void>();
  let value = fallback;
  try {
    const saved = localStorage.getItem(key);
    if (saved === "on" || saved === "off") value = saved === "on";
  } catch { /* storage blocked: use the default */ }
  const set = (next: boolean) => {
    value = next;
    try { localStorage.setItem(key, next ? "on" : "off"); } catch { /* private mode: lasts for this page only */ }
    listeners.forEach((l) => l());
  };
  const use = () => useSyncExternalStore(
    (notify) => { listeners.add(notify); return () => listeners.delete(notify); },
    () => value,
  );
  return [use, set] as const;
}

export const [useShading, setShading] = createPref("board-shading", true);
export const [useLargeText, setLargeText] = createPref("board-large-text", false);
