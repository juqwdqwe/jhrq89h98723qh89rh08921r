// Injected before any page script. Sends every request aimed at a Roblox host
// (built at runtime, e.g. https://${sub}.${domain}) to /_/<host>/... on this origin.
(function () {
  // Static-frontend mode (the bundle on another origin): window.__LARP = { api, front } is put in the page by the server.
  // Then every API call and picture goes to the backend at L.api, with the visitor's settings sent in headers.
  var L = window.__LARP || null, API = null, STATIC = /^(js|css|static|images)\.rbxcdn\.com$/i;
  try { if (L && L.api) API = new URL(L.api); } catch (e) { L = null; }
  function hdrStore() { try { return JSON.parse(localStorage.getItem('larp-hdr') || '{}') || {}; } catch (e) { return {}; } }
  function hdrSave(o) { try { localStorage.setItem('larp-hdr', JSON.stringify(o)); } catch (e) { /* storage blocked */ } }
  function larpHeaders() {
    var o = hdrStore();
    if (!/^[a-f0-9]{16}$/.test(o.vid || '')) { o.vid = ''; for (var i = 0; i < 16; i++) o.vid += Math.floor(Math.random() * 16).toString(16); hdrSave(o); }
    var h = { 'x-larp-vid': o.vid, 'x-larp-front': '1' };
    if (o.state) h['x-larp-state'] = o.state;
    try { var m = sessionStorage.getItem('larp-msgs'); if (m) h['x-larp-msgs'] = m; } catch (e) {}
    try { var im = /^\/(?:catalog|bundles)\/(\d+)/.exec(location.pathname); if (im) h['x-larp-item'] = im[1]; } catch (e) {}
    try { var c = cartStore(); if (c) { if (c.total) h['x-larp-cart'] = String(c.total); if (c.ids) h['x-larp-cart-items'] = c.ids; } } catch (e) {}
    return h;
  }
  // The shopping cart (Roblox's own, drawn on the item pages) keeps its items in this browser: Roblox.AvatarMarketplace.Cart:<userId>. Its total goes to the server with every request
  // so the balance the cart sees covers the whole cart, and its items (type:id) let the server look them up if it has not seen them.
  function cartStore() {
    var k = null;
    for (var i = 0; i < localStorage.length; i++) { var n = localStorage.key(i); if (/^Roblox\.AvatarMarketplace\.Cart:/.test(n)) { k = n; break; } }
    if (!k) return null;
    var c = JSON.parse(localStorage.getItem(k) || '{}'), items = c.items || [], sel = c.selectedItems || {}, ids = [], total = Number(c.totalPrice) || 0;
    items.forEach(function (it) { if (it.itemId && /^(Asset|Bundle)$/.test(it.itemType)) ids.push(it.itemType + ':' + it.itemId); });
    return { total: total, ids: ids.slice(0, 40).join(',') };
  }
  // when the cart's total changes, the page asks for the Robux balance again (the cart only reads it when the page opens)
  try {
    var lastCart = '';
    setInterval(function () {
      var c = null; try { c = cartStore(); } catch (e) {}
      var t = c ? String(c.total) : '';
      if (t !== lastCart) { var first = lastCart === ''; lastCart = t; try { if (!L) document.cookie = 'larpcart=' + (t || 0) + '; Path=/; SameSite=Lax'; } catch (e) {} if (!first) window.dispatchEvent(new CustomEvent('navigation-update-user-currency')); }
    }, 600);
  } catch (e) {}
  function larpTake(v) { if (v) { var o = hdrStore(); o.state = v; hdrSave(o); } }
  function toApi(u) { try { return !!API && new URL(u, location.href).host === API.host; } catch (e) { return false; } }

  // ---- unread messages badge: a new random number (1-30) each time the site is opened ----
  // Kept per tab (sessionStorage), so it stays put while browsing and changes when the site is reopened.
  try {
    var msgs = sessionStorage.getItem('larp-msgs');
    if (!/^([1-9]|[12]\d|30)$/.test(msgs || '')) { msgs = String(1 + Math.floor(Math.random() * 30)); sessionStorage.setItem('larp-msgs', msgs); }
    if (!L) document.cookie = 'larpmsg=' + msgs + '; Path=/; SameSite=Lax';
  } catch (e) { /* storage blocked: the server falls back to the recorded count */ }

  // ---- progress saved in this browser: restore it if the server has lost it (new cookie, cleared data, server reset) ----
  // Runs first, before any page script. larp.js keeps the copy up to date (localStorage key larp-state-v1).
  try {
    if (L) throw 0;   // static mode: the settings already live in this browser (larp-hdr)
    var saved = JSON.parse(localStorage.getItem('larp-state-v1') || 'null');
    if (saved && saved.updated) {
      var xs = new XMLHttpRequest();
      xs.open('GET', '/_state/export', false); xs.send();
      var onServer = JSON.parse(xs.responseText);
      if ((onServer.updated || 0) < saved.updated) {
        var xi = new XMLHttpRequest();
        xi.open('POST', '/_state/import', false);
        xi.setRequestHeader('content-type', 'application/json');
        xi.send(JSON.stringify({ state: saved }));
        if (xi.status === 200 && JSON.parse(xi.responseText).imported) { location.reload(); return; }
      }
    }
  } catch (e) { /* storage blocked or server unreachable: carry on without restoring */ }

  // ---- ?larpdebug=1 : a small panel listing failed or stuck requests, to diagnose problems on a phone ----
  var DEBUG = false;
  try { if (/[?&]larpdebug=1/.test(location.search)) localStorage.setItem('larp-debug', '1'); if (/[?&]larpdebug=0/.test(location.search)) localStorage.removeItem('larp-debug'); DEBUG = localStorage.getItem('larp-debug') === '1'; } catch (e) {}
  var dbgLines = [], dbgBox = null, dbgPending = {};
  function dbgShow() {
    if (!dbgBox) {
      dbgBox = document.createElement('pre');
      dbgBox.style.cssText = 'position:fixed;left:0;right:0;bottom:0;max-height:38vh;overflow:auto;margin:0;padding:6px;background:rgba(0,0,0,.88);color:#9f9;font:10px/1.3 monospace;z-index:2147483647;white-space:pre-wrap;word-break:break-all';
      (document.body || document.documentElement).appendChild(dbgBox);
    }
    dbgBox.textContent = 'larpdebug (add ?larpdebug=0 to turn off)\n' + dbgLines.slice(-25).join('\n');
  }
  function dbg(msg) { if (!DEBUG) return; dbgLines.push(((performance.now() / 1000) | 0) + 's ' + msg); try { dbgShow(); } catch (e) {} }
  if (DEBUG) {
    setInterval(function () { var now = Date.now(); Object.keys(dbgPending).forEach(function (k) { if (now - dbgPending[k].t > 8000 && !dbgPending[k].said) { dbgPending[k].said = 1; dbg('STUCK >8s ' + dbgPending[k].u); } }); }, 2000);
    window.addEventListener('error', function (e) { var t = e.target; if (t && t.tagName === 'IMG') dbg('IMG FAILED ' + String(t.src).slice(0, 110)); else if (t && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) dbg(t.tagName + ' FAILED ' + String(t.src || t.href).slice(0, 110)); else if (e.message) dbg('JS ERROR ' + e.message.slice(0, 100)); }, true);
    dbg('UA ' + navigator.userAgent.slice(0, 90));
  }

  var HOST = /(^|\.)(roblox\.com|rbxcdn\.com|sentry\.io)$/i;
  var SELF = '.' + location.hostname;
  var BASE = location.hostname.split('.').length > 2 ? '.' + location.hostname.split('.').slice(1).join('.') : '';   // roblox.zlarp.app -> .zlarp.app // e.g. metrics.<this site>
  function fixStatic(u, nav) {
    try {
      var url = new URL(u, location.href);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return u;
      var path = url.pathname, host;
      if (url.hostname === location.hostname && url.port !== location.port) { url.port = location.port; return fixStatic(url.href, nav); }   // links built from the host name alone
      if (url.host === API.host) return nav && path.indexOf('/_') !== 0 ? location.origin + path + url.search + url.hash : u;   // page links stay on the frontend
      if (url.host === location.host) {
        if (path.indexOf('/_/') === 0) { var r = path.slice(3), i = r.indexOf('/'); host = r.slice(0, i); path = r.slice(i); }
        else host = 'www.roblox.com';
      } else if (HOST.test(url.hostname)) {
        if (/^(blog|corp|create|about|careers|devforum|developer|support|education|help|[a-z]{2}\.help|en)\.roblox\.com$/i.test(url.hostname)) return u;
        host = url.hostname.toLowerCase();
      } else if (url.hostname.slice(-SELF.length) === SELF) host = url.hostname.slice(0, -SELF.length) + '.roblox.com';
      else if (BASE && url.hostname.slice(-BASE.length) === BASE && url.hostname.split('.').length === location.hostname.split('.').length) host = url.hostname.split('.')[0] + '.roblox.com';   // e.g. metrics.zlarp.app, built from the page's own domain
      else return u;
      if (host === 'roblox.com') host = 'www.roblox.com';
      if (STATIC.test(host)) return location.origin + '/_/' + host + path + url.search + url.hash;   // code, styles, fonts: bundled
      if (host === 'www.roblox.com') return nav ? location.origin + path + url.search + url.hash : API.origin + path + url.search + url.hash;
      return API.origin + '/_/' + host + path + url.search + url.hash;
    } catch (e) { return u; }
  }
  function fix(u, nav) {
    if (API) return fixStatic(u, nav);
    try {
      var url = new URL(u, location.href);
      var hn = url.hostname;
      if (hn === location.hostname && url.port !== location.port) { url.port = location.port; return url.href; }
      if (hn !== location.hostname && hn.slice(-SELF.length) === SELF) {
        return location.origin + '/_/' + hn.slice(0, -SELF.length) + '.roblox.com' + url.pathname + url.search + url.hash;
      }
      if (url.host === location.host || !HOST.test(url.hostname)) return u;
      if (/^(blog|corp|create|about|careers|devforum|developer|support|education|help|[a-z]{2}\.help|en)\.roblox\.com$/i.test(url.hostname)) return u;
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return u;
      var h = url.hostname.toLowerCase();
      if (h === 'www.roblox.com' || h === 'roblox.com') return location.origin + url.pathname + url.search + url.hash;
      return location.origin + '/_/' + url.host + url.pathname + url.search + url.hash;
    } catch (e) { return u; }
  }
  var f = window.fetch;
  window.fetch = function (input, init) {
    if (typeof input === 'string' || input instanceof URL) input = fix(String(input));
    else if (input && input.url) { var n = fix(input.url); if (n !== input.url) input = new Request(n, input); }
    if (API && toApi(input && input.url ? input.url : String(input))) {
      var dk = Math.random(), du = String(input && input.url ? input.url : input).replace(API.origin, '').slice(0, 90);
      dbgPending[dk] = { t: Date.now(), u: 'fetch ' + du };
      var h = new Headers((init && init.headers) || (input && input.headers) || {});
      var lh = larpHeaders(); for (var k in lh) h.set(k, lh[k]);
      init = Object.assign({}, init, { headers: h });
      return f.call(this, input, init).then(function (r) { delete dbgPending[dk]; if (r.status >= 400) dbg(r.status + ' fetch ' + du); larpTake(r.headers.get('x-larp-state')); return r; }, function (err) { delete dbgPending[dk]; dbg('NETWORK ERROR fetch ' + du + ' ' + (err && err.message)); throw err; });
    }
    return f.call(this, input, init);
  };
  var open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, url) {
    var a = [].slice.call(arguments); a[1] = fix(String(url));
    if (API && toApi(a[1])) {
      var x = this;
      var xk = Math.random(), xu = a[1].replace(API.origin, '').slice(0, 90);
      dbgPending[xk] = { t: Date.now(), u: 'xhr ' + xu };
      x.addEventListener('readystatechange', function () { if (x.readyState === 4) { delete dbgPending[xk]; if (x.status === 0) dbg('NETWORK ERROR xhr ' + xu); else if (x.status >= 400) dbg(x.status + ' xhr ' + xu); larpTake(x.getResponseHeader('x-larp-state')); } });
      var r = open.apply(this, a);
      var lh = larpHeaders(); for (var k in lh) x.setRequestHeader(k, lh[k]);
      return r;
    }
    return open.apply(this, a);
  };
  if (navigator.sendBeacon) {
    var sb = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (u, d) { return sb(fix(String(u)), d); };
  }
  function patchProp(proto, prop, nav) {
    var d = Object.getOwnPropertyDescriptor(proto, prop);
    if (!d || !d.set) return;
    Object.defineProperty(proto, prop, { get: d.get, set: function (v) { d.set.call(this, fix(String(v), nav)); }, configurable: true, enumerable: true });
  }
  patchProp(HTMLScriptElement.prototype, 'src');
  patchProp(HTMLImageElement.prototype, 'src');
  patchProp(HTMLLinkElement.prototype, 'href');
  patchProp(HTMLAnchorElement.prototype, 'href', true);
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (a && a.href) { var n = fix(a.href, true); if (n !== a.href) a.setAttribute('href', n); }
  }, true);
  patchProp(HTMLIFrameElement.prototype, 'src');
  var sa = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) {
    if ((n === 'src' || n === 'href') && typeof v === 'string' && (API ? v.charAt(0) !== '#' : /^(https?:)?\/\//.test(v))) v = fix(v, n === 'href' && this.tagName === 'A');
    return sa.call(this, n, v);
  };

  // ---- pages that were not recorded in the archive: their links and buttons do nothing ----
  var ALLOW = [/^\/home$/, /^\/my\/avatar$/, /^\/trades$/, /^\/transactions$/, /^\/users\/inventory$/, /^\/users\/profile$/, /^\/catalog$/, /^\/(catalog|bundles)\/\d+(\/.*)?$/];
  function myId() { var m = document.querySelector('meta[name="user-data"]'); return m && m.getAttribute('data-userid'); }
  function recorded(href) {
    var u;
    try { u = new URL(href, location.href); } catch (e) { return true; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;
    if (u.origin !== location.origin) return false;               // leaving the site
    var p = u.pathname.replace(/\/+$/, '') || '/';
    if (p.indexOf('/_') === 0) return true;                       // our own endpoints
    var id = myId();
    if (id && (p === '/users/' + id + '/profile' || p === '/users/' + id + '/inventory')) return true;
    return ALLOW.some(function (r) { return r.test(p); });
  }
  function guard(e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a || a.closest('.larp-ov')) return;
    var href = a.getAttribute('href');
    if (!href || /^(javascript:|mailto:|tel:)/i.test(href)) return;
    // The avatar editor's item cards link to the item's page, but a click on one is the editor's own: it wears or takes off the item
    // (Roblox's code stops the link). Leave those clicks alone.
    if (a.closest('.avatar-item-list, #avatar-items-container') && a.closest('.item-card-thumb-container, .item-card-link')) return;
    if (recorded(a.href)) {
      // the Marketplace and item pages are Roblox's live ones: from a recorded page, whose own code would try to draw them in place
      // with its older scripts (and show nothing), they are loaded as a new page
      var live = /^\/(catalog|bundles)(\/|$)/, to = new URL(a.href, location.href);
      if (to.origin === location.origin && live.test(to.pathname) && !live.test(location.pathname) && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0 && e.type === 'click') {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); location.assign(to.href);
      }
      return;
    }
    e.preventDefault();
    // The avatar editor's item cards are links too, but clicking one must still reach the page's own
    // handler (it wears the item). Everywhere else the click is swallowed completely.
    if (!a.closest('#avatar-items-container')) { e.stopPropagation(); e.stopImmediatePropagation(); }
  }
  document.addEventListener('click', guard, true);
  document.addEventListener('auxclick', guard, true);
  var wo = window.open;
  window.open = function (url) { return url && !recorded(String(url)) ? null : wo.apply(window, arguments); };
  // realtime sockets are not replayed
  window.WebSocket = function () { throw new Error('websocket disabled'); };
})();
