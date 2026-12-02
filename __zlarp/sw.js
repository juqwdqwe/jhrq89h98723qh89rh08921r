/* zlarp platform service worker v2.41070774 — generated, do not edit */
"use strict";

const OFFLINE_URL = "/__zlarp/offline.html";
const CACHE_NAME = "zlarp-shell-v2.41070774";
const PUSH_KEY_URL = "/__zlarp/push/key";
const PUSH_SUBSCRIBE_URL = "/__zlarp/push/subscribe";
const PUSH_MESSAGE_TYPE = "zlarp:push";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.add(new Request(OFFLINE_URL, { cache: "reload" }));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Delete EVERY other cache on this origin — ours from older shell
      // versions and anything a developer service worker left behind.
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)),
      );
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable();
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  // Navigations only. Everything else falls through to the network with no
  // service-worker involvement and is NEVER cached here.
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      try {
        // Navigation preload runs the network fetch in parallel with SW
        // startup; use it when the browser supplied it.
        const preloaded = await event.preloadResponse;
        if (preloaded) return preloaded;
        return await fetch(event.request);
      } catch {
        // Network failure (offline, DNS, aborted) — not an HTTP error.
        // Gateway 302s/401s return above as ordinary responses.
        const cached = await caches.match(OFFLINE_URL);
        return cached || Response.error();
      }
    })(),
  );
});

/* ---------------------------------- push ---------------------------------- */

// Safari (iOS and macOS) revokes a push subscription after pushes that show
// no notification, so on Apple platforms the banner always appears. Chrome
// on a Mac says "Macintosh" too and gets the always-show path — harmless in
// the safe direction.
const APPLE = /iPhone|iPad|iPod|Macintosh/.test(self.navigator.userAgent);

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    /* a malformed payload still must show SOMETHING on iOS */
  }
  const title = typeof payload.title === "string" && payload.title ? payload.title : "Notification";
  const body = typeof payload.body === "string" ? payload.body : "";
  const url = typeof payload.url === "string" && payload.url.startsWith("/") ? payload.url : "/";
  const tag = typeof payload.tag === "string" ? payload.tag : undefined;

  event.waitUntil(
    (async () => {
      // Relay to open windows first: a foreground app can play its own
      // sound/UI off the zlarp:push event (web push has no custom sounds).
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        client.postMessage({ type: PUSH_MESSAGE_TYPE, payload: { title, body, url, tag } });
      }
      // Focused window + a platform that tolerates it: the in-app surface
      // replaces the system banner. Everywhere else the notification shows.
      const focused = windows.some((client) => client.focused);
      if (focused && !APPLE) return;
      await self.registration.showNotification(title, {
        body,
        tag,
        data: { url },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        if ("focus" in client) {
          await client.focus();
          if (url !== "/" && "navigate" in client) {
            try {
              await client.navigate(url);
            } catch {
              /* cross-window navigate can be refused; focus is enough */
            }
          }
          return;
        }
      }
      // openWindow is a real navigation, so it crosses the gateway and
      // entitlement is checked before anything renders.
      await self.clients.openWindow(url);
    })(),
  );
});

// The push service can rotate a subscription out from under us. Re-subscribe
// with the current key and re-register — best-effort: the fetch carries the
// app_session cookie, and if that has expired the next foreground visit
// re-subscribes through the app instead.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keyResponse = await fetch(PUSH_KEY_URL);
        if (!keyResponse.ok) return;
        const { key } = await keyResponse.json();
        if (!key) return;
        const subscription = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64urlToBytes(key),
        });
        await fetch(PUSH_SUBSCRIBE_URL, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(subscription),
        });
      } catch {
        /* nothing to do offline / signed out */
      }
    })(),
  );
});

function base64urlToBytes(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
