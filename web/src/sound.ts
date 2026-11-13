// A short two-tone "ping" made in the browser (no audio file to download). Browsers only allow sound after the
// person has tapped the page once, so the audio context is unlocked on the first tap (owner, 2026-11-13).
let ctx: AudioContext | null = null;
let last = 0;

function unlock() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!ctx && AC) ctx = new AC();
    if (ctx?.state === "suspended") ctx.resume();
  } catch { /* no sound on this browser */ }
}
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
}

export function playPing() {
  const now = Date.now();
  if (!ctx || ctx.state !== "running" || now - last < 3000) return;    // one ping for a burst of messages
  last = now;
  const t0 = ctx.currentTime;
  [[880, 0], [1320, 0.14]].forEach(([f, d]) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + d);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.25);
    o.connect(g).connect(ctx!.destination);
    o.start(t0 + d);
    o.stop(t0 + d + 0.3);
  });
}

// the service worker tells open pages when a push arrives, so an open app pings too
if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", (e) => { if (e.data?.type === "push") playPing(); });
}
