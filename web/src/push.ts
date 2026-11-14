import { supabase } from "./supabase";

// Web Push + install helpers (step 11). The VAPID public key comes from the Edge Function `push`.
const FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/push`;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export function registerServiceWorker() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
}

function b64ToBytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function currentSubscription() {
  const reg = await navigator.serviceWorker.ready;
  return { reg, sub: await reg.pushManager.getSubscription() };
}

/** Subscribe this device for the signed-in user. Must run after a click the first time (permission prompt). */
export async function enablePush(): Promise<"ok" | "denied" | "error"> {
  try {
    if (!pushSupported()) return "error";
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return "denied";
    return (await saveSubscription()) ? "ok" : "error";
  } catch {
    return "error";
  }
}

/** Re-link an existing permission/subscription to whoever is signed in now (no prompt). */
export async function saveSubscription(): Promise<boolean> {
  try { return await save(); } catch { return false; }     // e.g. "push service not available": never an unhandled error
}

async function save(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  let { reg, sub } = await currentSubscription();
  if (!sub) {
    const r = await fetch(FN, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
    const { publicKey } = await r.json();
    if (!publicKey) return false;
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  }
  const j = sub.toJSON();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth,
  });
  return !error;
}

/** Before sign-out: this device stops receiving pushes for this user. */
export async function forgetDevice() {
  try {
    if (!pushSupported()) return;
    const { sub } = await currentSubscription();
    if (sub) await supabase.rpc("drop_my_push_subscription", { p_endpoint: sub.endpoint });
  } catch { /* sign-out must never be blocked */ }
}
