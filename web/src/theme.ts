import { useEffect, useState } from "react";

// Appearance (owner, 2026-11-13): "auto" follows the device's light/dark setting; light / dark force it.
// Stored per device. index.html applies it before the first paint so the page never flashes the wrong theme.
// The top-bar button and More → Appearance share this one store, so they always agree.
export type Theme = "auto" | "light" | "dark";
const KEY = "theme";
const listeners = new Set<() => void>();
const media = typeof window !== "undefined" ? window.matchMedia?.("(prefers-color-scheme: dark)") : undefined;

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return (document.documentElement.dataset.theme as Theme | undefined) ?? "auto";
  }
}

/** What is on screen now: the chosen theme, or the device's when "auto". */
export const isDark = (t: Theme = getTheme()) => (t === "auto" ? !!media?.matches : t === "dark");

export function setTheme(t: Theme) {
  try {
    if (t === "auto") localStorage.removeItem(KEY); else localStorage.setItem(KEY, t);
  } catch { /* private mode: still applies for this visit */ }
  if (t === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  listeners.forEach((f) => f());
}

export const nextTheme = (t: Theme): Theme => (t === "auto" ? "light" : t === "light" ? "dark" : "auto");

/** Current theme + whether it is dark; re-renders when either changes (incl. the device switching in "auto"). */
export function useTheme() {
  const [theme, set] = useState<Theme>(getTheme);
  const [dark, setDark] = useState(() => isDark());
  useEffect(() => {
    const f = () => { set(getTheme()); setDark(isDark()); };
    listeners.add(f);
    media?.addEventListener?.("change", f);
    return () => { listeners.delete(f); media?.removeEventListener?.("change", f); };
  }, []);
  return { theme, dark };
}
