// Appearance (owner, 2026-11-13): "auto" follows the device's light/dark setting; light / dark force it.
// Stored per device. index.html applies it before the first paint so the page never flashes the wrong theme.
export type Theme = "auto" | "light" | "dark";
const KEY = "theme";

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}

export function setTheme(t: Theme) {
  try {
    if (t === "auto") localStorage.removeItem(KEY); else localStorage.setItem(KEY, t);
  } catch { /* private mode: still applies for this visit */ }
  if (t === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

export const nextTheme = (t: Theme): Theme => (t === "auto" ? "light" : t === "light" ? "dark" : "auto");
