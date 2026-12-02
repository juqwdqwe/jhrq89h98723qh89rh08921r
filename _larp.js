// Hold the mouse / a finger down for 1.2 seconds anywhere on a page to open the edit popup.
// The popup lists only the things that are editable on the page that is currently open.
(function () {
  var HOLD_MS = 1200, SLOP = 12, SHOW_RING_AFTER = 250;

  // ---------- keep a copy of the progress in this browser ----------
  // The server keeps each visitor's state too; this copy lets shim.js restore it if the server ever loses it.
  var SAVE_KEY = 'larp-state-v1';
  function readSaved() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { return null; } }
  function pullState() {
    fetch('/_state/export').then(function (r) { return r.json(); }).then(function (server) {
      var local = readSaved();
      // never let an older/empty server state overwrite newer progress saved here (shim.js restores that instead)
      if (!local || ((server.updated || 0) >= (local.updated || 0) && JSON.stringify(server) !== JSON.stringify(local))) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(server)); } catch (e) {} }
    }).catch(function () {});
  }
  pullState();
  // the profile's random picks are made in the background on every page, so opening the profile never waits for them
  setTimeout(function () { fetch('/_state/seed', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(pullState).catch(function () {}); }, 1500);
  setInterval(pullState, 3000);
  document.addEventListener('visibilitychange', pullState);
  window.addEventListener('pagehide', pullState);

  // ---------- which page are we on ----------
  function pageKind() {
    var p = location.pathname.replace(/\/+$/, '');
    if (p === '/home') return 'home';
    if (/^\/users\/\d+\/profile$/.test(p)) return 'profile';
    if (p === '/users/inventory' || /^\/users\/\d+\/inventory$/.test(p)) return 'inventory';
    if (p === '/my/avatar') return 'avatar';
    if (p === '/transactions') return 'transactions';
    if (p === '/trades') return 'trades';
    if (p === '/redeem') return 'redeem';
    if (p === '/my/account' || p === '/my/settings') return 'settings';
    if (/^\/users\/\d+\/trade$/.test(p) || /^\/trades\/\d+\/counter$/.test(p)) return 'trades';
    if (/^\/communities\/\d+(\/|$)/.test(p)) return 'community';
    return 'other';
  }
  var TITLES = { home: 'Home', profile: 'Profile', inventory: 'Inventory', avatar: 'Avatar Editor', transactions: 'Transactions', trades: 'Trades', redeem: 'Redeem Codes', community: 'Community', settings: 'Settings', other: 'This page' };

  // ---------- styles ----------
  var css = '\
.larp-noselect,.larp-noselect *{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}\
.larp-ring{position:fixed;z-index:2147483646;width:112px;height:112px;margin:-56px 0 0 -56px;pointer-events:none;opacity:0;transition:opacity .15s}\
.larp-ring.on{opacity:1}\
.larp-pill{position:fixed;z-index:2147483000;display:none;background:#335fff;color:#fff;border:0;border-radius:14px;padding:5px 11px;font:600 12px/1.2 sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);cursor:pointer}\
.larp-pe{position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;font-family:sans-serif}\
.larp-pe .box{background:#fff;color:#222;border-radius:14px;padding:16px;width:min(340px,92vw);text-align:center;box-sizing:border-box}\
.larp-pe h3{margin:0 0 4px;font-size:17px}.larp-pe p{margin:0 0 6px;font-size:12px;color:#666}\
.larp-pe .view{width:260px;height:260px;border-radius:50%;overflow:hidden;margin:10px auto;position:relative;background:#e3e5e8;touch-action:none;cursor:grab;box-shadow:inset 0 0 0 2px rgba(0,0,0,.08)}\
.larp-pe .view img{position:absolute;left:0;top:0;max-width:none;-webkit-user-select:none;user-select:none;pointer-events:none}\
.larp-pe input[type=range]{width:100%}\
.larp-pe .row{display:flex;gap:8px;justify-content:center;margin-top:10px}\
.larp-ring circle{fill:rgba(255,255,255,.85);stroke:#335fff;stroke-width:5;stroke-linecap:round;transform:rotate(-90deg);transform-origin:50% 50%}\
.larp-ov{position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px;font-family:inherit}\
.larp-card{background:#fff;color:#393b3d;width:min(560px,100%);max-height:calc(100vh - 24px);overflow:auto;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.35);font-size:14px;line-height:1.4}\
.larp-card *{box-sizing:border-box;font-family:inherit}\
.larp-h{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid #e3e5e9;position:sticky;top:0;background:#fff;z-index:1}\
.larp-h b{font-size:20px}\
.larp-x{border:0;background:none;font-size:26px;line-height:1;cursor:pointer;color:#606162;padding:0 4px}\
.larp-b{padding:8px 20px 20px}\
.larp-s{margin-top:16px}\
.larp-s h4{margin:0 0 8px;font-size:15px}\
.larp-note{color:#606162;font-size:12.5px;margin:4px 0 8px}\
.larp-row{display:flex;gap:10px;margin-bottom:8px}\
.larp-f{flex:1;min-width:0}\
.larp-f label{display:block;font-size:12px;color:#606162;margin-bottom:3px}\
.larp-f select{width:100%;height:36px;border:1px solid #bdbebe;border-radius:8px;padding:0 10px;font-size:14px;color:#393b3d;background:#fff}\
.larp-f textarea{width:100%;border:1px solid #bdbebe;border-radius:8px;padding:8px 10px;font-size:14px;color:#393b3d;background:#fff;resize:vertical;font-family:inherit}\
.larp-f textarea:focus{outline:2px solid #335fff;border-color:#335fff}\
.larp-f select:focus{outline:2px solid #335fff;border-color:#335fff}\
.larp-chk{display:flex;align-items:center;gap:8px;font-size:13px;margin:4px 0 10px}\
.larp-chk input{width:16px;height:16px}\
.larp-f input,.larp-add input{width:100%;height:36px;border:1px solid #bdbebe;border-radius:8px;padding:0 10px;font-size:14px;color:#393b3d;background:#fff}\
.larp-f input:focus,.larp-add input:focus{outline:2px solid #335fff;border-color:#335fff}\
.larp-btn{height:36px;border:0;border-radius:8px;padding:0 16px;font-size:14px;font-weight:600;cursor:pointer;background:#335fff;color:#fff;white-space:nowrap}\
.larp-btn.sec{background:#e3e5e9;color:#393b3d}\
.larp-btn.sm{height:28px;padding:0 10px;font-size:12px}\
.larp-btn[disabled]{opacity:.55;cursor:default}\
.larp-add{display:flex;gap:8px}\
.larp-err{color:#c62828;font-size:12.5px;min-height:18px;margin-top:4px}\
.larp-list{display:flex;flex-direction:column;gap:6px;margin-top:8px;max-height:260px;overflow:auto}\
.larp-it{display:flex;align-items:center;gap:10px;border:1px solid #e3e5e9;border-radius:8px;padding:6px 8px}\
.larp-it img{width:44px;height:44px;border-radius:6px;background:#d0d4d9;object-fit:cover;flex:none}\
.larp-it .n{flex:1;min-width:0}.larp-it .n div:first-child{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\
.larp-it .n div:last-child{font-size:12px;color:#606162}\
.larp-foot{display:flex;gap:8px;justify-content:space-between;margin-top:20px;flex-wrap:wrap}\
.larp-empty{color:#8c8d8e;font-size:13px;padding:6px 0}\n.larp-code{border:1px solid #e3e5e9;border-radius:10px;padding:10px;margin-top:10px}\n.larp-code .larp-add input.code{font-weight:600}\n.larp-code .larp-f{margin-top:8px}\n.larp-code .larp-list{max-height:none}\n.larp-sub{display:block;font-size:12px;font-weight:600;color:#606162;margin:10px 0 0}\n.larp-themes{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}\n.larp-theme{display:flex;align-items:center;gap:6px;height:32px;border:1px solid #e3e5e9;border-radius:8px;background:#fff;color:#393b3d;font-size:12px;font-weight:600;cursor:pointer;padding:0 8px;text-align:left}\n.larp-theme i{width:14px;height:14px;border-radius:50%;flex:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}\n.larp-theme span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.larp-theme.on{border-color:#335fff;box-shadow:inset 0 0 0 1px #335fff}\n.larp-seg{display:flex;gap:6px;margin-top:6px}\n.larp-seg button{flex:1;height:34px;border:0;border-radius:8px;background:#ececf0;color:#393b3d;font-size:13px;font-weight:600;cursor:pointer}\n.larp-seg button.on{background:#335fff;color:#fff}\n.larp-tipbox{background:#fff;color:#202227;border-radius:16px;padding:22px 20px 16px;width:min(320px,92vw);box-shadow:0 8px 30px rgba(0,0,0,.3);text-align:center}\n.larp-tipbox p{margin:0;font-size:16px;line-height:22px;font-weight:600}\n.larp-tipchk{display:flex;align-items:center;justify-content:center;gap:8px;margin:16px 0 14px;font-size:13.5px;color:#4c505e;cursor:pointer}\n.larp-tipchk input{width:18px;height:18px}\n.larp-tipbox .larp-btn{display:block;width:100%;height:42px;font-size:15px}\nhtml.larp-plus .icon-filled-premium{-webkit-mask:none!important;mask:none!important;background:transparent url(data:image/png;base64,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) center/auto 15px no-repeat!important}';
  var style = document.createElement('style');
  style.textContent = css;

  // ---------- long press ----------
  var timer = null, ringTimer = null, startX = 0, startY = 0, ring = null, circle = null, swallowClick = 0, modalOpen = false;
  var CIRC = 2 * Math.PI * 24;

  function makeRing() {
    if (!style.parentNode) document.head.appendChild(style);   // the ring needs its styles before the popup ever opens
    var ns = 'http://www.w3.org/2000/svg';
    ring = document.createElementNS(ns, 'svg');
    ring.setAttribute('class', 'larp-ring');
    ring.setAttribute('viewBox', '0 0 56 56');
    circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', 28); circle.setAttribute('cy', 28); circle.setAttribute('r', 24);
    circle.style.strokeDasharray = CIRC;
    circle.style.strokeDashoffset = CIRC;
    ring.appendChild(circle);
    document.body.appendChild(ring);
  }
  function cancel() {
    clearTimeout(timer); clearTimeout(ringTimer); timer = ringTimer = null;
    if (ring) { ring.classList.remove('on'); circle.style.transition = 'none'; circle.style.strokeDashoffset = CIRC; }
    document.documentElement.classList.remove('larp-noselect');
  }
  function begin(e) {
    if (modalOpen || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target.closest && e.target.closest('.larp-ov, .larp-pill, .larp-pe')) return;
    cancel();
    startX = e.clientX; startY = e.clientY;
    document.documentElement.classList.add('larp-noselect');
    ringTimer = setTimeout(function () {
      if (!ring) makeRing();
      ring.style.left = startX + 'px'; ring.style.top = startY + 'px';
      ring.classList.add('on');
      circle.style.transition = 'none'; circle.style.strokeDashoffset = CIRC;
      void circle.getBoundingClientRect();
      circle.style.transition = 'stroke-dashoffset ' + (HOLD_MS - SHOW_RING_AFTER) + 'ms linear';
      circle.style.strokeDashoffset = 0;
    }, SHOW_RING_AFTER);
    timer = setTimeout(function () {
      cancel();
      swallowClick = Date.now() + 700;
      openModal();
    }, HOLD_MS);
  }
  function move(e) {
    if (!timer) return;
    if (Math.abs(e.clientX - startX) > SLOP || Math.abs(e.clientY - startY) > SLOP) cancel();
  }
  document.addEventListener('pointerdown', begin, true);
  document.addEventListener('pointermove', move, true);
  document.addEventListener('pointerup', cancel, true);
  document.addEventListener('pointercancel', cancel, true);
  document.addEventListener('scroll', cancel, true);
  document.addEventListener('dragstart', cancel, true);
  document.addEventListener('contextmenu', function (e) { if (timer || Date.now() < swallowClick) e.preventDefault(); }, true);
  // the release that ends the hold must not click whatever is under the finger
  document.addEventListener('click', function (e) {
    if (Date.now() < swallowClick && !(e.target.closest && e.target.closest('.larp-ov'))) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // ---------- api ----------
  function api(path, body) {
    return fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { j.__status = r.status; return j; }); });
  }
  function thumbs(list) {
    if (!list.length) return Promise.resolve({});
    var typeOf = function (i) { return i.kind === 'user' ? 'AvatarHeadshot' : i.kind === 'game' ? 'GameIcon' : i.kind === 'group' ? 'GroupIcon' : i.kind === 'badge' ? 'BadgeIcon' : i.itemType === 'Bundle' ? 'BundleThumbnail' : 'Asset'; };
    var chunks = [];
    for (var c = 0; c < list.length; c += 50) chunks.push(list.slice(c, c + 50));
    return Promise.all(chunks.map(function (part) {
      var req = part.map(function (i, k) { return { requestId: String(k), type: typeOf(i), targetId: i.id, size: '150x150', format: 'webp' }; });
      return fetch('/_/thumbnails.roblox.com/v1/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req) })
        .then(function (r) { return r.json(); })
        .then(function (j) { var m = {}; (j.data || []).forEach(function (d) { m[d.targetId] = d.imageUrl; }); return m; })
        .catch(function () { return {}; });
    })).then(function (maps) { return Object.assign.apply(null, [{}].concat(maps)); });
  }

  // ---------- profile picture editor: drag and zoom what the round picture shows ----------
  function openPfpEditor() {
    if (document.querySelector('.larp-pe')) return;
    if (!style.parentNode) document.head.appendChild(style);
    var V = 260, crop = null, auto = null, scale = 1;
    var img = el('img', { alt: '' });
    var view = el('div', { class: 'view' }, [img]);
    var zoom = el('input', { type: 'range', min: '0.5', max: '3', step: '0.01', value: '1' });
    var msg = el('div', { class: 'larp-err', text: 'Loading your avatar\u2026' });
    var box = el('div', { class: 'box' });
    var ov = el('div', { class: 'larp-pe', onmousedown: function (e) { if (e.target === ov) ov.remove(); } }, [box]);
    function layout() {
      scale = V / crop.side;
      img.style.width = (720 * scale) + 'px'; img.style.height = (720 * scale) + 'px';
      img.style.left = (-crop.left * scale) + 'px'; img.style.top = (-crop.top * scale) + 'px';
      zoom.value = String(Math.min(3, Math.max(0.5, auto.side / crop.side)));
    }
    function setSide(side) {   // zoom around the centre of the circle
      var cx = crop.left + crop.side / 2, cy = crop.top + crop.side / 2;
      crop.side = Math.min(1400, Math.max(40, side)); crop.left = cx - crop.side / 2; crop.top = cy - crop.side / 2; layout();
    }
    var pts = {}, lastDist = 0;
    view.addEventListener('pointerdown', function (e) { view.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY }; lastDist = 0; view.style.cursor = 'grabbing'; });
    view.addEventListener('pointermove', function (e) {
      var p = pts[e.pointerId]; if (!p || !crop) return;
      var ids = Object.keys(pts);
      if (ids.length >= 2) {   // pinch
        pts[e.pointerId] = { x: e.clientX, y: e.clientY };
        var a = pts[ids[0]], b = pts[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (lastDist) setSide(crop.side * lastDist / d);
        lastDist = d; return;
      }
      crop.left -= (e.clientX - p.x) / scale; crop.top -= (e.clientY - p.y) / scale;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY }; layout();
    });
    function up(e) { delete pts[e.pointerId]; lastDist = 0; view.style.cursor = 'grab'; }
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.addEventListener('wheel', function (e) { if (!crop) return; e.preventDefault(); setSide(crop.side * Math.exp(e.deltaY * 0.0015)); }, { passive: false });
    zoom.addEventListener('input', function () { if (crop) setSide(auto.side / Number(zoom.value)); });
    var save = el('button', { class: 'larp-btn', text: 'Save', onclick: function () {
      if (!crop) return;
      save.disabled = true;
      api('/_state/pfp', { dx: (crop.left + crop.side / 2) - (auto.left + auto.side / 2), dy: (crop.top + crop.side / 2) - (auto.top + auto.side / 2), zoom: auto.side / crop.side })
        .then(function () { pullState(); location.reload(); }).catch(function () { save.disabled = false; msg.textContent = 'Could not save. Try again.'; });
    } });
    var reset = el('button', { class: 'larp-btn sec', text: 'Auto', onclick: function () { api('/_state/pfp', { reset: true }).then(function () { pullState(); location.reload(); }); } });
    var cancel2 = el('button', { class: 'larp-btn sec', text: 'Cancel', onclick: function () { ov.remove(); } });
    [el('h3', { text: 'Profile picture' }), el('p', { text: 'Drag the avatar to centre it, and zoom with the slider, the scroll wheel or two fingers.' }), view, zoom, msg, el('div', { class: 'row' }, [reset, cancel2, save])].forEach(function (n) { box.appendChild(n); });
    document.body.appendChild(ov);
    api('/_state/pfp').then(function (r) {
      if (r.error || !r.crop) { msg.textContent = r.error || 'Could not load your avatar.'; return; }
      auto = r.crop; crop = { left: auto.left, top: auto.top, side: auto.side };
      if (r.adjust) { crop.side = auto.side / r.adjust.zoom; crop.left = auto.left + auto.side / 2 + r.adjust.dx - crop.side / 2; crop.top = auto.top + auto.side / 2 + r.adjust.dy - crop.side / 2; }
      img.onload = function () { msg.textContent = ''; layout(); };
      img.src = r.img; layout();
    }).catch(function () { msg.textContent = 'Could not reach the server.'; });
  }

  // ---------- "How to edit" tip: shown on every visit (once per browser tab session) unless switched off ----------
  var TIP_KEY = 'larp-tip-off', TIP_SEEN = 'larp-tip-seen';
  function tipOff() { try { return localStorage.getItem(TIP_KEY) === '1'; } catch (e) { return false; } }
  function showTip() {
    try { if (tipOff() || sessionStorage.getItem(TIP_SEEN) === '1') return; sessionStorage.setItem(TIP_SEEN, '1'); } catch (e) {}
    if (!document.body) return;
    if (!style.parentNode) document.head.appendChild(style);
    var never = el('input', { type: 'checkbox', id: 'larp-tip-never' });
    var ov = el('div', { class: 'larp-ov larp-tip', role: 'alertdialog', 'aria-label': 'How to edit' }, [
      el('div', { class: 'larp-tipbox' }, [
        el('p', { text: 'To edit, hold your finger anywhere on the screen for 1.2 seconds' }),
        el('label', { class: 'larp-tipchk' }, [never, el('span', { text: 'Don’t show this again' })]),
        el('button', { class: 'larp-btn', text: 'Okay', onclick: function () {
          if (never.checked) { try { localStorage.setItem(TIP_KEY, '1'); } catch (e) {} }
          ov.remove();
        } }),
      ]),
    ]);
    document.body.appendChild(ov);
  }
  function startTip() { if (document.body) showTip(); else document.addEventListener('DOMContentLoaded', showTip); }
  startTip();

  // ---------- Plus badge: the page's own Premium icon is shown as the Plus badge when the visitor picked "Plus" ----------
  function applyBadge(s) { if (s && s.badge === 'plus' && !style.parentNode) document.head.appendChild(style); document.documentElement.classList.toggle('larp-plus', !!s && s.badge === 'plus'); }
  fetch('/_state/export').then(function (r) { return r.json(); }).then(applyBadge).catch(function () {});
  // ---------- Redeem Codes page: Roblox's own "Code Successfully Redeemed" dialog ----------
  // It shows one item's picture; a code that gave several items gets all their pictures (two side by side at Roblox's size, three or more
  // smaller in rows of three, like the mobile app). "Equip My Avatar" opens the avatar page on Roblox; here it also puts the items on first.
  if (location.pathname.replace(/\/+$/, '') === '/redeem') {
    var redeemCss = document.createElement('style');
    redeemCss.textContent = '#confirmation-modal .modal-image-container.larp-multi{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;height:auto!important;min-height:0!important}' +
      '#confirmation-modal .modal-image-container.larp-many .modal-thumb{width:100px!important;height:100px!important}' +
      '#confirmation-modal .modal-image-container.larp-many .modal-thumb img{width:100%;height:100%}' +
      '#confirmation-modal .modal-content,#confirmation-modal.modal-content{max-height:calc(100vh - 40px);overflow-y:auto}';
    var seen = null;
    new MutationObserver(function () {
      var box = document.querySelector('#confirmation-modal .modal-image-container');
      if (!box || box === seen) return;
      seen = box;
      if (!redeemCss.parentNode) document.head.appendChild(redeemCss);
      fetch('/_state/export').then(function (r) { return r.json(); }).then(function (s) {
        var ids = (s.lastRedeem || []).slice(1);
        if (!ids.length || !box.isConnected) return;
        var list = ids.map(function (id) { var it = (s.items || []).filter(function (i) { return i.id === id; })[0]; return { id: id, itemType: it ? it.itemType : 'Asset' }; });
        thumbs(list).then(function (m) {
          box.classList.add('larp-multi');
          if (ids.length >= 2) box.classList.add('larp-many');
          list.forEach(function (it) {
            var img = el('img', { alt: 'redeemed-item-thumbnail' });
            if (m[it.id]) img.src = m[it.id];
            box.appendChild(el('span', { class: 'thumbnail-2d-container modal-thumb' }, [img]));
          });
        });
      }).catch(function () {});
    }).observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#confirmation-modal .modal-button');
      if (!b || !/Equip My Avatar/.test(b.textContent)) return;
      e.preventDefault(); e.stopPropagation();
      fetch('/_state/redeem/equip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
        .catch(function () {}).then(function () { location.href = '/my/avatar'; });
    }, true);
  }

  // ---------- Robux page: Send Robux finishes in the page ----------
  // Roblox's web Send window (RobuxRedesign) only lists friends; picking one hands the send to the Roblox app with
  // roblox://navigation/currency_transfer?direction=send&userid=N (Roblox.ProtocolHandlerClientInterface.startDeepLinkFlow), so in a browser
  // nothing happens. Here the same window goes on with the app's own next steps (the mobile app's sheets, measured from the user's captures):
  // amount (25/50/100/200 chips, "Robux are sent instantly with no fees") -> review ("N mutual Friends", "Joined in YYYY", "The recipient will
  // get N Robux.", Send / Edit, the age-check note) -> "You sent N Robux" -> OK. Sending takes the Robux off the balance. Drawn with Roblox's
  // own style classes inside its window (header, balance and close stay Roblox's), so it follows light and dark mode.
  (function () {
    var lastRow = null;   // the friend row that was clicked (its picture and name show at once)
    document.addEventListener('click', function (e) { var r = e.target.closest && e.target.closest('.send-robux-user-row'); if (r) lastRow = r; }, true);
    var css = null;
    function addCss() {
      if (css) return;
      css = document.createElement('style');
      css.textContent = '.larp-send{display:flex;flex-direction:column;align-items:center;padding:8px 20px 20px;text-align:center}' +
        '.larp-send .ls-pic{width:96px;height:96px;border-radius:9999px;overflow:hidden;flex:none}.larp-send .ls-pic img{width:100%;height:100%;object-fit:cover;display:block}' +
        '.larp-send .ls-name{margin-top:12px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.larp-send .ls-amt{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:16px;font:700 36px/44px "Builder Sans",sans-serif;max-width:100%}' +
        '.larp-send .ls-amt .icon{width:36px;height:36px;flex:none}' +
        '.larp-send .ls-amt input{font:inherit;color:inherit;background:none;border:0;outline:0;padding:0;text-align:left;min-width:1ch;max-width:320px}' +
        '.larp-send .ls-chips{display:flex;gap:8px;margin-top:16px}.larp-send .ls-chip{display:flex;align-items:center;gap:4px;height:32px;padding:0 12px;border:0;cursor:pointer}' +
        '.larp-send .ls-chip .icon{width:16px;height:16px}.larp-send .ls-chip.on{outline:2px solid currentColor;outline-offset:-2px}' +
        '.larp-send .ls-btn{width:100%;margin-top:24px;border:0;cursor:pointer}.larp-send .ls-btn:disabled{opacity:.5;cursor:default}' +
        '.larp-send .ls-row{display:flex;gap:12px;width:100%;margin-top:24px}.larp-send .ls-row .ls-btn{margin-top:0;flex:1}' +
        '.larp-send .ls-meta{display:flex;gap:16px;justify-content:center;margin-top:8px}' +
        '.larp-send .ls-note{margin-top:12px}.larp-send .ls-tick{margin:24px 0 8px}';
      document.head.appendChild(css);
    }
    function fmtN(n) { return Number(n).toLocaleString('en-US'); }
    function start(userId) {
      var head = document.querySelector('.send-robux-section-heading');
      var sheet = head && head.closest('.fui-base-sheet-content');
      if (!sheet) return;
      addCss();
      var hide = [sheet.querySelector('.send-robux-search-row'), sheet.querySelector('.send-robux-sheet-body-inset')].filter(Boolean);
      hide.forEach(function (n) { n.style.display = 'none'; });
      var old = sheet.querySelector('.larp-send'); if (old) old.remove();
      var box = el('div', { class: 'larp-send bg-surface-100' });
      sheet.appendChild(box);
      var robuxIcon = function () { var i = sheet.querySelector('.icon-regular-robux'); var c = i ? i.cloneNode(true) : el('span', { class: 'icon icon-regular-robux' }); c.removeAttribute('style'); return c; };
      var img = lastRow && lastRow.querySelector('img');
      var who = { id: String(userId), name: lastRow ? (lastRow.textContent || '').trim() : '', handle: '', img: img ? img.src : '', joined: '' };
      var bal = 0, amount = '';
      api('/_state').then(function (s) { bal = Number(s.robux) || 0; }).catch(function () {});
      fetch('/_/users.roblox.com/v1/users/' + userId).then(function (r) { return r.json(); }).then(function (u) {
        if (u && u.name) { who.handle = u.name; who.name = who.name || u.displayName || u.name; if (u.created) who.joined = String(new Date(u.created).getFullYear()); if (step !== 'amount') draw(); }
      }).catch(function () {});
      if (!who.img) fetch('/_/thumbnails.roblox.com/v1/users/avatar-headshot?userIds=' + userId + '&size=150x150&format=Png&isCircular=false').then(function (r) { return r.json(); })
        .then(function (j) { var u = j && j.data && j.data[0] && j.data[0].imageUrl; if (u) { who.img = u; draw(); } }).catch(function () {});
      var step = 'amount';
      var pic = function () { return el('span', { class: 'ls-pic bg-shift-200' }, [who.img ? el('img', { src: who.img, alt: '' }) : null]); };
      var btn = function (text, primary, fn) { return el('button', { type: 'button', class: 'ls-btn foundation-web-button radius-medium height-1200 text-label-large ' + (primary ? 'bg-action-emphasis content-action-emphasis' : 'bg-action-standard content-action-standard'), text: text, onclick: fn }); };
      function close() { var x = sheet.querySelector('.fui-sheet-close-affordance-container button'); if (x) x.click(); }
      function draw() {
        box.textContent = '';
        var n = Number(amount) || 0;
        if (step === 'amount') {
          box.appendChild(pic());
          box.appendChild(el('div', { class: 'ls-name text-heading-small content-emphasis', text: who.name }));
          var input = el('input', { type: 'text', inputmode: 'numeric', value: amount, placeholder: '0', 'aria-label': 'Amount', autocomplete: 'off' });
          var size = function () { input.style.width = Math.max(1, (input.value || '0').length) + 'ch'; };
          var next = btn('Next', true, function () { if (Number(amount) > 0) { step = 'review'; draw(); } });
          next.disabled = !n;
          input.addEventListener('input', function () {
            var d = input.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 16);
            input.value = d; amount = d; size(); next.disabled = !Number(d);
            [].forEach.call(box.querySelectorAll('.ls-chip'), function (c) { c.classList.toggle('on', c.getAttribute('data-n') === d); });
          });
          input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && Number(amount) > 0) { step = 'review'; draw(); } });
          size();
          box.appendChild(el('label', { class: 'ls-amt content-emphasis' }, [robuxIcon(), input]));
          var chips = el('div', { class: 'ls-chips' });
          [25, 50, 100, 200].forEach(function (c) {
            chips.appendChild(el('button', { type: 'button', class: 'ls-chip radius-circle bg-shift-200 content-emphasis text-label-medium' + (n === c ? ' on' : ''), 'data-n': String(c),
              onclick: function () { amount = String(c); draw(); } }, [robuxIcon(), el('span', { text: String(c) })]));
          });
          box.appendChild(chips);
          box.appendChild(next);
          box.appendChild(el('div', { class: 'ls-note text-body-small content-default', text: 'Robux are sent instantly with no fees' }));
          setTimeout(function () { try { input.focus(); } catch (e) {} }, 0);
        } else if (step === 'review') {
          box.appendChild(pic());
          box.appendChild(el('div', { class: 'ls-name text-heading-small content-emphasis', text: who.name }));
          box.appendChild(el('div', { class: 'text-body-medium content-default', text: '@' + (who.handle || who.name) }));
          box.appendChild(el('div', { class: 'ls-meta text-body-small content-default' }, [el('span', { text: '0 mutual Friends' }), who.joined ? el('span', { text: 'Joined in ' + who.joined }) : null]));
          box.appendChild(el('div', { class: 'ls-amt content-emphasis' }, [robuxIcon(), el('span', { text: fmtN(n) })]));
          box.appendChild(el('div', { class: 'text-body-medium content-default', style: 'margin-top:8px', text: 'The recipient will get ' + fmtN(n) + ' Robux.' }));
          box.appendChild(el('div', { class: 'ls-row' }, [
            btn('Send', true, function () {
              var left = Math.max(0, bal - n);
              api('/_state', { robux: left }).catch(function () {}).then(function () {
                var shown = sheet.querySelector('.text-label-medium.content-emphasis'); if (shown && /^[\d,]+$/.test(shown.textContent.trim())) shown.textContent = fmtN(left);
                // the page's own balance (next to its Send button) only reads the balance when the page opens
                var pageSend = [].filter.call(document.querySelectorAll('button'), function (x) { return /^\s*Send\s*$/.test(x.textContent) && !x.closest('.fui-base-sheet-content'); })[0];
                var leaves = function (p) { return [].filter.call(p.querySelectorAll('span, div'), function (x) { return !x.children.length && x.textContent.trim() === fmtN(bal); }); };
                for (var up = pageSend, i = 0; up && i < 4; i++) { up = up.parentElement; var hit = up ? leaves(up) : []; if (hit.length) { hit.forEach(function (x) { x.textContent = fmtN(left); }); break; } }
                bal = left;
                try { window.dispatchEvent(new CustomEvent('navigation-update-user-currency')); } catch (e) {}
              });
              step = 'sent'; draw();
            }),
            btn('Edit', false, function () { step = 'amount'; draw(); }),
          ]));
          box.appendChild(el('div', { class: 'ls-note text-body-small content-default', text: 'You need an age check or parental consent to send Robux. Once you send, you cannot cancel.' }));
        } else {
          var tick = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          tick.setAttribute('width', '48'); tick.setAttribute('height', '48'); tick.setAttribute('viewBox', '0 0 48 48'); tick.setAttribute('class', 'ls-tick content-emphasis');
          tick.innerHTML = '<circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M14.5 24.5l6.5 6.5 12.5-13.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
          box.appendChild(tick);
          box.appendChild(el('div', { class: 'text-heading-small content-emphasis', text: 'You sent ' + fmtN(n) + ' Robux' }));
          box.appendChild(btn('OK', true, close));
        }
      }
      draw();
    }
    function hook() {
      var R = window.Roblox = window.Roblox || {};
      var P = R.ProtocolHandlerClientInterface = R.ProtocolHandlerClientInterface || {};
      if (P.startDeepLinkFlow && P.startDeepLinkFlow.__larp) return;
      var orig = P.startDeepLinkFlow;
      P.startDeepLinkFlow = function (u) {
        var m = /^roblox:\/\/navigation\/currency_transfer\?(.*)$/.exec(String(u || ''));
        if (m) { var q = new URLSearchParams(m[1]); if (q.get('direction') === 'send' && /^\d+$/.test(q.get('userid') || '')) { start(q.get('userid')); return; } }
        return orig ? orig.apply(this, arguments) : undefined;
      };
      P.startDeepLinkFlow.__larp = true;
    }
    if (/^\/upgrades\/robux\/?$/.test(location.pathname)) { hook(); setInterval(hook, 800); }
  })();

  // ---------- Settings > Browser preferences > Mode is Roblox's own color-mode script: keep the visitor's saved mode in step with it ----------
  // The script marks <body> color-mode-light / -dark / -system; a change after the page loaded is the visitor's choice in that menu
  // (the saved mode is what the next page starts in, and what the edit popup shows).
  (function () {
    function modeOf() { var c = document.body && document.body.classList; return !c ? null : c.contains('color-mode-dark') ? 'dark' : c.contains('color-mode-light') ? 'light' : c.contains('color-mode-system') ? 'system' : null; }
    function watch() {
      var last = modeOf();
      new MutationObserver(function () {
        var m = modeOf();
        if (!m || m === last) return;
        last = m;
        api('/_state', { theme: m === 'system' ? null : m }).catch(function () {});
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch);
  })();

  // ---------- popup ----------
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k]; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]); else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function field(id, label, type, value) {
    var input = el('input', { id: 'larp-' + id, type: type || 'text', value: value == null ? '' : value, autocomplete: 'off' });
    if (type === 'number') { input.min = 0; input.step = 1; }
    return el('div', { class: 'larp-f' }, [el('label', { for: 'larp-' + id, text: label }), input]);
  }

  var overlay = null, dirty = false;
  function close() {
    if (!overlay) return;
    overlay.remove(); overlay = null; modalOpen = false; document.removeEventListener('keydown', onKey, true);
    pullState();
    // Roblox's presence code keeps everyone's dot in localStorage for 30 minutes ("PresenceData"): forget it so changed dots show at once
    if (dirty) { try { localStorage.removeItem('PresenceData'); } catch (e) { /* storage blocked */ } location.reload(); }
  }
  function onKey(e) { if (e.key === 'Escape') close(); }

  function itemRow(it, actionLabel, action, img) {
    var image = el('img', { alt: '' });
    if (img) image.src = img;
    return el('div', { class: 'larp-it' }, [
      image,
      el('div', { class: 'n' }, [el('div', { text: it.name }), el('div', { text: (it.assetTypeName || 'Item') + ' · ID ' + it.id })]),
      el('button', { class: 'larp-btn sec sm', text: actionLabel, onclick: action }),
    ]);
  }

  function openModal() {
    if (modalOpen) return;
    modalOpen = true;
    document.head.appendChild(style);
    var kind = pageKind();
    var body = el('div', { class: 'larp-b' });
    overlay = el('div', { class: 'larp-ov', onmousedown: function (e) { if (e.target === overlay) close(); } }, [
      el('div', { class: 'larp-card', role: 'dialog', 'aria-label': 'Edit page' }, [
        el('div', { class: 'larp-h' }, [el('b', { text: 'Edit — ' + TITLES[kind] }), el('button', { class: 'larp-x', text: '×', 'aria-label': 'Close', onclick: close })]),
        body,
      ]),
    ]);
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKey, true);
    body.appendChild(el('div', { class: 'larp-empty', text: 'Loading…' }));

    api('/_state').then(function (s) { build(body, s, kind); });
  }

  function build(body, s, kind) {
    body.textContent = '';
    var fields = {};
    var account = el('div', { class: 'larp-s' }, [el('h4', { text: 'Account' })]);
    account.appendChild(el('div', { class: 'larp-row' }, [field('username', 'Username', 'text', s.username), field('displayName', 'Display name', 'text', s.displayName || s.username)]));
    account.appendChild(el('div', { class: 'larp-row' }, [field('robux', 'Robux', 'number', s.robux)]));
    // verified badge + Plus / Pro badge next to the name
    var vchk = el('input', { type: 'checkbox', id: 'larp-verified' });
    vchk.checked = !!s.verified;
    account.appendChild(el('label', { class: 'larp-chk' }, [vchk, el('span', { text: 'Verified badge' })]));
    var badgeVal = s.badge === 'plus' || s.badge === 'pro' ? s.badge : 'none';
    var segBtns = {};
    var seg = el('div', { class: 'larp-seg' });
    [['none', 'No badge'], ['plus', 'Plus'], ['pro', 'Pro']].forEach(function (o) {
      segBtns[o[0]] = el('button', { type: 'button', text: o[1], onclick: function () { badgeVal = o[0]; paintSeg(); } });
      seg.appendChild(segBtns[o[0]]);
    });
    function paintSeg() { Object.keys(segBtns).forEach(function (k) { segBtns[k].className = k === badgeVal ? 'on' : ''; }); }
    paintSeg();
    account.appendChild(el('div', { class: 'larp-f' }, [el('label', { text: 'Roblox badge' }), seg]));
    body.appendChild(account);

    // Appearance (every page, like the mobile app): light / dark mode, and the Roblox Plus app theme (Roblox's own theme colours)
    var look = el('div', { class: 'larp-s' }, [el('h4', { text: 'Appearance' })]);
    var modeSeg = el('div', { class: 'larp-seg' });
    var curMode = s.theme === 'dark' ? 'dark' : 'light';
    [['light', 'Light'], ['dark', 'Dark']].forEach(function (o) {
      modeSeg.appendChild(el('button', { type: 'button', class: curMode === o[0] ? 'on' : '', text: o[1], onclick: function () {
        api('/_state', { theme: o[0] }).then(function () { dirty = true; [].forEach.call(modeSeg.children, function (b2) { b2.className = b2.textContent === o[1] ? 'on' : ''; }); });
      } }));
    });
    look.appendChild(el('div', { class: 'larp-f' }, [el('label', { text: 'Mode' }), modeSeg]));
    var themeBox = el('div');
    look.appendChild(el('div', { class: 'larp-f', style: 'margin-top:8px' }, [el('label', { text: 'App theme (Roblox Plus)' }), themeBox]));
    body.appendChild(look);
    // Roblox's own picker (Settings > Browser preferences): Default, then the Dynamic, Calm and Special groups, each with its swatch colour
    api('/_state/themes').then(function (r) {
      var cur = r.appTheme || '';
      var draw = function () {
        themeBox.textContent = '';
        var dark = document.body.classList.contains('dark-theme');
        var groups = [['', [{ id: '', name: 'Default', light: '#ffffff', dark: '#121215' }]]];
        (r.themes || []).forEach(function (t) { var g = groups.filter(function (x) { return x[0] === t.group; })[0]; if (!g) groups.push(g = [t.group, []]); g[1].push(t); });
        groups.forEach(function (g) {
          if (g[0]) themeBox.appendChild(el('span', { class: 'larp-sub', text: g[0] }));
          var grid = el('div', { class: 'larp-themes', style: 'margin-top:4px' });
          g[1].forEach(function (t) {
            grid.appendChild(el('button', { type: 'button', class: 'larp-theme' + (t.id === cur ? ' on' : ''), title: t.group ? t.group + ' theme' : 'No app theme', onclick: function () {
              cur = t.id; draw(); api('/_state', { appTheme: t.id || null }).then(function () { dirty = true; });
            } }, [el('i', { style: 'background:' + (dark ? t.dark : t.light) }), el('span', { text: t.name })]));
          });
          themeBox.appendChild(grid);
        });
      };
      draw();
    }).catch(function () {});
    var numeric = ['robux'];

    // Settings page (Roblox's own Settings app): the account details its tabs show
    var acctOf = null;
    if (kind === 'settings') {
      var av = s.acctView || {};
      var setSec = el('div', { class: 'larp-s' }, [el('h4', { text: 'Account details' }), el('div', { class: 'larp-note', text: 'What Settings shows: Account info, Security and Robux. Shown masked the way Roblox shows them.' })]);
      setSec.appendChild(el('div', { class: 'larp-row' }, [field('acct-e', 'Email address', 'text', av.e), field('acct-p', 'Phone number (optional)', 'text', av.p)]));
      var evChk = el('input', { type: 'checkbox' }); evChk.checked = av.v !== false;
      setSec.appendChild(el('label', { class: 'larp-chk' }, [evChk, el('span', { text: 'Email verified' })]));
      setSec.appendChild(el('div', { class: 'larp-row' }, [field('acct-b', 'Birthday', 'date', av.b)]));
      var gVal = av.g || 1, gBtns = {}, gSeg = el('div', { class: 'larp-seg' });
      var paintG = function () { Object.keys(gBtns).forEach(function (k) { gBtns[k].className = Number(k) === gVal ? 'on' : ''; }); };
      [[1, 'Not set'], [2, 'Male'], [3, 'Female']].forEach(function (o) {
        gBtns[o[0]] = el('button', { type: 'button', text: o[1], onclick: function () { gVal = o[0]; paintG(); } });
        gSeg.appendChild(gBtns[o[0]]);
      });
      paintG();
      setSec.appendChild(el('div', { class: 'larp-f' }, [el('label', { text: 'Gender' }), gSeg]));
      var acChk = el('input', { type: 'checkbox' }); acChk.checked = !!av.ac;
      setSec.appendChild(el('label', { class: 'larp-chk' }, [acChk, el('span', { text: 'Age checked (Roblox age check done)' })]));
      var tChk = el('input', { type: 'checkbox' }); tChk.checked = av.t !== false;
      setSec.appendChild(el('label', { class: 'larp-chk' }, [tChk, el('span', { text: '2-step verification on (email codes)' })]));
      setSec.appendChild(el('span', { class: 'larp-sub', text: 'Robux transfer limits' }));
      setSec.appendChild(el('div', { class: 'larp-row' }, [field('acct-dl', 'Daily limit', 'number', av.dl), field('acct-ml', 'Monthly limit', 'number', av.ml)]));
      body.appendChild(setSec);
      acctOf = function () {
        var v = function (k) { var n = document.getElementById('larp-acct-' + k); return n ? n.value : ''; };
        return { e: v('e').trim(), v: evChk.checked, p: v('p'), b: v('b'), g: gVal, ac: acChk.checked, t: tChk.checked, dl: v('dl'), ml: v('ml') };
      };
    }

    if (kind === 'home' || kind === 'profile') {
      // Status (like the mobile app's): the dot on your picture, and your friends' dots
      var STS = [['online', 'Online'], ['game', 'In a game'], ['studio', 'In Studio'], ['offline', 'Offline']];
      var stSec = el('div', { class: 'larp-s' }, [el('h4', { text: 'Status' }), el('div', { class: 'larp-note', text: 'The coloured dot on your picture, and on your friends’ pictures.' })]);
      var mySeg = el('div', { class: 'larp-seg' });
      STS.forEach(function (o) {
        mySeg.appendChild(el('button', { type: 'button', class: (s.status || 'online') === o[0] ? 'on' : '', text: o[1], onclick: function () {
          api('/_state', { status: o[0] }).then(function () { dirty = true; [].forEach.call(mySeg.children, function (b2) { b2.className = b2.textContent === o[1] ? 'on' : ''; }); });
        } }));
      });
      stSec.appendChild(el('div', { class: 'larp-f' }, [el('label', { text: 'You' }), mySeg]));
      var fsList = el('div', { class: 'larp-list' });
      (s.friendsAll || []).forEach(function (f) {
        var sel = el('select', { 'aria-label': f.name + ' status' });
        STS.forEach(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (((s.fStatus || {})[f.id] || 'offline') === o[0]) op.selected = true; sel.appendChild(op); });
        sel.addEventListener('change', function () { api('/_state', { friendStatus: { id: f.id, status: sel.value } }).then(function () { dirty = true; }); });
        fsList.appendChild(el('div', { class: 'larp-it' }, [el('div', { class: 'n' }, [el('div', { text: f.name }), el('div', { text: f.handle ? '@' + f.handle : 'ID ' + f.id })]), el('div', { class: 'larp-f', style: 'flex:0 0 130px' }, [sel])]));
      });
      if ((s.friendsAll || []).length) { stSec.appendChild(el('span', { class: 'larp-sub', text: 'Friends' })); stSec.appendChild(fsList); }
      body.appendChild(stSec);

      var social = el('div', { class: 'larp-s' }, [el('h4', { text: 'Friends, followers & following' })]);
      social.appendChild(el('div', { class: 'larp-row' }, [field('friends', 'Friends', 'number', s.friends), field('followers', 'Followers', 'number', s.followers), field('following', 'Following', 'number', s.following)]));
      body.appendChild(social);
      numeric.push('friends', 'followers', 'following');
    }
    var friendRefresh = function () {};
    var gameRefresh = function () {};
    if (kind === 'home') {
      var fsec = addBox('Friends list', 'Add real Roblox users by user ID. The rest of your friends are picked at random from real Roblox users, up to the friend count above.', 'Add friend', false,
        { endpoint: '/_state/friend', placeholder: 'Roblox user ID (e.g. 156)', empty: 'Enter a numeric Roblox user ID.', looking: 'Looking up user…' });
      var fbox = el('div', { class: 'larp-list' });
      fsec.appendChild(fbox);
      fsec.appendChild(el('div', { class: 'larp-row', style: 'margin-top:8px' }, [
        el('button', { class: 'larp-btn sec sm', text: 'Re-randomize other friends', onclick: function () { api('/_state/friends/randomize', {}).then(function () { dirty = true; }); this.textContent = 'Done – new random friends on close'; } }),
      ]));
      body.appendChild(fsec);
      friendRefresh = function () {
        api('/_state').then(function (st) {
          renderList(fbox, st.customFriends, 'Remove', function (u) { api('/_state/friend/remove', { id: u.id }).then(function () { dirty = true; friendRefresh(); }); }, 'No custom friends added – all friends are random.');
        });
      };
      friendRefresh();

      var gsec = addBox('Continue section', 'Add real Roblox games by ID — the number in the game’s web address (for example roblox.com/games/920587237/…). The rest of the section is filled with random games.', 'Add game', false,
        { endpoint: '/_state/game', placeholder: 'Roblox game ID (e.g. 920587237)', empty: 'Enter the numeric game ID from the game’s web address.', looking: 'Looking up game…' });
      var gbox = el('div', { class: 'larp-list' });
      gsec.appendChild(gbox);
      gsec.appendChild(el('div', { class: 'larp-row', style: 'margin-top:8px' }, [
        el('button', { class: 'larp-btn sec sm', text: 'Randomize games', onclick: function () { dirty = true; this.textContent = 'Done – new random games on close'; } }),
      ]));
      body.appendChild(gsec);
      gameRefresh = function () {
        api('/_state').then(function (st) {
          renderList(gbox, st.continueGames, 'Remove', function (g) { api('/_state/game/remove', { id: g.id }).then(function () { dirty = true; gameRefresh(); }); }, 'No games added – the whole section is random.');
        });
      };
      gameRefresh();
    }

    var listBox = null;
    function renderList(box, list, actionLabel, onAction, emptyText) {
      box.textContent = '';
      if (!list.length) { box.appendChild(el('div', { class: 'larp-empty', text: emptyText })); return; }
      thumbs(list).then(function (m) {
        list.forEach(function (it) { box.appendChild(itemRow(it, actionLabel, function () { onAction(it); }, m[it.id])); });
      });
    }
    function addBox(title, note, buttonText, wear, opts) {
      opts = opts || {};
      var err = el('div', { class: 'larp-err' });
      var input = el('input', { type: 'text', inputmode: 'numeric', placeholder: opts.placeholder || 'Roblox item ID (e.g. 13184975791)', autocomplete: 'off' });
      var btn = el('button', { class: 'larp-btn', text: buttonText });
      function go() {
        var id = input.value.replace(/\D/g, '');
        if (!id) { err.textContent = opts.empty || 'Enter the numeric ID from the item’s Roblox catalog link.'; return; }
        btn.disabled = true; err.textContent = opts.looking || 'Looking up item…';
        api(opts.endpoint || '/_state/item', { id: id, wear: wear }).then(function (r) {
          btn.disabled = false;
          if (r.error) { err.textContent = r.error; if (r.added) { dirty = true; refresh(); } return; }
          err.textContent = ''; input.value = ''; dirty = true; refresh(); if (opts.after) opts.after(r);
        }).catch(function () { btn.disabled = false; err.textContent = 'Could not reach the server.'; });
      }
      btn.addEventListener('click', go);
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
      return el('div', { class: 'larp-s' }, [el('h4', { text: title }), el('div', { class: 'larp-note', text: note }), el('div', { class: 'larp-add' }, [input, btn]), err]);
    }
    var refresh = function () { friendRefresh(); gameRefresh(); };

    var invRefresh = function () {};
    function makeInventory(heading, note) {
      var sec = el('div', { class: 'larp-s' }, [el('h4', { text: heading }), el('div', { class: 'larp-note', text: note })]);
      var box = el('div', { class: 'larp-list' });
      var restore = el('button', { class: 'larp-btn sec sm', text: 'Restore removed items', style: 'margin-top:8px;display:none' });
      restore.addEventListener('click', function () { api('/_state/inv/restore', {}).then(function () { dirty = true; invRefresh(); }); });
      sec.appendChild(box); sec.appendChild(restore);
      invRefresh = function () {
        api('/_state').then(function (st) {
          renderList(box, st.inventory || [], 'Remove', function (it) { api('/_state/inv/remove', { id: it.id }).then(function () { dirty = true; invRefresh(); }); }, 'Your inventory is empty.');
          restore.style.display = st.removedCount ? '' : 'none';
        });
      };
      return sec;
    }

    if (kind === 'inventory') {
      body.appendChild(addBox('Add an item', 'Add any real Roblox item by ID. It appears in the matching inventory category.', 'Add item', false));
      body.appendChild(makeInventory('Your inventory', 'Every item in your inventory. Remove one and it disappears everywhere, and comes off your avatar if you were wearing it.'));
      refresh = function () { invRefresh(); };
      invRefresh();
    }

    if (kind === 'avatar') {
      var asec = addBox('Avatar', 'Enter any real Roblox item ID to add it to your inventory and wear it. Bundles put on all of their parts.', 'Add & wear', true);
      asec.appendChild(el('h4', { text: 'Currently wearing', style: 'margin-top:14px' }));
      listBox = el('div', { class: 'larp-list' });
      asec.appendChild(listBox);
      body.appendChild(asec);
      refresh = function () {
        api('/_state').then(function (st) {
          var worn = st.wearing.filter(function (w) { return w.assetType !== 27 && w.assetType !== 28 && w.assetType !== 29 && w.assetType !== 30 && w.assetType !== 31; });
          renderList(listBox, worn, 'Take off', function (it) { api('/_state/wear', { id: it.id, op: 'remove' }).then(function () { dirty = true; refresh(); }); }, 'Nothing extra is being worn.');
        });
      };
      var wornRefresh = refresh;
      var csec = el('div', { class: 'larp-s' }, [el('h4', { text: 'Closet' }), el('div', { class: 'larp-note', text: 'Items you own that you are not wearing. Wear puts one on; Delete removes it from your inventory.' })]);
      var cbox = el('div', { class: 'larp-list' });
      csec.appendChild(cbox);
      body.appendChild(csec);
      var closetRefresh = function () {
        api('/_state').then(function (st) {
          var list = st.closet || [];
          cbox.textContent = '';
          if (!list.length) { cbox.appendChild(el('div', { class: 'larp-empty', text: 'Nothing in your closet.' })); return; }
          thumbs(list).then(function (m) {
            list.forEach(function (it) {
              var row = itemRow(it, 'Wear', function () { api('/_state/wear', { id: it.id, op: 'wear' }).then(function () { dirty = true; refresh(); }); }, m[it.id]);
              row.appendChild(el('button', { class: 'larp-btn sec sm', text: 'Delete', onclick: function () { api('/_state/inv/remove', { id: it.id }).then(function () { dirty = true; refresh(); }); } }));
              cbox.appendChild(row);
            });
          });
        });
      };
      body.appendChild(makeInventory('Your inventory', 'Remove an item and it disappears from your inventory and the avatar editor, and comes off your avatar.'));
      refresh = function () { wornRefresh(); closetRefresh(); invRefresh(); };
      refresh();
    }


    if (kind === 'transactions') {
      var tx = el('div', { class: 'larp-s' }, [el('h4', { text: 'Transactions' }), el('div', { class: 'larp-note', text: 'Add Robux coming in or going out. Each one shows on this page under the title you choose.' })]);
      var dirSel = el('select', { id: 'larp-tx-dir' }, [el('option', { value: 'in', text: 'Incoming Robux' }), el('option', { value: 'out', text: 'Outgoing Robux' })]);
      var titleSel = el('select', { id: 'larp-tx-title' });
      var fillTitles = function () {
        titleSel.textContent = '';
        (s.txTitles || []).filter(function (t) { return t.dir === dirSel.value; }).forEach(function (t) { titleSel.appendChild(el('option', { value: t.type, text: t.title })); });
      };
      dirSel.addEventListener('change', fillTitles); fillTitles();
      var selField = function (label, node) { return el('div', { class: 'larp-f' }, [el('label', { text: label }), node]); };
      var amountF = field('tx-amount', 'Amount (Robux)', 'number', '');
      var dateF = field('tx-date', 'Date (optional)', 'date', '');
      var nameF = field('tx-name', 'From / to (optional)', 'text', '');
      var descF = field('tx-desc', 'Description (optional)', 'text', '');
      var balance = el('input', { type: 'checkbox', id: 'larp-tx-balance', checked: 'checked' });
      var txErr = el('div', { class: 'larp-err' });
      var addBtn = el('button', { class: 'larp-btn', text: 'Add transaction' });
      var txList = el('div', { class: 'larp-list' });
      tx.appendChild(el('div', { class: 'larp-row' }, [selField('Direction', dirSel), selField('Title', titleSel)]));
      tx.appendChild(el('div', { class: 'larp-row' }, [amountF, dateF]));
      tx.appendChild(el('div', { class: 'larp-row' }, [nameF, descF]));
      tx.appendChild(el('label', { class: 'larp-chk' }, [balance, el('span', { text: 'Also change my Robux balance by this amount' })]));
      tx.appendChild(addBtn); tx.appendChild(txErr); tx.appendChild(txList);
      body.appendChild(tx);
      var money = function (n) { return Number(n).toLocaleString('en-US'); };
      var drawTx = function (list) {
        txList.textContent = '';
        if (!list.length) { txList.appendChild(el('div', { class: 'larp-empty', text: 'No transactions added yet.' })); return; }
        list.forEach(function (t) {
          var when = new Date(t.created).toLocaleDateString();
          txList.appendChild(el('div', { class: 'larp-it' }, [
            el('div', { class: 'n' }, [
              el('div', { text: t.title + '  ' + (t.dir === 'out' ? '−' : '+') + money(t.amount) + ' Robux' }),
              el('div', { text: when + (t.name ? ' · ' + t.name : '') + (t.desc ? ' · ' + t.desc : '') }),
            ]),
            el('button', { class: 'larp-btn sec sm', text: 'Remove', onclick: function () {
              api('/_state/tx/remove', { id: t.id, applyBalance: balance.checked }).then(function () { dirty = true; reloadTx(); });
            } }),
          ]));
        });
      };
      var reloadTx = function () {
        api('/_state').then(function (st) {
          drawTx(st.transactions || []);
          var r = document.getElementById('larp-robux'); if (r) r.value = st.robux;   // keep the Account field in step when the balance changed
        });
      };
      addBtn.addEventListener('click', function () {
        txErr.textContent = '';
        addBtn.disabled = true;
        api('/_state/tx', {
          dir: dirSel.value, type: titleSel.value, amount: document.getElementById('larp-tx-amount').value,
          date: document.getElementById('larp-tx-date').value, name: document.getElementById('larp-tx-name').value,
          desc: document.getElementById('larp-tx-desc').value, applyBalance: balance.checked,
        }).then(function (r) {
          addBtn.disabled = false;
          if (r.error) { txErr.textContent = r.error; return; }
          dirty = true;
          ['amount', 'name', 'desc'].forEach(function (k) { document.getElementById('larp-tx-' + k).value = ''; });
          drawTx(r.transactions || []);
          var rb = document.getElementById('larp-robux'); if (rb) rb.value = r.robux;
        }).catch(function () { addBtn.disabled = false; txErr.textContent = 'Could not reach the server.'; });
      });
      drawTx(s.transactions || []);
    }

    if (kind === 'trades') {
      // like the mobile app's Trades editor: trades in the Received / Sent / Completed / Closed tabs, each with the other person, up to four
      // items and Robux on each side, a status and a date. Accept and Decline on the page move them the way Roblox does.
      var TABS = [['inbound', 'Received'], ['outbound', 'Sent'], ['completed', 'Completed'], ['inactive', 'Closed']];
      var STAT = { inbound: ['Open', 'Pending', 'Processing'], outbound: ['Open', 'Pending', 'Processing'], completed: ['Completed'], inactive: ['Declined', 'Expired', 'Countered', 'RejectedDueToError', 'InterventionRequired'] };
      var STAT_LABEL = { RejectedDueToError: 'Rejected due to error', InterventionRequired: 'CS Intervention Required' };
      var tl = (s.trades || []).map(function (t) { return JSON.parse(JSON.stringify(t)); });
      var pack = function () { return tl.map(function (t) { return { i: t.i, b: t.b, s: t.s, u: t.u, c: t.c, x: t.x, g: t.give.map(function (x) { return [x.id, x.serial || 0]; }), gr: t.gr, t: t.get.map(function (x) { return [x.id, x.serial || 0]; }), tr: t.tr }; }); };
      var saveTrades = function () { return api('/_state/trades', { trades: pack() }).then(function () { dirty = true; }); };
      var tsec2 = el('div', { class: 'larp-s' }, [el('h4', { text: 'Trades' }), el('div', { class: 'larp-note', text: 'Trades shown on this page. Pick the tab (Received, Sent, Completed or Closed), the other person and what each side puts in: up to four items and Robux (Roblox takes 30% of traded Robux). Accept and Decline on the page move a trade the way Roblox does.' })]);
      var tlist = el('div', { class: 'larp-list' });
      tsec2.appendChild(tlist);
      var form = el('div', { class: 'larp-code' });
      tsec2.appendChild(el('button', { class: 'larp-btn sec sm', style: 'margin-top:10px', text: 'Add a trade', onclick: function () { openForm(null); } }));
      tsec2.appendChild(form);
      form.style.display = 'none';
      body.appendChild(tsec2);
      var money = function (n) { return Number(n || 0).toLocaleString('en-US'); };
      var drawTrades = function () {
        tlist.textContent = '';
        if (!tl.length) { tlist.appendChild(el('div', { class: 'larp-empty', text: 'No trades yet.' })); return; }
        tl.slice().sort(function (a, b) { return b.c - a.c; }).forEach(function (t) {
          var tab = TABS.filter(function (x) { return x[0] === t.b; })[0][1];
          var sum = function (items, r) { return items.length + (items.length === 1 ? ' item' : ' items') + (r ? ' + ' + money(r) + ' Robux' : ''); };
          tlist.appendChild(el('div', { class: 'larp-it' }, [
            el('div', { class: 'n' }, [el('div', { text: tab + ' · ' + (STAT_LABEL[t.s] || t.s) + ' · ' + (t.user.displayName || t.user.name || ('User ' + t.u)) }), el('div', { text: 'You give ' + sum(t.give, t.gr) + ' · you get ' + sum(t.get, t.tr) + ' · ' + new Date(t.c).toLocaleDateString() })]),
            el('button', { class: 'larp-btn sec sm', text: 'Edit', onclick: function () { openForm(t); } }),
            el('button', { class: 'larp-btn sec sm', text: 'Remove', onclick: function () { tl = tl.filter(function (x) { return x.i !== t.i; }); saveTrades().then(drawTrades); } }),
          ]));
        });
      };
      var openForm = function (orig) {
        var t = orig ? JSON.parse(JSON.stringify(orig)) : { i: Date.now(), b: 'inbound', s: 'Open', u: 0, user: null, c: Date.now(), x: Date.now() + 5 * 864e5, give: [], gr: 0, get: [], tr: 0 };
        form.style.display = ''; form.textContent = '';
        form.appendChild(el('h4', { text: orig ? 'Edit trade' : 'New trade', style: 'margin:0 0 8px' }));
        var tabSel = el('select'), stSel = el('select');
        TABS.forEach(function (x) { var o = el('option', { value: x[0], text: x[1] }); if (x[0] === t.b) o.selected = true; tabSel.appendChild(o); });
        var fillSt = function () { stSel.textContent = ''; STAT[t.b].forEach(function (v) { var o = el('option', { value: v, text: STAT_LABEL[v] || v }); if (v === t.s) o.selected = true; stSel.appendChild(o); }); if (STAT[t.b].indexOf(t.s) < 0) t.s = STAT[t.b][0]; };
        tabSel.addEventListener('change', function () { t.b = tabSel.value; fillSt(); });
        stSel.addEventListener('change', function () { t.s = stSel.value; });
        fillSt();
        form.appendChild(el('div', { class: 'larp-row' }, [el('div', { class: 'larp-f' }, [el('label', { text: 'Tab' }), tabSel]), el('div', { class: 'larp-f' }, [el('label', { text: 'Status' }), stSel])]));
        var who = el('div', { class: 'larp-note', text: t.user ? 'With ' + (t.user.displayName || t.user.name) + ' (@' + t.user.name + ')' : 'Nobody picked yet.' });
        var uIn = el('input', { type: 'text', placeholder: 'Username or user ID' }), uErr = el('div', { class: 'larp-err' });
        var findUser = function () {
          if (!uIn.value.trim()) { uErr.textContent = 'Enter a username or user ID.'; return; }
          uErr.textContent = 'Looking up user…';
          api('/_state/trade/user', { q: uIn.value }).then(function (r) { if (r.error) { uErr.textContent = r.error; return; } uErr.textContent = ''; uIn.value = ''; t.u = r.id; t.user = r; who.textContent = 'With ' + r.displayName + ' (@' + r.name + ')'; });
        };
        uIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') findUser(); });
        form.appendChild(el('span', { class: 'larp-sub', text: 'The other person' }));
        form.appendChild(who);
        form.appendChild(el('div', { class: 'larp-add' }, [uIn, el('button', { class: 'larp-btn', text: 'Find', onclick: findUser })]));
        form.appendChild(uErr);
        var sideBox = function (title, key, rkey) {
          var box = el('div');
          var draw = function () {
            box.textContent = '';
            box.appendChild(el('span', { class: 'larp-sub', text: title }));
            t[key].forEach(function (it, k) {
              var ser = el('input', { type: 'text', inputmode: 'numeric', value: it.serial ? String(it.serial) : '', placeholder: 'Serial #', style: 'width:84px;height:28px' });
              ser.addEventListener('input', function () { it.serial = Number(ser.value.replace(/\D/g, '')) || 0; });
              box.appendChild(el('div', { class: 'larp-it' }, [el('div', { class: 'n' }, [el('div', { text: it.name }), el('div', { text: 'Value ' + money(it.rap) + ' · ID ' + it.id })]), ser,
                el('button', { class: 'larp-btn sec sm', text: 'Remove', onclick: function () { t[key].splice(k, 1); draw(); } })]));
            });
            if (t[key].length < 4) {
              var iIn = el('input', { type: 'text', inputmode: 'numeric', placeholder: 'Item ID' }), iErr = el('div', { class: 'larp-err' });
              var add = function () {
                var id = iIn.value.replace(/\D/g, ''); if (!id) { iErr.textContent = 'Enter the item’s ID.'; return; }
                iErr.textContent = 'Looking up item…';
                api('/_state/trade/item', { id: id }).then(function (r) { if (r.error) { iErr.textContent = r.error; return; } t[key].push({ id: r.id, name: r.name, rap: r.rap, serial: 0 }); draw(); });
              };
              iIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') add(); });
              box.appendChild(el('div', { class: 'larp-add', style: 'margin-top:6px' }, [iIn, el('button', { class: 'larp-btn', text: 'Add item', onclick: add })]));
              box.appendChild(iErr);
            }
            var rIn = el('input', { type: 'text', inputmode: 'numeric', value: t[rkey] ? String(t[rkey]) : '', placeholder: '0' });
            rIn.addEventListener('input', function () { t[rkey] = Number(rIn.value.replace(/\D/g, '')) || 0; });
            box.appendChild(el('div', { class: 'larp-f' }, [el('label', { text: 'Robux' }), rIn]));
          };
          draw();
          return box;
        };
        form.appendChild(sideBox('You give', 'give', 'gr'));
        form.appendChild(sideBox('You get', 'get', 'tr'));
        var dIn = el('input', { type: 'date', value: new Date(t.c).toISOString().slice(0, 10) });
        form.appendChild(el('div', { class: 'larp-f', style: 'margin-top:8px' }, [el('label', { text: 'Date' }), dIn]));
        var fErr = el('div', { class: 'larp-err' });
        form.appendChild(el('div', { class: 'larp-row', style: 'margin-top:10px' }, [
          el('button', { class: 'larp-btn', text: 'Save trade', onclick: function () {
            if (!t.u) { fErr.textContent = 'Pick the other person first.'; return; }
            if (!t.give.length && !t.gr && !t.get.length && !t.tr) { fErr.textContent = 'Add at least one item or some Robux.'; return; }
            var day = Date.parse(dIn.value); if (Number.isFinite(day)) { var keep = new Date(t.c); t.c = day + (keep.getUTCHours() * 3600 + keep.getUTCMinutes() * 60) * 1000; t.x = t.c + 5 * 864e5; }
            tl = tl.filter(function (x) { return x.i !== t.i; }).concat([t]);
            saveTrades().then(function () { form.style.display = 'none'; drawTrades(); });
          } }),
          el('button', { class: 'larp-btn sec', text: 'Cancel', onclick: function () { form.style.display = 'none'; } }),
        ]));
        form.appendChild(fErr);
        form.scrollIntoView({ block: 'nearest' });
      };
      drawTrades();
    }

    if (kind === 'community') {
      // like the mobile app's Communities editor: the list of communities you are in, and everything about the one that is open
      var cid = (/^\/communities\/(\d+)/.exec(location.pathname) || [])[1];
      var joinInput = el('input', { type: 'text', inputmode: 'numeric', placeholder: 'Community ID (e.g. 1200769)', autocomplete: 'off' });
      var joinBtn = el('button', { class: 'larp-btn', text: 'Join' });
      var joinErr = el('div', { class: 'larp-err' });
      var cbox2 = el('div', { class: 'larp-list' });
      // "Make your own community" (like the mobile app's): a community that is not on Roblox, owned by you, opened at once to fill in
      var makeBtn = el('button', { class: 'larp-btn sec', text: 'Make your own community', onclick: function () {
        makeBtn.disabled = true;
        api('/_state/comm/create', { name: 'My Community' }).then(function (r) { if (r.id) location.href = '/communities/' + r.id + '/My-Community'; else makeBtn.disabled = false; })
          .catch(function () { makeBtn.disabled = false; });
      } });
      body.appendChild(el('div', { class: 'larp-s' }, [el('h4', { text: 'Your communities' }),
        el('div', { class: 'larp-note', text: 'The communities you are in (the list on the left of this page and on your profile). Add real Roblox communities by ID, the number in the community’s web address, or make your own.' }),
        el('div', { class: 'larp-add' }, [joinInput, joinBtn]), joinErr, el('div', { style: 'margin:8px 0' }, [makeBtn]), cbox2]));
      var doJoin = function () {
        var id = joinInput.value.replace(/\D/g, '');
        if (!id) { joinErr.textContent = 'Enter the numeric community ID.'; return; }
        joinBtn.disabled = true; joinErr.textContent = 'Looking up community…';
        api('/_state/comm', { id: id, join: true }).then(function (r) { joinBtn.disabled = false; if (r.error) { joinErr.textContent = r.error; return; } joinErr.textContent = ''; joinInput.value = ''; dirty = true; drawMine(); drawThis(); })
          .catch(function () { joinBtn.disabled = false; joinErr.textContent = 'Could not reach the server.'; });
      };
      joinBtn.addEventListener('click', doJoin);
      joinInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') doJoin(); });
      var drawMine = function () {
        api('/_state').then(function (st) {
          renderList(cbox2, (st.profileLists && st.profileLists.comms) || [], 'Leave', function (g) { api('/_state/comm', { id: g.id, leave: true }).then(function () { dirty = true; drawMine(); drawThis(); }); }, 'You are not in any community.');
        });
      };
      drawMine();
      var tsec = el('div', { class: 'larp-s' });
      body.appendChild(tsec);
      var drawThis = function () {
        tsec.textContent = '';
        if (!cid) return;
        tsec.appendChild(el('div', { class: 'larp-empty', text: 'Loading this community…' }));
        api('/_state/comm/info', { id: cid }).then(function (inf) {
          tsec.textContent = '';
          if (inf.error) { tsec.appendChild(el('div', { class: 'larp-err', text: inf.error })); return; }
          tsec.appendChild(el('h4', { text: 'This community' }));
          if (!inf.joined) {
            tsec.appendChild(el('div', { class: 'larp-note', text: 'You are not in this community. Join it to set your rank, own it or change what its page shows.' }));
            tsec.appendChild(el('button', { class: 'larp-btn', text: 'Join this community', onclick: function () { api('/_state/comm', { id: cid, join: true }).then(function () { dirty = true; drawMine(); drawThis(); }); } }));
            return;
          }
          var e = inf.edit || {}, L = inf.live;
          tsec.appendChild(el('div', { class: 'larp-note', text: 'What this community’s page shows. Empty fields keep Roblox’s own value.' }));
          var f = function (id2, label, val, ph) { var w = field(id2, label, 'text', val == null ? '' : val); w.querySelector('input').placeholder = ph == null ? '' : String(ph); return w; };
          tsec.appendChild(el('div', { class: 'larp-row' }, [f('c-name', 'Name', e.n, L.name), f('c-members', 'Members', e.m, L.members)]));
          tsec.appendChild(el('div', { class: 'larp-row' }, [f('c-role', 'Your rank', e.r, 'Member')]));
          var own = el('input', { type: 'checkbox', id: 'larp-c-owned' }); own.checked = !!e.o;
          tsec.appendChild(el('label', { class: 'larp-chk' }, [own, el('span', { text: 'You own this community (Owner rank, “By” you, the owner’s menu)' })]));
          var ownerRow = el('div', { class: 'larp-row' }, [f('c-owner', 'Owner (shown as “By …”)', e.on, L.ownerName)]);
          var ov = el('input', { type: 'checkbox' }); ov.checked = e.ov != null ? !!e.ov : L.ownerVerified;
          var ovLab = el('label', { class: 'larp-chk' }, [ov, el('span', { text: 'Owner is verified' })]);
          var paintOwner = function () { ownerRow.style.display = ovLab.style.display = own.checked ? 'none' : ''; };
          own.addEventListener('change', paintOwner); tsec.appendChild(ownerRow); tsec.appendChild(ovLab); paintOwner();
          var ver = el('input', { type: 'checkbox' }); ver.checked = e.v != null ? !!e.v : L.verified;
          tsec.appendChild(el('label', { class: 'larp-chk' }, [ver, el('span', { text: 'Verified badge' })]));
          var desc = el('textarea', { rows: '3', maxlength: '300', placeholder: L.desc }); desc.value = e.d != null ? e.d : '';
          tsec.appendChild(el('div', { class: 'larp-f' }, [el('label', { text: 'Description (up to 300 characters)' }), desc]));
          var stc = el('input', { type: 'checkbox' }); stc.checked = e.st !== 0;
          var afc = el('input', { type: 'checkbox' }); afc.checked = e.af !== 0;
          tsec.appendChild(el('div', { class: 'larp-row', style: 'margin-top:8px' }, [el('label', { class: 'larp-chk' }, [stc, el('span', { text: 'Store tab' })]), el('label', { class: 'larp-chk' }, [afc, el('span', { text: 'Affiliates tab' })])]));
          // social links: platform + title
          var links = (e.s || []).map(function (x) { return [x[0], x[1]]; });
          tsec.appendChild(el('span', { class: 'larp-sub', text: 'Social links' }));
          var lbox = el('div');
          tsec.appendChild(lbox);
          var TYPES = [['YouTube', 'YouTube'], ['Discord', 'Discord'], ['Twitter', 'X'], ['Twitch', 'Twitch'], ['Facebook', 'Facebook'], ['Guilded', 'Guilded']];
          var drawLinks = function () {
            lbox.textContent = '';
            links.forEach(function (x, i) {
              var sel = el('select'); TYPES.forEach(function (t) { var o = el('option', { value: t[0], text: t[1] }); if (t[0] === x[0]) o.selected = true; sel.appendChild(o); });
              sel.addEventListener('change', function () { x[0] = sel.value; });
              var ti = el('input', { type: 'text', value: x[1] || '', placeholder: 'Title' }); ti.addEventListener('input', function () { x[1] = ti.value; });
              lbox.appendChild(el('div', { class: 'larp-add', style: 'margin-top:6px' }, [el('div', { class: 'larp-f', style: 'flex:0 0 120px' }, [sel]), ti, el('button', { class: 'larp-btn sec', text: '×', onclick: function () { links.splice(i, 1); drawLinks(); } })]));
            });
            if (links.length < 6) lbox.appendChild(el('button', { class: 'larp-btn sec sm', style: 'margin-top:6px', text: 'Add a link', onclick: function () { links.push(['YouTube', '']); drawLinks(); } }));
          };
          drawLinks();
          // experiences: the community's games in order, with their like % and players
          var gl = inf.games.map(function (g) { return { universeId: g.universeId, name: g.name, rating: g.rating, players: g.players }; });
          var gTouched = !!e.g;
          tsec.appendChild(el('span', { class: 'larp-sub', text: 'Experiences' }));
          var gbox3 = el('div', { class: 'larp-list' });
          tsec.appendChild(gbox3);
          var drawGames = function () {
            gbox3.textContent = '';
            if (!gl.length) gbox3.appendChild(el('div', { class: 'larp-empty', text: 'No experiences.' }));
            gl.forEach(function (g, i) {
              var rate = el('input', { type: 'text', inputmode: 'numeric', value: g.rating == null ? '' : String(g.rating), placeholder: '--', style: 'width:56px;height:28px' });
              rate.addEventListener('input', function () { var v = rate.value.replace(/\D/g, ''); g.rating = v === '' ? null : Math.min(100, Number(v)); gTouched = true; });
              var pl = el('input', { type: 'text', inputmode: 'numeric', value: String(g.players || 0), style: 'width:80px;height:28px' });
              pl.addEventListener('input', function () { g.players = Number(pl.value.replace(/\D/g, '')) || 0; gTouched = true; });
              var up = el('button', { class: 'larp-btn sec sm', text: '↑', 'aria-label': 'Move up', onclick: function () { gl.splice(i - 1, 0, gl.splice(i, 1)[0]); gTouched = true; drawGames(); } });
              var down = el('button', { class: 'larp-btn sec sm', text: '↓', 'aria-label': 'Move down', onclick: function () { gl.splice(i + 1, 0, gl.splice(i, 1)[0]); gTouched = true; drawGames(); } });
              up.disabled = i === 0; down.disabled = i === gl.length - 1;
              gbox3.appendChild(el('div', { class: 'larp-it' }, [
                el('div', { class: 'n' }, [el('div', { text: g.name }), el('div', {}, [el('span', { text: 'Like % ' }), rate, el('span', { text: '  Playing ' }), pl])]),
                up, down,
                el('button', { class: 'larp-btn sec sm', text: 'Remove', onclick: function () { gl.splice(i, 1); gTouched = true; drawGames(); } }),
              ]));
            });
          };
          drawGames();
          var gIn = el('input', { type: 'text', inputmode: 'numeric', placeholder: 'Game ID (the number in its web address)' });
          var gErr = el('div', { class: 'larp-err' });
          var gBtn = el('button', { class: 'larp-btn', text: 'Add game', onclick: function () {
            var id = gIn.value.replace(/\D/g, ''); if (!id) { gErr.textContent = 'Enter the numeric game ID.'; return; }
            gErr.textContent = 'Looking up game…';
            api('/_state/game/lookup', { id: id }).then(function (r) {
              if (r.error) { gErr.textContent = r.error; return; }
              if (gl.length >= 12) { gErr.textContent = 'A community shows up to 12 experiences here.'; return; }
              if (gl.some(function (x) { return x.universeId === r.universeId; })) { gErr.textContent = 'Already in the list.'; return; }
              gErr.textContent = ''; gIn.value = ''; gl.push({ universeId: r.universeId, name: r.name, rating: r.rating, players: r.players }); gTouched = true; drawGames();
            });
          } });
          tsec.appendChild(el('div', { class: 'larp-add', style: 'margin-top:8px' }, [gIn, gBtn]));
          tsec.appendChild(gErr);
          var cmsg = el('div', { class: 'larp-err' });
          var num = function (id2) { var v = document.getElementById('larp-' + id2).value.replace(/\D/g, ''); return v === '' ? null : Number(v); };
          var txt = function (id2) { var v = document.getElementById('larp-' + id2).value.trim(); return v || null; };
          tsec.appendChild(el('div', { class: 'larp-row', style: 'margin-top:12px' }, [
            el('button', { class: 'larp-btn', text: 'Save community', onclick: function () {
              var edit = { n: txt('c-name'), m: num('c-members'), r: txt('c-role'), o: own.checked ? 1 : 0, on: own.checked ? null : txt('c-owner'),
                ov: own.checked ? null : (ov.checked !== L.ownerVerified || e.ov != null ? (ov.checked ? 1 : 0) : null),
                v: ver.checked !== L.verified || e.v != null ? (ver.checked ? 1 : 0) : null, d: desc.value.trim() ? desc.value : null,
                st: stc.checked ? (e.st != null ? 1 : null) : 0, af: afc.checked ? (e.af != null ? 1 : null) : 0,
                s: links.filter(function (x) { return x[1] && x[1].trim(); }).map(function (x) { return [x[0], x[1].trim()]; }),
                g: gTouched ? gl.map(function (g) { return [g.universeId, g.rating, g.players]; }) : null };
              if (!edit.s.length) edit.s = null;
              Object.keys(edit).forEach(function (k) { if (edit[k] == null) delete edit[k]; });
              api('/_state/comm', { id: cid, edit: edit }).then(function (r) { if (r.error) { cmsg.textContent = r.error; return; } dirty = true; close(); });
            } }),
            Number(cid) >= 9e9 ? null   // a made-up community has no Roblox details to go back to (leave it to delete it)
              : el('button', { class: 'larp-btn sec', text: 'Back to Roblox’s own details', onclick: function () { api('/_state/comm', { id: cid, edit: null }).then(function () { dirty = true; close(); }); } }),
          ]));
          tsec.appendChild(cmsg);
        });
      };
      drawThis();
    }

    if (kind === 'redeem') {
      // the same editor as the mobile app's: each code gives Robux and any number of items (or is "Invalid"), and works once
      var rsec = el('div', { class: 'larp-s' }, [el('h4', { text: 'Codes' }), el('div', { class: 'larp-note', text: 'What each code does when you press Redeem: the Robux are added to your balance and every item goes into your inventory (give Robux, items or both). A code works once, then it says it was already redeemed (untick “Already redeemed” to use it again). Any other code: “Invalid Code”.' })]);
      var cwrap = el('div');
      rsec.appendChild(cwrap);
      var codes = (s.codes || []).map(function (c) { return JSON.parse(JSON.stringify(c)); });
      var saveT = null;
      var pushCodes = function (now) { clearTimeout(saveT); saveT = setTimeout(function () { api('/_state/codes', { codes: codes }); }, now ? 0 : 350); };
      var promoLike = function (t) { var c = String(t || '').replace(/[-\s]/g, '').toLowerCase(); return c.indexOf('free') === 0 || c === 'spidercola' || c === 'tweetroblox'; };
      var drawCodes = function () {
        cwrap.textContent = '';
        codes.forEach(function (c, i) {
          var card = el('div', { class: 'larp-code' });
          var codeIn = el('input', { type: 'text', class: 'code', value: c.code, placeholder: 'Code', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Code ' + (i + 1) });
          var hint = el('div', { class: 'larp-note' });
          var paintHint = function () { hint.textContent = !c.robux && !c.items.length ? 'Nothing to give yet: the code answers “' + (promoLike(c.code) ? 'Code already redeemed.' : 'Invalid Code') + '”' : ''; hint.style.display = hint.textContent && c.kind !== 'invalid' ? '' : 'none'; };
          codeIn.addEventListener('input', function () { if (/^[a-zA-Z0-9\s-]*$/.test(codeIn.value)) { c.code = codeIn.value; pushCodes(); paintHint(); } else codeIn.value = c.code; });
          card.appendChild(el('div', { class: 'larp-add' }, [codeIn, el('button', { class: 'larp-btn sec', text: '×', 'aria-label': 'Remove ' + (c.code || 'code'), onclick: function () { codes.splice(i, 1); pushCodes(true); drawCodes(); } })]));
          var seg = el('div', { class: 'larp-seg' });
          [['reward', 'Gives rewards'], ['invalid', 'Invalid']].forEach(function (o) {
            seg.appendChild(el('button', { type: 'button', class: c.kind === o[0] ? 'on' : '', text: o[1], onclick: function () { c.kind = o[0]; pushCodes(true); drawCodes(); } }));
          });
          card.appendChild(seg);
          if (c.kind !== 'invalid') {
            var rIn = el('input', { type: 'text', inputmode: 'numeric', value: c.robux ? String(c.robux) : '', placeholder: '0', autocomplete: 'off' });
            rIn.addEventListener('input', function () { var n = Number(rIn.value.replace(/\D/g, '')) || 0; rIn.value = n ? String(n) : ''; c.robux = n; pushCodes(); paintHint(); });
            card.appendChild(el('div', { class: 'larp-f' }, [el('label', { text: 'Robux it gives' }), rIn]));
            card.appendChild(el('span', { class: 'larp-sub', text: 'Items it gives' }));
            var ilist = el('div', { class: 'larp-list' });
            card.appendChild(ilist);
            if (c.items.length) thumbs(c.items).then(function (m) {
              c.items.forEach(function (it) { ilist.appendChild(itemRow({ id: it.id, name: it.name, assetTypeName: it.itemType === 'Bundle' ? 'Bundle' : 'Item' }, 'Remove', function () { c.items = c.items.filter(function (x) { return x.id !== it.id; }); pushCodes(true); drawCodes(); }, m[it.id])); });
            });
            var iIn = el('input', { type: 'text', inputmode: 'numeric', placeholder: 'Item ID', autocomplete: 'off' });
            var iErr = el('div', { class: 'larp-err' });
            var iBtn = el('button', { class: 'larp-btn', text: 'Add' });
            var addItem = function () {
              var id = iIn.value.replace(/\D/g, '');
              if (!id) { iErr.textContent = 'Enter the numeric ID from the item’s Roblox catalog link.'; return; }
              if (c.items.some(function (x) { return String(x.id) === id; })) { iErr.textContent = 'Already in this code.'; return; }
              iBtn.disabled = true; iErr.textContent = 'Looking up item…';
              api('/_state/codes/lookup', { id: id }).then(function (r) {
                iBtn.disabled = false;
                if (r.error) { iErr.textContent = r.error; return; }
                c.items.push({ id: r.id, itemType: r.itemType, name: r.name }); pushCodes(true); drawCodes();
              }).catch(function () { iBtn.disabled = false; iErr.textContent = 'Could not reach the server.'; });
            };
            iBtn.addEventListener('click', addItem);
            iIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') addItem(); });
            card.appendChild(el('div', { class: 'larp-add', style: 'margin-top:8px' }, [iIn, iBtn]));
            card.appendChild(iErr);
            card.appendChild(hint);
            var used = el('input', { type: 'checkbox' });
            used.checked = !!c.used;
            used.addEventListener('change', function () { c.used = used.checked; pushCodes(true); });
            card.appendChild(el('label', { class: 'larp-chk', style: 'margin-bottom:0' }, [used, el('span', { text: 'Already redeemed' })]));
          }
          paintHint();
          cwrap.appendChild(card);
        });
      };
      drawCodes();
      rsec.appendChild(el('div', { class: 'larp-row', style: 'margin-top:12px' }, [
        el('button', { class: 'larp-btn sec sm', text: 'Add a code', onclick: function () { codes.push({ code: '', kind: 'reward', robux: 0, items: [], used: false }); pushCodes(true); drawCodes(); } }),
        el('button', { class: 'larp-btn sec sm', text: 'Back to the start', onclick: function () { api('/_state/codes/reset', {}).then(function (st) { codes = (st.codes || []).map(function (c) { return JSON.parse(JSON.stringify(c)); }); drawCodes(); }); } }),
      ]));
      body.appendChild(rsec);
    }


    // copying (or undoing) another user's profile changes these fields on the server: show them, or "Save changes" would write the old values back
    function syncFields(st) {
      if (!st || st.username == null) return;
      var set = function (id, v) { var e = document.getElementById(id); if (e) e.value = v == null ? '' : v; };
      set('larp-username', st.username); set('larp-displayName', st.displayName || st.username); set('larp-bio', st.bio);
      numeric.forEach(function (k) { if (k !== 'robux') set('larp-' + k, st[k]); });
      if (vchk) vchk.checked = !!st.verified;
      if (typeof lnote !== 'undefined' && st.lookFrom) lnote.textContent = 'Currently wearing the look of ' + st.lookFrom.name + ' (ID ' + st.lookFrom.id + '). ' + (st.lookInventory == null ? 'Their inventory is private.' : 'Inventory: ' + st.lookInventory + ' items added.');
    }
    if (kind === 'avatar' || kind === 'profile') {
      var lsec = addBox('Copy an avatar look', 'Enter any Roblox user ID to copy that user: the same items, skin colours and proportions, plus their name, bio, verified badge, friend, follower and following counts, friends and, when it is public, their inventory. Your Robux stays yours.', 'Copy look', false,
        { after: syncFields, endpoint: '/_state/look', placeholder: 'Roblox user ID (e.g. 156)', empty: 'Enter a numeric Roblox user ID.', looking: 'Copying look…' });
      var lnote = el('div', { class: 'larp-note' });
      var lback = el('button', { class: 'larp-btn sec sm', text: 'Back to my original look', onclick: function () {
        api('/_state/look/reset', {}).then(function (r) { syncFields(r); dirty = true; lnote.textContent = 'Back to your original look.'; lback.style.display = 'none'; refresh(); });
      } });
      lback.style.display = 'none';
      lsec.appendChild(lnote); lsec.appendChild(lback);
      body.appendChild(lsec);
      api('/_state').then(function (st) {
        if (st.lookFrom) { lnote.textContent = 'Currently wearing the look of ' + st.lookFrom.name + ' (ID ' + st.lookFrom.id + ').'; lback.style.display = ''; }
      });
    }


    if (kind === 'profile') {
      var bioTa = el('textarea', { id: 'larp-bio', maxlength: '1000', rows: '4', placeholder: 'Write something about yourself\u2026' });
      bioTa.value = s.bio || '';
      body.appendChild(el('div', { class: 'larp-s' }, [
        el('h4', { text: 'Bio' }),
        el('div', { class: 'larp-f' }, [el('label', { text: 'About (up to 1,000 characters)' }), bioTa]),
        el('div', { class: 'larp-note', text: 'Shown in the About section of your profile. Saved with \u201cSave changes\u201d.' }),
      ]));
    }

    if (kind === 'profile') {
      var PSEC = [
        ['store', 'Store', 'Items shown in your profile’s Store. Add any real Roblox item by ID. With nothing added, one random item is shown.', 'Add item', 'Roblox item ID (e.g. 13184975791)', 'item'],
        ['favs', 'Favorites', 'Experiences shown in your profile’s Favorites. Add real Roblox games by ID (the number in the game’s web address). With nothing added, one random game is shown.', 'Add game', 'Roblox game ID (e.g. 920587237)', 'game'],
        ['comms', 'Communities', 'Communities shown on your profile. Add real Roblox communities by group ID. With nothing added, one random community is shown.', 'Add community', 'Community ID (e.g. 1200769)', 'community'],
        ['badges', 'Badges', 'Badges shown on your profile. Add real Roblox badges by badge ID. With nothing added, five random badges are shown.', 'Add badge', 'Badge ID', 'badge'],
      ];
      PSEC.forEach(function (c) {
        var box = el('div', { class: 'larp-list' });
        var errP = el('div', { class: 'larp-err' });
        var inp = el('input', { type: 'text', inputmode: 'numeric', placeholder: c[4], autocomplete: 'off' });
        var btn = el('button', { class: 'larp-btn', text: c[3] });
        var draw = function () {
          api('/_state').then(function (st) {
            renderList(box, st.profileLists[c[0]] || [], 'Remove', function (it) { api('/_state/prof/remove', { kind: c[0], id: it.id }).then(function () { dirty = true; draw(); }); }, 'Nothing added – random picks are shown.');
          });
        };
        var go = function () {
          var id = inp.value.replace(/\D/g, '');
          if (!id) { errP.textContent = 'Enter the numeric ID of the ' + c[5] + '.'; return; }
          btn.disabled = true; errP.textContent = 'Looking up ' + c[5] + '…';
          api('/_state/prof', { kind: c[0], id: id }).then(function (r) {
            btn.disabled = false;
            if (r.error) { errP.textContent = r.error; return; }
            errP.textContent = ''; inp.value = ''; dirty = true; draw();
          }).catch(function () { btn.disabled = false; errP.textContent = 'Could not reach the server.'; });
        };
        btn.addEventListener('click', go);
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
        body.appendChild(el('div', { class: 'larp-s' }, [el('h4', { text: c[1] }), el('div', { class: 'larp-note', text: c[2] }), el('div', { class: 'larp-add' }, [inp, btn]), errP, box]));
        draw();
      });
    }

    if (kind === 'profile') {
      body.appendChild(el('div', { class: 'larp-s' }, [
        el('h4', { text: 'Profile picture' }),
        el('div', { class: 'larp-note', text: 'Drag and zoom the avatar to choose what the round picture shows.' }),
        el('button', { class: 'larp-btn sec', text: 'Adjust profile picture', onclick: function () { openPfpEditor(); } }),
      ]));
    }

    var msg = el('div', { class: 'larp-err' });
    var save = el('button', { class: 'larp-btn', text: 'Save changes', onclick: function () {
      var patch = { username: val('username'), displayName: val('displayName'), verified: vchk.checked, badge: badgeVal };
      if (document.getElementById('larp-bio')) patch.bio = document.getElementById('larp-bio').value;
      if (acctOf) patch.acct = acctOf();
      numeric.forEach(function (k) { patch[k] = val(k); });
      save.disabled = true;
      api('/_state', patch).then(function (r) {
        save.disabled = false;
        if (r.username !== patch.username) { msg.textContent = 'Usernames need 3–20 letters, numbers or underscores.'; return; }
        dirty = true; close();
      });
    } });
    function val(k) { var n = document.getElementById('larp-' + k); return n ? n.value : undefined; }
    body.appendChild(el('div', { class: 'larp-foot' }, [
      el('button', { class: 'larp-btn sec', text: 'Reset everything', onclick: function () { if (confirm('Reset every edit and go back to the original account?')) api('/_state/reset', {}).then(function () { dirty = true; close(); }); } }),
      el('div', { style: 'display:flex;gap:8px' }, [el('button', { class: 'larp-btn sec', text: 'Cancel', onclick: close }), save]),
    ]));
    body.appendChild(msg);
  }
})();
