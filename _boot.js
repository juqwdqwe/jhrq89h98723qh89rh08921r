// Loader for the static frontend: asks the backend for the personalised page that belongs to the address in the
// browser, then writes it into this document. window.__LARP_BOOT = { api } is set by the small host page.
(function () {
  var API = (window.__LARP_BOOT || {}).api;
  function store() { try { return JSON.parse(localStorage.getItem('larp-hdr') || '{}') || {}; } catch (e) { return {}; } }
  function save(o) { try { localStorage.setItem('larp-hdr', JSON.stringify(o)); } catch (e) { /* storage blocked */ } }
  var o = store();
  if (!/^[a-f0-9]{16}$/.test(o.vid || '')) { o.vid = ''; for (var i = 0; i < 16; i++) o.vid += Math.floor(Math.random() * 16).toString(16); save(o); }
  var msgs = null;
  try {
    msgs = sessionStorage.getItem('larp-msgs');
    if (!/^([1-9]|[12]\d|30)$/.test(msgs || '')) { msgs = String(1 + Math.floor(Math.random() * 30)); sessionStorage.setItem('larp-msgs', msgs); }
  } catch (e) { /* the server falls back to the recorded count */ }

  var path = location.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
  if (path === '/' || path === '') {   // entering the site lands on /home (the address bar too, so the page's own scripts see /home)
    path = '/home';
    history.replaceState(null, '', '/home' + location.search + location.hash);
  }
  var headers = { accept: 'text/html', 'x-larp-vid': o.vid, 'x-larp-front': '1' };
  if (o.state) headers['x-larp-state'] = o.state;
  if (msgs) headers['x-larp-msgs'] = msgs;

  fetch(API + path + location.search, { headers: headers }).then(function (r) {
    var s = r.headers.get('x-larp-state');
    if (s) { var n = store(); n.state = s; n.vid = o.vid; save(n); }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var u = new URL(r.url);
    if (u.host === new URL(API).host && u.pathname !== path) history.replaceState(null, '', u.pathname + u.search + location.hash);   // e.g. /users/profile -> /users/<id>/profile
    return r.text();
  }).then(function (html) {
    var t = /<title>([^<]*)<\/title>/i.exec(html); if (t) document.title = t[1].replace(/&#x27;/g, "'").replace(/&amp;/g, '&');   // the tab shows the real title at once
    document.open(); document.write(html); document.close();
  }).catch(function (e) {
    document.body.innerHTML = '<p style="font:16px sans-serif;padding:24px">Could not load the page (' + e.message + '). <a href="">Try again</a></p>';
  });
})();
