/* K.LINKO JARVIS — HUD windows.
   Floating, draggable, resizable windows that JARVIS or Linko can open several at once:
   console (live log of everything JARVIS does), system monitor, browser, web search, media player
   (image / video / audio / YouTube), file reader (text, code, CSV, JSON, PDF, Word, Excel) and notes.
   Move them with touch, mouse or the hand: pinch a title bar to drag, pinch inside to scroll, pinch the corner to resize. */
'use strict';
(() => {
  const $ = s => document.querySelector(s), B = JT.BUILTIN, S_ = d => ({ type: 'string', description: d });
  const fn = (name, description, properties = {}, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const linkify = t => esc(t).replace(/https?:\/\/[^\s<>"')\]]+/g, u => `<a href="${u}" data-open="${u}">${u.length > 70 ? u.slice(0, 67) + '…' : u}</a>`);
  const small = () => innerWidth < 760;

  const layer = document.createElement('div'); layer.id = 'hud'; document.body.append(layer);
  const dock = document.createElement('div'); dock.id = 'hudDock'; dock.hidden = true; document.body.append(dock);
  const wins = new Map(); let seq = 0, zTop = 1;

  /* ── live activity feed (for console windows) ── */
  const feed = []; const listeners = new Set();
  const log = (kind, text) => { const line = { t: new Date().toTimeString().slice(0, 8), kind, text: String(text).slice(0, 600) }; feed.push(line); if (feed.length > 600) feed.shift(); listeners.forEach(f => f(line)); };
  J.hudLog = log;
  const runTool = JT.runTool;
  const QUIET = /^(hud_|get_datetime|express|see_user|remember|recall|all_tools)/;
  JT.runTool = async (name, args, J_) => { const t0 = performance.now();
    if (!QUIET.test(name) && J.S.settings.hudAuto !== false && ![...wins.values()].some(w => w.type === 'console')) open('console', { title: 'Activity' });   // see what JARVIS is doing
    if (/^folder_(write|delete|move|copy|mkdir)$/.test(name)) setTimeout(() => wins.forEach(w => w.refresh?.()), 1500); log('tool', `> ${name} ${JSON.stringify(args || {}).slice(0, 200)}`); const out = await runTool(name, args, J_); log('ok', `< ${name} ${Math.round(performance.now() - t0)}ms · ${String(out).replace(/\s+/g, ' ').slice(0, 220)}`); return out; };
  const rawFetch = window.fetch.bind(window);
  window.fetch = async (u, o) => {
    const url = String(u?.url || u), t0 = performance.now(), quiet = /relay\/next|version\.json/.test(url);
    try { const r = await rawFetch(u, o); if (!quiet) log(r.ok ? 'net' : 'err', `${(o?.method || 'GET').padEnd(4)} ${r.status} ${Math.round(performance.now() - t0)}ms ${url.replace(/^https?:\/\//, '').slice(0, 110)}`); return r; }
    catch (e) { if (!quiet && e.name !== 'AbortError') log('err', `FAIL ${url.replace(/^https?:\/\//, '').slice(0, 110)} ${e.message}`); throw e; }
  };
  const add = J.add; J.add = (who, text) => { log(who === 'u' ? 'you' : who === 'a' ? 'jarvis' : who === 'e' ? 'err' : 'sys', text); return add(who, text); };

  /* ── window frame ── */
  function frame(type, title) {
    const id = 'w' + (++seq), el = document.createElement('section');
    el.className = 'win'; el.dataset.type = type; el.id = id;
    el.innerHTML = `<header class="wbar"><b class="wtype">${type}</b><span class="wtitle">${esc(title)}</span><button data-a="min" aria-label="Minimise">–</button><button data-a="max" aria-label="Maximise">□</button><button data-a="close" aria-label="Close">×</button></header><div class="wbody"></div><i class="wsize" aria-hidden="true"></i>`;
    layer.append(el);
    const w = { id, el, type, title, body: el.querySelector('.wbody'), cleanup: [] };
    wins.set(id, w); focus(w);
    el.addEventListener('pointerdown', () => focus(w));
    el.querySelector('.wbar').addEventListener('click', e => { const a = e.target.dataset.a; if (a === 'close') close(id); if (a === 'min') minimise(w, true); if (a === 'max') { el.classList.toggle('max'); } });
    drag(el.querySelector('.wbar'), (dx, dy) => { el.classList.remove('max'); el.style.left = el.offsetLeft + dx + 'px'; el.style.top = Math.max(0, el.offsetTop + dy) + 'px'; });
    drag(el.querySelector('.wsize'), (dx, dy) => { el.style.width = Math.max(220, el.offsetWidth + dx) + 'px'; el.style.height = Math.max(140, el.offsetHeight + dy) + 'px'; });
    el.addEventListener('click', e => { const u = e.target.closest('[data-open]')?.dataset.open; if (u) { e.preventDefault(); open('web', { url: u, reader: true }); } });
    return w;
  }
  function drag(handle, move) {
    handle.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return; e.preventDefault(); handle.setPointerCapture(e.pointerId); let x = e.clientX, y = e.clientY;
      const mv = ev => { move(ev.clientX - x, ev.clientY - y); x = ev.clientX; y = ev.clientY; };
      const up = () => { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); };
      handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up);
    });
  }
  function focus(w) { w.el.style.zIndex = ++zTop; wins.forEach(x => x.el.classList.toggle('focus', x === w)); renderDock(); }
  function minimise(w, on) { w.el.hidden = on; w.min = on; if (!on) focus(w); renderDock(); }
  function close(id) { const w = wins.get(id); if (!w) return; w.cleanup.forEach(f => f()); w.el.remove(); wins.delete(id); renderDock(); }
  function renderDock() {
    dock.hidden = !wins.size;
    dock.innerHTML = [...wins.values()].map(w => `<button data-w="${w.id}" class="${w.min ? 'min' : ''}${w.el.classList.contains('focus') ? ' on' : ''}">${esc(w.title.slice(0, 16))}</button>`).join('') + '<button data-d="new">+</button><button data-d="tile">Arrange</button><button data-d="all">Close all</button>';
  }
  dock.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.w) { const w = wins.get(b.dataset.w); w.min ? minimise(w, false) : focus(w); }
    if (b.dataset.d === 'tile') arrange();
    if (b.dataset.d === 'all') [...wins.keys()].forEach(close);
    if (b.dataset.d === 'new') launcher();
  });

  // tidy grid: windows share the screen above the talk area; on a phone two at a time, the rest wait in the dock
  function arrange() {
    const vis = [...wins.values()]; if (!vis.length) return;
    const top = 44, bottom = small() ? 120 : 140, W = innerWidth - 16, H = innerHeight - top - bottom;
    let shown = vis;
    if (small()) { shown = vis.slice(-2); vis.slice(0, -2).forEach(w => minimise(w, true)); }
    const cols = small() ? 1 : Math.ceil(Math.sqrt(shown.length)), rows = Math.ceil(shown.length / cols), cw = W / cols, ch = H / rows;
    shown.forEach((w, i) => { minimise(w, false); w.el.classList.remove('max'); Object.assign(w.el.style, { left: 8 + (i % cols) * cw + 'px', top: top + Math.floor(i / cols) * ch + 'px', width: cw - 8 + 'px', height: ch - 8 + 'px' }); });
  }
  addEventListener('resize', () => { clearTimeout(arrange.t); arrange.t = setTimeout(arrange, 300); });

  /* ── window types ── */
  const T = {
    async files(w, o) {
      const folder = o.folder || 'Drive'; let path = o.path || '';
      const show = async () => {
        w.el.querySelector('.wtitle').textContent = folder + (path ? ' / ' + path : '');
        w.body.innerHTML = `<div class="fbar"><button data-f="up">↑ Up</button><button data-f="new">New folder</button><button data-f="up2">Upload</button><button data-f="re">↻</button></div><div class="flist"><p class="muted">Loading…</p></div>`;
        const list = w.body.querySelector('.flist'), rows = [];
        try { for await (const [n, h] of (await J.folderDir(folder, path)).entries()) if (n !== '.keep') rows.push([n, h.kind]); } catch (e) { list.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
        rows.sort((a, b) => (a[1] === 'directory' ? 0 : 1) - (b[1] === 'directory' ? 0 : 1) || a[0].localeCompare(b[0]));
        list.innerHTML = rows.length ? rows.map(([n, k]) => `<div class="frow" data-n="${esc(n)}" data-k="${k}"><span>${k === 'directory' ? '▸ ' : ''}${esc(n)}</span><button data-f="del" aria-label="Delete ${esc(n)}">×</button></div>`).join('') : '<p class="muted">Empty. Ask JARVIS to create files here.</p>';
      };
      w.body.addEventListener('click', async e => {
        const b = e.target.closest('[data-f]'), row = e.target.closest('.frow'), p = n => (path ? path + '/' : '') + n;
        if (b?.dataset.f === 'up') { path = path.split('/').slice(0, -1).join('/'); return show(); }
        if (b?.dataset.f === 're') return show();
        if (b?.dataset.f === 'new') { const n = prompt('Folder name'); if (n) { await B.folder_mkdir.run({ folder, path: p(n) }); show(); } return; }
        if (b?.dataset.f === 'up2') { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.onchange = async () => { for (const f of i.files) { const wr = await (await (await J.folderDir(folder, path)).getFileHandle(f.name, { create: true })).createWritable(); await wr.write(f); await wr.close(); } show(); }; i.click(); return; }
        if (b?.dataset.f === 'del' && row) { log('tool', await B.folder_delete.run({ folder, path: p(row.dataset.n) }, J)); return show(); }
        if (row && row.dataset.k === 'directory') { path = p(row.dataset.n); return show(); }
        if (row) open('file', { folder, path: p(row.dataset.n) });
      });
      show(); w.refresh = show;
    },
    console(w) {
      w.body.innerHTML = '<pre class="term"></pre><form class="tin"><span>›</span><input placeholder="Command JARVIS, or /clear /arrange /monitor" autocomplete="off"></form>';
      const pre = w.body.querySelector('pre'), inp = w.body.querySelector('input');
      const put = l => { const d = document.createElement('div'); d.className = 'l ' + l.kind; d.innerHTML = `<i>${l.t}</i> ${linkify(l.text)}`; pre.append(d); if (pre.childElementCount > 400) pre.firstChild.remove(); if (pre.scrollHeight - pre.scrollTop - pre.clientHeight < 80) pre.scrollTop = pre.scrollHeight; };
      feed.slice(-150).forEach(put); pre.scrollTop = pre.scrollHeight; listeners.add(put); w.cleanup.push(() => listeners.delete(put));
      w.body.querySelector('form').onsubmit = e => {
        e.preventDefault(); const t = inp.value.trim(); inp.value = ''; if (!t) return;
        if (t === '/clear') { pre.innerHTML = ''; return; } if (t === '/arrange') return arrange(); if (t === '/monitor') return open('monitor');
        $('#msg').value = t; $('#chat').requestSubmit();
      };
    },
    monitor(w) {
      w.body.innerHTML = '<div class="mon"></div><canvas class="spark" height="60"></canvas>';
      const box = w.body.querySelector('.mon'), cv = w.body.querySelector('canvas'), cx = cv.getContext('2d'), fpsH = [], netH = [];
      let frames = 0, last = performance.now(), devices = '…', ping = '…', battery = null;
      navigator.getBattery?.().then(b => battery = b).catch(() => {});
      const count = () => { frames++; if (wins.has(w.id)) requestAnimationFrame(count); }; count();
      const slow = async () => {
        try { const t0 = performance.now(); await rawFetch((J.S.settings.cloudUrl || 'https://jarvis-cloud-ce2b.onrender.com') + '/health'); ping = Math.round(performance.now() - t0) + ' ms'; netH.push(performance.now() - t0); } catch { ping = 'offline'; }
        try { devices = J.S.settings.cloudToken ? (await B.device_list.run({})).split('\n').slice(1).join(' · ') || 'none' : 'cloud not linked'; } catch { devices = '?'; }
      };
      slow(); const si = setInterval(slow, 20000);
      const tick = () => {
        const now = performance.now(), fps = Math.round(frames * 1000 / (now - last)); frames = 0; last = now; fpsH.push(fps); if (fpsH.length > 60) fpsH.shift(); if (netH.length > 60) netH.shift();
        const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : '—', c = navigator.connection, V = J.vision;
        const rows = [['Status', $('#status')?.textContent], ['Brain', J.lastProvider || J.S.settings.provider], ['FPS', fps], ['App memory', mem], ['Device', `${navigator.hardwareConcurrency || '?'} cores · ${navigator.deviceMemory || '?'} GB`],
          ['Battery', battery ? `${Math.round(battery.level * 100)}%${battery.charging ? ' charging' : ''}` : '—'], ['Network', navigator.onLine ? `${c?.effectiveType || 'online'}${c?.downlink ? ' · ' + c.downlink + ' Mb/s' : ''}` : 'OFFLINE'], ['Cloud', ping],
          ['Face', V?.present ? `${V.identity?.name || 'unknown'} · ${V.emotion}` : V ? 'nobody' : 'camera off'], ['Memory', `${J.S.memory.length} facts · ${J.S.notes.length} notes · ${(J.S.skillLib || []).length + 150} skills`], ['Devices', devices], ['This device', J.deviceName?.() || '—']];
        box.innerHTML = rows.map(([k, v]) => `<span>${k}</span><b>${esc(v)}</b>`).join('');
        cv.width = cv.clientWidth; const H = 60; cx.clearRect(0, 0, cv.width, H);
        [[fpsH, '#7fe9ff', 70], [netH, '#ffb547', 1500]].forEach(([arr, col, max]) => { cx.strokeStyle = col; cx.beginPath(); arr.forEach((v, i) => { const x = i * cv.width / 59, y = H - Math.min(1, v / max) * (H - 4) - 2; i ? cx.lineTo(x, y) : cx.moveTo(x, y); }); cx.stroke(); });
      };
      tick(); const ti = setInterval(tick, 1000); w.cleanup.push(() => { clearInterval(ti); clearInterval(si); });
    },
    async web(w, o) {
      w.body.innerHTML = `<form class="url"><input value="${esc(o.url || '')}" placeholder="Address or search"><button type="button" data-m="reader">Reader</button><button type="button" data-m="ext">↗</button></form><div class="page"></div>`;
      const inp = w.body.querySelector('input'), page = w.body.querySelector('.page');
      const go = async (u, reader) => {
        u = u.trim(); if (!u) return; if (!/^https?:\/\//.test(u)) { if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(u)) u = 'https://' + u; else return T.searchInto(page, u); }
        inp.value = u; w.el.querySelector('.wtitle').textContent = u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40);
        const yt = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{11})/);
        if (yt) { page.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`; return; }
        if (reader) { page.innerHTML = '<p class="muted">Reading…</p>'; page.innerHTML = `<div class="reader">${linkify(await B.read_webpage.run({ url: u }))}</div>`; return; }
        page.innerHTML = `<iframe src="${esc(u)}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-presentation" referrerpolicy="no-referrer"></iframe><p class="hint">Blank page? This site blocks embedding: tap Reader.</p>`;
      };
      w.body.querySelector('form').onsubmit = e => { e.preventDefault(); go(inp.value); };
      w.body.querySelector('[data-m=reader]').onclick = () => go(inp.value, true);
      w.body.querySelector('[data-m=ext]').onclick = () => inp.value && window.open(inp.value, '_blank');
      if (o.query) T.searchInto(page, o.query); else if (o.url) go(o.url, o.reader);
    },
    async searchInto(page, q) { page.innerHTML = '<p class="muted">Searching…</p>'; page.innerHTML = `<div class="reader"><h3>${esc(q)}</h3>${linkify(await B.web_search.run({ query: q }))}</div>`; },
    media(w, o) {
      const src = o.url || '', kind = o.kind || (/\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(src) ? 'video' : /\.(mp3|wav|ogg|m4a|aac|flac|opus)(\?|$)/i.test(src) ? 'audio' : /youtu/.test(src) ? 'youtube' : 'image');
      if (kind === 'youtube') return T.web(w, { url: src });
      w.body.innerHTML = kind === 'video' ? `<video src="${esc(src)}" controls autoplay playsinline></video>` : kind === 'audio' ? `<div class="aud"><b>♪ ${esc(o.title || decodeURIComponent(src.split('/').pop().split('?')[0]).slice(0, 60))}</b><audio src="${esc(src)}" controls autoplay></audio></div>` : `<img src="${esc(src)}" alt="${esc(o.title || '')}">`;
    },
    note(w, o) {
      const md = esc(o.content || '').replace(/^### (.*)$/gm, '<h4>$1</h4>').replace(/^## (.*)$/gm, '<h3>$1</h3>').replace(/^# (.*)$/gm, '<h2>$1</h2>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^[-*] (.*)$/gm, '• $1');
      w.body.innerHTML = `<div class="reader">${md.replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" data-open="${u}">${u}</a>`)}</div>`;
    },
    async file(w, o) {
      let f = o.file || (o.path ? await J.folderFile(o.folder, o.path) : null);
      if (!f) { f = await new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.onchange = () => res(i.files[0]); i.click(); }); if (!f) return close(w.id); }
      w.el.querySelector('.wtitle').textContent = f.name;
      const url = URL.createObjectURL(f); w.cleanup.push(() => URL.revokeObjectURL(url));
      const ext = (f.name.split('.').pop() || '').toLowerCase(), type = f.type || '';
      if (type.startsWith('image/')) return T.media(w, { url, kind: 'image' });
      if (type.startsWith('video/') || /^(mp4|webm|mov|mkv|m4v)$/.test(ext)) return T.media(w, { url, kind: 'video' });
      if (type.startsWith('audio/') || /^(mp3|wav|ogg|m4a|aac|flac|opus)$/.test(ext)) return T.media(w, { url, kind: 'audio' });
      if (ext === 'pdf') { w.body.innerHTML = `<iframe src="${url}"></iframe>`; return; }
      if (ext === 'docx') { const m = (await import('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js/+esm').catch(() => null))?.default || window.mammoth; if (m) { const r = await m.convertToHtml({ arrayBuffer: await f.arrayBuffer() }); w.body.innerHTML = `<div class="reader doc">${r.value}</div>`; return; } }
      if (/^(xlsx|xls|ods)$/.test(ext)) { const X = await import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm'); const wb = X.read(await f.arrayBuffer()); w.body.innerHTML = wb.SheetNames.map(n => `<h4>${esc(n)}</h4>` + X.utils.sheet_to_html(wb.Sheets[n])).join(''); w.body.classList.add('table'); return; }
      const text = await f.text();
      if (ext === 'csv' || ext === 'tsv') { const rows = text.split(/\r?\n/).filter(Boolean).slice(0, 500).map(r => r.split(ext === 'tsv' ? '\t' : /,(?=(?:[^"]*"[^"]*")*[^"]*$)/)); w.body.innerHTML = `<table>${rows.map((r, i) => `<tr>${r.map(c => `<${i ? 'td' : 'th'}>${esc(c.replace(/^"|"$/g, ''))}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`; w.body.classList.add('table'); return; }
      if (ext === 'json') { try { w.body.innerHTML = `<pre class="code">${esc(JSON.stringify(JSON.parse(text), null, 2))}</pre>`; return; } catch {} }
      if (/^(html?|svg)$/.test(ext)) { w.body.innerHTML = `<iframe sandbox="" srcdoc="${esc(text)}"></iframe>`; return; }
      w.body.innerHTML = `<pre class="code">${esc(text.slice(0, 300000))}</pre>`;
    },
  };

  function open(type, o = {}) {
    if (!T[type] || type === 'searchInto') type = 'note';
    const title = o.title || (type === 'file' && o.path) || { files: 'Drive', console: 'Console', monitor: 'System monitor', web: o.url || 'Browser', media: 'Player', note: 'Note', file: 'File' }[type];
    const w = frame(o.query ? 'search' : type, title);
    Promise.resolve(T[type](w, o)).catch(e => { w.body.innerHTML = `<p class="err">${esc(e.message)}</p>`; });
    arrange(); return w;
  }
  function launcher() {
    const pick = document.createElement('div'); pick.className = 'chooser';
    pick.innerHTML = '<div class="card"><b>Open a window</b>' + [['files', 'Files (Drive and folders)'], ['console', 'Console (live activity)'], ['monitor', 'System monitor'], ['web', 'Browser'], ['search', 'Web search'], ['file', 'Open a file (any type)'], ['media', 'Play a link (video, audio, image)']].map(([k, t]) => `<button data-k="${k}">${t}</button>`).join('') + '<button data-k="">Cancel</button></div>';
    pick.onclick = e => { const k = e.target.dataset?.k; if (k === undefined) return; pick.remove();
      if (k === 'search') { const q = prompt('Search for'); if (q) open('web', { query: q, title: 'Search: ' + q }); }
      else if (k === 'media') { const u = prompt('Link to the video, song, image or YouTube'); if (u) open('media', { url: u }); }
      else if (k) open(k); };
    document.body.append(pick);
  }
  J.hud = { open, close, arrange, launcher };
  $('#btnWindows')?.addEventListener('click', () => { document.querySelectorAll('.sheet.open').forEach(x => x.classList.remove('open')); launcher(); });

  /* ── hand control: pinch the title bar to move, pinch inside to scroll, pinch the corner to resize ── */
  let grab = null;
  J.hudHand = (x, y, pinch) => {
    if (pinch && !grab) {
      const el = document.elementFromPoint(x, y), win = el?.closest('.win'); if (!win || el.closest('button,input,a,video,audio')) return false;
      const w = wins.get(win.id); focus(w);
      grab = { w, x, y, mode: el.closest('.wsize') ? 'size' : el.closest('.wbar') ? 'move' : 'scroll', sc: el.closest('.term,.page,.reader,.wbody') || w.body };
      return true;
    }
    if (grab && pinch) {
      const dx = x - grab.x, dy = y - grab.y, s = grab.w.el; grab.x = x; grab.y = y;
      if (grab.mode === 'move') { s.style.left = s.offsetLeft + dx + 'px'; s.style.top = Math.max(0, s.offsetTop + dy) + 'px'; }
      else if (grab.mode === 'size') { s.style.width = Math.max(220, s.offsetWidth + dx) + 'px'; s.style.height = Math.max(140, s.offsetHeight + dy) + 'px'; }
      else grab.sc.scrollBy(-dx * 2, -dy * 2);
      return true;
    }
    if (grab && !pinch) { grab = null; return true; }
    return false;
  };

  /* ── tools: JARVIS opens and organises windows itself ── */
  B.hud_open = {
    def: fn('hud_open', 'Open a HUD window on screen. type: files (file manager for Drive or a folder: folder + path), console (live log of everything you do), monitor (system/device stats), web (url, or query for a search), media (url of video/audio/image/YouTube), note (content = text/markdown, e.g. research results), file (show a file: folder + path, or omit both to let him pick one). Open several to build a dashboard; they arrange themselves.',
      { type: S_('files|console|monitor|web|media|note|file'), title: S_('Window title'), folder: S_('Folder for files/file (default Drive)'), path: S_('Path for files/file'), url: S_('Link for web/media'), query: S_('Search words for web'), content: S_('Text for note') }, ['type']),
    run: async a => { open(a.type, { ...a, reader: a.type === 'web' && !!a.url }); return `Opened ${a.type} window. ${wins.size} window(s) on screen.`; },
  };
  B.hud_arrange = { def: fn('hud_arrange', 'Tidy all HUD windows into a neat grid.', {}), run: async () => { arrange(); return 'Arranged.'; } };
  B.hud_close = {
    def: fn('hud_close', 'Close HUD windows: all, or ones whose title contains the given text.', { which: S_('"all" or part of a window title') }, ['which']),
    run: async ({ which }) => { let n = 0; for (const w of [...wins.values()]) if (which === 'all' || w.title.toLowerCase().includes(String(which).toLowerCase())) { close(w.id); n++; } return `Closed ${n} window(s).`; },
  };
})();
