/* zlarp boot — generated, do not edit */
(function () {
  "use strict";

  if ("serviceWorker" in navigator) {
    addEventListener("load", function () {
      navigator.serviceWorker
        .register("/__zlarp/sw.js", { scope: "/" })
        .catch(function () {
          /* registration is best-effort; the app works without it */
        });
    });
  }

  /* ------------------------------- push hooks ------------------------------ */

  // SW -> page relay: a push arriving while a window is open becomes a DOM
  // event the app can listen for (window.addEventListener("zlarp:push", ...))
  // to play a custom sound or draw in-app UI. Detail: {title, body, url, tag}.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", function (event) {
      var data = event.data;
      if (data && data.type === "zlarp:push") {
        window.dispatchEvent(
          new CustomEvent("zlarp:push", { detail: data.payload })
        );
      }
    });
  }

  function base64urlToBytes(value) {
    var base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    var padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    var raw = atob(padded);
    var bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }

  // Call enable() from a tap handler: Notification.requestPermission() only
  // resolves "granted" inside a user gesture (iOS is strict about this).
  // Resolves {ok:true} or {ok:false, reason:"unsupported"|"denied"|"failed"}.
  function enablePush() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      // On iOS this branch also means "not installed to the home screen" —
      // push exists only inside the installed app (iOS 16.4+).
      return Promise.resolve({ ok: false, reason: "unsupported" });
    }
    return Notification.requestPermission()
      .then(function (permission) {
        if (permission !== "granted") return { ok: false, reason: "denied" };
        return navigator.serviceWorker.ready.then(function (registration) {
          return fetch("/__zlarp/push/key")
            .then(function (response) { return response.json(); })
            .then(function (data) {
              return registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: base64urlToBytes(data.key),
              });
            })
            .then(function (subscription) {
              return fetch("/__zlarp/push/subscribe", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify(subscription),
              }).then(function (response) {
                return response.ok ? { ok: true } : { ok: false, reason: "failed" };
              });
            });
        });
      })
      .catch(function () {
        return { ok: false, reason: "failed" };
      });
  }

  function disablePush() {
    if (!("serviceWorker" in navigator)) return Promise.resolve({ ok: true });
    return navigator.serviceWorker.ready
      .then(function (registration) {
        return registration.pushManager.getSubscription();
      })
      .then(function (subscription) {
        if (!subscription) return { ok: true };
        var endpoint = subscription.endpoint;
        return subscription.unsubscribe().then(function () {
          return fetch("/__zlarp/push/subscribe", {
            method: "DELETE",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ endpoint: endpoint }),
          }).then(function () { return { ok: true }; });
        });
      })
      .catch(function () {
        return { ok: false, reason: "failed" };
      });
  }

  window.zlarp = window.zlarp || {};
  window.zlarp.push = { enable: enablePush, disable: disablePush };
  // Market data (docs/market-data.md): same-origin, cookie-authenticated
  // wrappers over /__zlarp/market/*. They resolve to CoinGecko-shaped JSON
  // and REJECT on any non-2xx (a 401 also trips the reconnect overlay via
  // the fetch wrapper below), so an app never mistakes an error body for a
  // price map. Only ever present on published apps — Vite has no boot.js.
  function marketJson(url) {
    return fetch(url).then(function (response) {
      if (!response.ok) {
        var error = new Error("zlarp market " + response.status);
        error.status = response.status;
        throw error;
      }
      return response.json();
    });
  }

  window.zlarp.market = {
    prices: function (ids, vs) {
      var list = Array.isArray(ids) ? ids.join(",") : String(ids || "");
      return marketJson(
        "/__zlarp/market/prices" +
          "?ids=" + encodeURIComponent(list) +
          "&vs_currencies=" + encodeURIComponent(vs || "usd")
      );
    },
    chart: function (id, days, vs) {
      return marketJson(
        "/__zlarp/market/chart" +
          "?id=" + encodeURIComponent(String(id || "")) +
          "&vs_currency=" + encodeURIComponent(vs || "usd") +
          "&days=" + encodeURIComponent(String(days == null ? 1 : days))
      );
    },
  };

  /* ----------------------------- reconnect overlay -------------------------- */

  var OVERLAY_ID = "__zlarp-reconnect";

  function showReconnect() {
    if (document.getElementById(OVERLAY_ID)) return;
    var overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.setAttribute(
      "style",
      "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;" +
        "justify-content:center;background:rgba(17,17,17,0.82);" +
        "font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text',Inter,sans-serif;"
    );
    var card = document.createElement("div");
    card.setAttribute(
      "style",
      "background:#1a1a1a;border:1px solid rgba(255,255,255,0.1);border-radius:16px;" +
        "padding:24px 28px;max-width:320px;text-align:center;color:#fff;"
    );
    var title = document.createElement("div");
    title.textContent = "Session expired";
    title.setAttribute("style", "font-size:17px;font-weight:600;margin-bottom:6px;");
    var body = document.createElement("div");
    body.textContent = "Reconnect to keep using this app.";
    body.setAttribute("style", "font-size:14px;color:#ddd;margin-bottom:16px;");
    var button = document.createElement("button");
    button.textContent = "Reconnect";
    button.setAttribute(
      "style",
      "font:inherit;font-size:15px;font-weight:600;color:#fff;background:#1E8CF6;" +
        "border:0;border-radius:9999px;padding:10px 22px;cursor:pointer;"
    );
    button.addEventListener("click", function () {
      // A top-level navigation is the only context where the gate can
      // re-auth; reload routes through it and lands back here.
      location.reload();
    });
    card.appendChild(title);
    card.appendChild(body);
    card.appendChild(button);
    overlay.appendChild(card);
    (document.body || document.documentElement).appendChild(overlay);
  }

  var originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function () {
      return originalFetch.apply(this, arguments).then(function (response) {
        try {
          if (
            response &&
            response.status === 401 &&
            response.headers &&
            response.headers.get("x-zlarp-gate")
          ) {
            showReconnect();
          }
        } catch (e) {
          /* never let shell instrumentation break the app's own handling */
        }
        return response;
      });
    };
  }
})();
