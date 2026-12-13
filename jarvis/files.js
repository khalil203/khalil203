/* K.LINKO JARVIS — install button + folder access on every device. */
'use strict';
(() => {
  const $ = s => document.querySelector(s), B = JT.BUILTIN, S_ = d => ({ type: 'string', description: d });
  const fn = (name, description, properties = {}, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });

  /* ── Install ── */
  let promptEvt = null;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safariMac = /Macintosh/.test(navigator.userAgent) && /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent);
  const row = $('#btnInstall');
  row.hidden = standalone || !(ios || safariMac);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptEvt = e; row.hidden = false; });
  addEventListener('appinstalled', () => { row.hidden = true; J.add('t', 'JARVIS installed.'); });
  row.onclick = async () => {
    if (promptEvt) { promptEvt.prompt(); await promptEvt.userChoice; promptEvt = null; row.hidden = true; return; }
    $('#askText').textContent = ios ? 'To install on iPhone or iPad: tap the Share button, then "Add to Home Screen".'
      : 'To install on Mac Safari: open the File menu, then "Add to Dock".';
    $('#ask').hidden = false; $('#askYes').textContent = 'Got it'; $('#askNo').hidden = true;
    $('#askYes').onclick = () => { $('#ask').hidden = true; $('#askYes').textContent = 'Yes'; $('#askNo').hidden = false; };
  };

  const desk = $('#btnDesktop');
  desk.hidden = /Android|iPhone|iPad/.test(navigator.userAgent) || /Electron/.test(navigator.userAgent);
  desk.onclick = () => open('https://github.com/khalil203/khalil203/releases/tag/jarvis-desktop', '_blank');

  /* ── Folders: works on every device ──
     Chrome/Edge/desktop app: real folder access (read + write).
     Android app: folders in phone storage (read + write).
     Other browsers (Safari, Firefox, phones): the folder is loaded for reading; saved files download. */
  const canFolders = 'showDirectoryPicker' in window, native = () => !!window.Capacitor?.isNativePlatform?.();
  const dbp = new Promise((res, rej) => { const r = indexedDB.open('jarvis-folders', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idb = async (mode, fnc) => { const db = await dbp; return new Promise((res, rej) => { const t = db.transaction('h', mode), q = fnc(t.objectStore('h')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  const folders = {};
  const granted = async () => 'granted';

  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', html: 'text/html' };
  const mimeOf = n => MIME[(n.split('.').pop() || '').toLowerCase()] || '';
  const b64bytes = b64 => Uint8Array.from(atob(String(b64).replace(/^data:[^,]*,/, '')), c => c.charCodeAt(0));
  const blob64 = b => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.readAsDataURL(b); });

  // JARVIS Drive: your private cloud folder (private GitHub repo jarvis-cloud/drive) — same files on every device.
  // Without a GitHub link it is a private folder inside this browser.
  let ghLogin = '';
  const gh = async (method, path, body, raw) => {
    const r = await fetch('https://api.github.com' + path, { method, headers: { Authorization: 'Bearer ' + J.S.settings.ghToken, Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 404) return null; if (!r.ok) throw new Error(`Drive error ${r.status}`); return raw ? r.blob() : r.status === 204 ? {} : r.json();
  };
  const ghPath = async p => `/repos/${ghLogin ||= (await gh('GET', '/user')).login}/jarvis-cloud/contents/drive${p ? '/' + p.split('/').map(encodeURIComponent).join('/') : ''}`;
  async function ghDelete(p) {
    const meta = await gh('GET', await ghPath(p)); if (!meta) return;
    if (Array.isArray(meta)) { for (const x of meta) await ghDelete((p ? p + '/' : '') + x.name); return; }
    await gh('DELETE', await ghPath(p), { message: 'JARVIS: delete ' + p, sha: meta.sha });
  }
  function ghDir(path, name) {
    const full = n => (path ? path + '/' : '') + n, list = async () => (await gh('GET', await ghPath(path))) || [];
    return { kind: 'directory', name, drive: true, queryPermission: granted, requestPermission: granted,
      async getDirectoryHandle(n, o = {}) { if (o.create) { const keep = await ghPath(full(n) + '/.keep'); if (!await gh('GET', keep)) await gh('PUT', keep, { message: 'JARVIS: new folder', content: '' }); } else if (!(await list()).some(x => x.name === n && x.type === 'dir')) throw new Error('No folder ' + n); return ghDir(full(n), n); },
      async getFileHandle(n, o = {}) { const p = full(n); if (!o.create && !(await list()).some(x => x.name === n && x.type === 'file')) throw new Error('No file ' + n);
        return { kind: 'file', name: n, getFile: async () => new File([await gh('GET', await ghPath(p), null, true)], n, { type: mimeOf(n) }),
          createWritable: async () => { const parts = []; return { write: async t => { parts.push(t); }, close: async () => { const at = await ghPath(p), old = await gh('GET', at); await gh('PUT', at, { message: 'JARVIS: save ' + p, content: await blob64(new Blob(parts)), sha: old?.sha }); } }; } }; },
      async *entries() { for (const x of await list()) if (x.name !== '.keep') yield [x.name, x.type === 'dir' ? ghDir(full(x.name), x.name) : { kind: 'file', name: x.name }]; },
      async removeEntry(n) { await ghDelete(full(n)); } };
  }
  async function makeDrive() {
    if (J.S.settings.ghToken) return ghDir('', 'Drive');
    const root = await navigator.storage?.getDirectory?.(); if (!root) return null;
    const d = await root.getDirectoryHandle('JARVIS Drive', { create: true });
    return new Proxy(d, { get: (t, k) => k === 'name' ? 'Drive' : k === 'queryPermission' || k === 'requestPermission' ? granted : typeof t[k] === 'function' ? t[k].bind(t) : t[k] });
  }

  // Android phone storage, wrapped to look like a browser folder
  function phoneDir(path, name) {
    const F = window.Capacitor.Plugins.Filesystem, D = 'EXTERNAL_STORAGE', full = n => (path ? path + '/' : '') + n;
    return { kind: 'directory', name, phone: path, queryPermission: granted, requestPermission: granted,
      async getDirectoryHandle(n, o = {}) { if (o.create) await F.mkdir({ path: full(n), directory: D, recursive: true }).catch(() => {}); else await F.stat({ path: full(n), directory: D }); return phoneDir(full(n), n); },
      async getFileHandle(n, o = {}) { const p = full(n); if (!o.create) await F.stat({ path: p, directory: D });
        return { kind: 'file', name: n,
          getFile: async () => new File([b64bytes((await F.readFile({ path: p, directory: D })).data)], n, { type: mimeOf(n) }),
          createWritable: async () => { const parts = []; return { write: async t => { parts.push(t); }, close: async () => F.writeFile({ path: p, data: await blob64(new Blob(parts)), directory: D, recursive: true }) }; } }; },
      async removeEntry(n, o = {}) { const st = await F.stat({ path: full(n), directory: D }); st.type === 'directory' ? await F.rmdir({ path: full(n), directory: D, recursive: !!o.recursive }) : await F.deleteFile({ path: full(n), directory: D }); },
      async *entries() { for (const f of (await F.readdir({ path, directory: D })).files) yield [f.name, f.type === 'directory' ? phoneDir(full(f.name), f.name) : { kind: 'file', name: f.name }]; } };
  }
  // a folder picked in a browser without folder access: read from memory, saving downloads the file
  function memDir(name, node) {
    return { kind: 'directory', name, mem: true, queryPermission: granted, requestPermission: granted,
      async getDirectoryHandle(n, o = {}) { let c = node.get(n); if (!c && o.create) node.set(n, c = new Map()); if (!(c instanceof Map)) throw new Error('No folder ' + n); return memDir(n, c); },
      async getFileHandle(n, o = {}) { let f = node.get(n); if (!f && !o.create) throw new Error('No file ' + n);
        return { kind: 'file', name: n, getFile: async () => node.get(n) || new File([''], n),
          createWritable: async () => { const parts = []; return { write: async t => { parts.push(t); }, close: async () => { const nf = new File(parts, n); node.set(n, nf); const a = document.createElement('a'); a.href = URL.createObjectURL(nf); a.download = n; a.click(); } }; } }; },
      async *entries() { for (const [n, v] of node) yield [n, v instanceof Map ? memDir(n, v) : { kind: 'file', name: n }]; },
      async removeEntry(n) { node.delete(n); } };
  }
  const pickInput = () => new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.setAttribute('webkitdirectory', ''); i.style.display = 'none';
    i.onchange = () => res([...i.files]); document.body.append(i); i.click(); setTimeout(() => i.remove(), 60000);
  });
  const PHONE_DIRS = ['Download', 'Documents', 'DCIM', 'Pictures', 'Movies', 'Music', ''];
  const choose = (title, items) => new Promise(res => {            // a small chooser sheet
    const w = document.createElement('div'); w.className = 'chooser';
    w.innerHTML = `<div class="card"><b>${title}</b>${items.map((t, i) => `<button data-i="${i}">${t || 'Whole phone storage'}</button>`).join('')}<button data-i="-1">Cancel</button></div>`;
    w.onclick = e => { const i = e.target.dataset?.i; if (i === undefined) return; w.remove(); res(+i < 0 ? null : items[+i]); };
    document.body.append(w);
  });

  idb('readonly', s => s.getAllKeys()).then(async keys => {
    for (const k of keys || []) folders[k] = await idb('readonly', s => s.get(k));
    try { for (const [k, p] of Object.entries(JSON.parse(localStorage.getItem('jarvis.phoneFolders') || '{}'))) folders[k] = phoneDir(p, k); } catch {}
    try { const d = await makeDrive(); if (d) folders.Drive = d; } catch {}
    refreshRow();
  }).catch(() => {});

  const frow = $('#btnFolder');
  frow.hidden = false;
  function refreshRow() { const n = Object.keys(folders).length; frow.textContent = n ? `Folders: ${Object.keys(folders).join(', ')}` : 'Connect a folder'; }
  frow.onclick = async () => {
    try {
      let h;
      if (native()) {
        const F = window.Capacitor.Plugins.Filesystem;
        try { await F.requestPermissions(); } catch {}
        const pick = await choose('Which phone folder?', PHONE_DIRS); if (pick === null) return;
        try { await F.readdir({ path: pick, directory: 'EXTERNAL_STORAGE' }); }
        catch { J.add('e', 'JARVIS needs file access: Android Settings → Apps → JARVIS → Permissions → Files and media → "Allow management of all files". Then tap Connect a folder again.'); return; }
        h = phoneDir(pick, pick || 'Phone');
        const pf = JSON.parse(localStorage.getItem('jarvis.phoneFolders') || '{}'); pf[h.name] = pick; localStorage.setItem('jarvis.phoneFolders', JSON.stringify(pf));
      } else if (canFolders) {
        h = await showDirectoryPicker({ mode: 'readwrite', id: 'jarvis' }); await idb('readwrite', s => s.put(h, h.name));
      } else {
        const files = await pickInput(); if (!files.length) return;
        const top = (files[0].webkitRelativePath || files[0].name).split('/')[0] || 'Files', root = new Map();
        for (const f of files) { const parts = (f.webkitRelativePath || f.name).split('/'); if (parts.length > 1) parts.shift(); let n = root; for (const d of parts.slice(0, -1)) { if (!n.has(d)) n.set(d, new Map()); n = n.get(d); } n.set(parts.at(-1), f); }
        h = memDir(top, root); J.add('t', 'This browser can read the folder; files JARVIS saves will download. For full access use the desktop or Android app.');
      }
      folders[h.name] = h; refreshRow();
      J.add('t', `Folder connected: ${h.name}`); J.say(`I can now work with your ${h.name} folder.`);
    } catch (e) { if (e.name !== 'AbortError') J.add('e', 'Folder: ' + e.message); }
  };

  async function access(name) {
    if (!folders.Drive) try { const d = await makeDrive(); if (d) folders.Drive = d; } catch {}
    const own = Object.keys(folders).filter(k => k !== 'Drive');
    const h = (name && (folders[name] || Object.values(folders).find(x => x.name.toLowerCase() === String(name).toLowerCase()))) || (!name && (own.length === 1 ? folders[own[0]] : folders.Drive));
    if (!h) throw new Error(Object.keys(folders).length ? `No folder "${name}". Connected: ${Object.keys(folders).join(', ')}` : 'No folder connected. Ask Linko to open Menu → Connect a folder.');
    if (await h.queryPermission({ mode: 'readwrite' }) !== 'granted') {
      const ok = await J.confirm(`Allow JARVIS to use your "${h.name}" folder again?`);
      if (!ok || await h.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('Folder permission not granted.');
    }
    return h;
  }
  async function walk(dir, path = '', create = false) {
    const parts = path.split('/').filter(p => p && p !== '.'); if (parts.includes('..')) throw new Error('bad path');
    for (const p of parts) dir = await dir.getDirectoryHandle(p, { create });
    return dir;
  }
  const split = p => { const a = String(p).split('/').filter(Boolean); return [a.slice(0, -1).join('/'), a.pop()]; };

  B.folder_list = {
    def: fn('folder_list', 'List files in JARVIS Drive (his private cloud folder, on every device — the default) or a folder he connected. Omit folder for Drive.', { folder: S_('Connected folder name'), path: S_('Sub-folder path, optional') }),
    run: async ({ folder, path = '' }) => {
      const d = await walk(await access(folder), path), out = [];
      for await (const [n, h] of d.entries()) out.push(h.kind === 'directory' ? n + '/' : n);
      return out.sort().slice(0, 300).join('\n') || 'Empty folder.';
    },
  };
  B.folder_read = {
    def: fn('folder_read', 'Read a text file (txt, md, csv, json, html, code…) from JARVIS Drive (default) or a connected folder.', { folder: S_('Folder name; omit for Drive'), path: S_('File path inside it') }, ['path']),
    run: async ({ folder, path }) => {
      const [dir, name] = split(path), f = await (await (await walk(await access(folder), dir)).getFileHandle(name)).getFile();
      if (f.size > 2e6) return `File is ${Math.round(f.size / 1e6)} MB, too big to read whole.`;
      return JT.clip(await f.text(), 12000);
    },
  };
  B.folder_write = {
    def: fn('folder_write', 'Create or overwrite a file in JARVIS Drive (default, synced to all his devices) or a connected folder: documents, notes, scripts, captions, CSV tables, HTML pages. Organise with sub-folders like Clients/…, Content/…', { folder: S_('Folder name; omit for Drive'), path: S_('File path'), content: S_('Text content') }, ['path', 'content']),
    run: async ({ folder, path, content }) => {
      const root = await access(folder), [dir, name] = split(path);
      const w = await (await (await walk(root, dir, true)).getFileHandle(name, { create: true })).createWritable();
      await w.write(content); await w.close(); return `Saved ${path} (${content.length} characters).`;
    },
  };
  B.folder_search = {
    def: fn('folder_search', 'Find files by name in a connected folder and its sub-folders.', { folder: S_('Connected folder'), query: S_('Part of the file name') }, ['query']),
    run: async ({ folder, query }) => {
      const out = [], q = query.toLowerCase(), t0 = Date.now();
      const go = async (d, p) => { for await (const [n, h] of d.entries()) { if (out.length >= 100 || Date.now() - t0 > 15000) return; const fp = p + n; if (n.toLowerCase().includes(q)) out.push(fp + (h.kind === 'directory' ? '/' : '')); if (h.kind === 'directory' && !n.startsWith('.') && n !== 'node_modules') await go(h, fp + '/'); } };
      await go(await access(folder), ''); return out.join('\n') || 'No matches.';
    },
  };
  const fileAt = async (root, path) => { const [d, n] = split(path); return (await walk(root, d)).getFileHandle(n); };
  async function copyAny(root, from, to, h) {
    h ||= await fileAt(root, from).catch(() => null);
    if (h) { const f = await h.getFile(), [d, n] = split(to), w = await (await (await walk(root, d, true)).getFileHandle(n, { create: true })).createWritable(); await w.write(f); await w.close(); return 1; }
    const dir = await walk(root, from); let c = 0; await walk(root, to, true);
    for await (const [n, x] of dir.entries()) c += x.kind === 'directory' ? await copyAny(root, from + '/' + n, to + '/' + n) : await copyAny(root, from + '/' + n, to + '/' + n, await dir.getFileHandle(n));
    return c;
  }
  const removeAt = async (root, path) => { const [d, n] = split(path); await (await walk(root, d)).removeEntry(n, { recursive: true }); };
  B.folder_delete = {
    def: fn('folder_delete', 'Delete a file or folder in Drive or a connected folder. It goes to JARVIS-Trash inside that folder first, so it can be restored.', { folder: S_('Folder (default Drive)'), path: S_('File or folder path') }, ['path']),
    run: async ({ folder, path }, J) => {
      const root = await access(folder); if (!await J.confirm(`Delete "${path}" from ${root.name}? (kept in JARVIS-Trash)`)) return 'Kept it.';
      if (!path.startsWith('JARVIS-Trash')) await copyAny(root, path, `JARVIS-Trash/${Date.now()}-${split(path)[1]}`);
      await removeAt(root, path); return `Deleted ${path} (copy in JARVIS-Trash).`;
    },
  };
  B.folder_move = {
    def: fn('folder_move', 'Move or rename a file or folder inside Drive or a connected folder (organise files).', { folder: S_('Folder (default Drive)'), from: S_('Current path'), to: S_('New path') }, ['from', 'to']),
    run: async ({ folder, from, to }) => { const root = await access(folder); const n = await copyAny(root, from, to); await removeAt(root, from); return `Moved ${from} → ${to} (${n} file${n === 1 ? '' : 's'}).`; },
  };
  B.folder_copy = {
    def: fn('folder_copy', 'Copy a file or folder inside Drive or a connected folder.', { folder: S_('Folder (default Drive)'), from: S_('Path'), to: S_('Copy path') }, ['from', 'to']),
    run: async ({ folder, from, to }) => { const n = await copyAny(await access(folder), from, to); return `Copied ${n} file(s) to ${to}.`; },
  };
  B.folder_mkdir = {
    def: fn('folder_mkdir', 'Create a folder in Drive or a connected folder.', { folder: S_('Folder (default Drive)'), path: S_('New folder path') }, ['path']),
    run: async ({ folder, path }) => { await walk(await access(folder), path, true); return 'Folder ready: ' + path; },
  };
  J.folderFile = async (folder, path) => (await fileAt(await access(folder), path)).getFile();
  J.folderDir = async (folder, path = '') => walk(await access(folder), path);
  J.folderNames = () => Object.keys(folders);
})();
