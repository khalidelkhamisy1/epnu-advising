// Loading screen (owner, 2026-11-14). The splash is plain HTML in index.html so it paints before this bundle loads.
// It leaves once the app knows who is signed in, but not before the needle has settled (about 1.6 s after the page
// started), so a fast load still shows the whole logo instead of a flash. Reduced motion: no wait.
const SETTLED_MS = 1600;
const FALLBACK_MS = 10000;          // never trap anyone behind the splash if something below fails

let done = false;
export function hideSplash() {
  if (done) return;
  done = true;
  const el = document.getElementById("splash");
  if (!el) return;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const wait = still ? 0 : Math.max(0, SETTLED_MS - performance.now());
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 400);
  }, wait);
}

if (typeof window !== "undefined") setTimeout(hideSplash, FALLBACK_MS);
