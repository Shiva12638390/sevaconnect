/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { NetworkOnly } from "workbox-strategies";

declare let self: ServiceWorkerGlobalScope;

self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Never cache API calls, health probes, WebSockets, or authenticated requests in runtime SW caches
registerRoute(
  ({ url, request }) =>
    url.pathname.startsWith("/api/") ||
    url.pathname === "/api" ||
    url.pathname === "/health" ||
    url.pathname.startsWith("/ws/") ||
    request.headers.has("authorization") ||
    url.hostname !== self.location.hostname,
  new NetworkOnly()
);

// Web Push listener for nearby-event and application alerts
self.addEventListener("push", (event) => {
  let data: { title?: string; body?: string; url?: string } = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "SevaConnect Alert", body: event.data?.text() || "New volunteer update available." };
  }

  const title = data.title || "SevaConnect";
  const options: NotificationOptions = {
    body: data.body || "Open SevaConnect for details.",
    icon: "/logo.svg",
    badge: "/logo.svg",
    data: { url: data.url || "/" }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data as { url?: string } | undefined)?.url || "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
