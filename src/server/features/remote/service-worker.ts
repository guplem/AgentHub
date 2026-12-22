// The script of the page's service worker. It is served from /api/remote/sw.js with the header
// Service-Worker-Allowed: /, so its scope is the whole app. It keeps the app's own files for a
// page that opens while the computer cannot be reached, and never keeps any /api answer: the
// person's data stays on the computer. A push is empty: it wakes this worker, which reads the
// newest notice with the device's cookie. Adapted from Eva's service worker.
export const serviceWorkerScript = `
const shell = "agenthub-shell-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== shell).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || /^\\/(api|panels)\\//.test(url.pathname)) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          // Every page of the app is the same page: keep it once, as "/".
          const key = request.mode === "navigate" ? "/" : request;
          const copy = response.clone();
          caches.open(shell).then((cache) => cache.put(key, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === "navigate") {
          const page = await caches.match("/");
          if (page) return page;
        }
        return Response.error();
      }),
  );
});

async function showNewest() {
  let notice = null;
  try {
    const subscription = await self.registration.pushManager.getSubscription();
    const endpoint = subscription ? encodeURIComponent(subscription.endpoint) : "";
    const response = await fetch("/api/remote/notifications/latest?endpoint=" + endpoint, { credentials: "same-origin" });
    if (response.status === 200) notice = await response.json();
  } catch {}
  await self.registration.showNotification(notice ? notice.title : "Agent Hub", {
    body: notice ? notice.body : "",
    tag: notice && notice.tag ? notice.tag : "agenthub",
    data: { url: notice ? notice.url : "/" },
    icon: "/assets/icons/icon-192.png",
  });
}

self.addEventListener("push", (event) => event.waitUntil(showNewest()));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data && event.notification.data.url ? event.notification.data.url : "/";
  // Only a page of this app: anything else opens the start page.
  const target = new URL(path, self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin + "/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window" });
      for (const client of windows) {
        try {
          const moved = await client.navigate(url);
          return (moved || client).focus();
        } catch {}
      }
      return self.clients.openWindow(url);
    })(),
  );
});
`;
