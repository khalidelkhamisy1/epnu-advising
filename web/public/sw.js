// Service worker: makes the site installable and shows Web Push notifications (step 11).
// It caches nothing, so every page and API call always goes to the network (no stale data, no stored student data).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(Promise.all([self.registration.showNotification(d.title || "الإرشاد الأكاديمي", {
    body: d.body || "",
    silent: false,                    // the phone's notification sound plays (unless the phone itself is on silent)
    vibrate: [200, 100, 200],
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: d.tag,
    renotify: !!d.tag,
    dir: "auto",
    data: { url: d.url || "/" },
  }),
  // open pages play their own ping (sound.ts)
  self.clients.matchAll({ type: "window", includeUncontrolled: true })
    .then((ws) => ws.forEach((w) => w.postMessage({ type: "push" }))),
  ]));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin) {
        await w.focus();
        return w.navigate(url);
      }
    }
    return self.clients.openWindow(url);
  })());
});
