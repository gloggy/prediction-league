// Minimal service worker for PWA installability. Network-first so the demo
// never serves stale pages; falls back to cache when offline. Also handles the
// daily/streak Web Push notifications (see lib/push.ts + /api/cron/notify).
const CACHE = "amarti-v2";

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req)),
  );
});

// Daily reminder / streak-save notification.
self.addEventListener("push", (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (_) {}
  const title = data.title || "אמרתי לכם";
  e.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: data.icon || "/mascot/point.png",
      badge: data.icon || "/mascot/point.png",
      dir: "rtl",
      lang: "he",
      tag: "amarti-daily", // collapse: a newer reminder replaces an older one
      data: { url: data.url || "/today" },
    }),
  );
});

// Tapping the notification focuses an open tab or opens the app.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/today";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ("focus" in w) { w.navigate(url); return w.focus(); }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    }),
  );
});
