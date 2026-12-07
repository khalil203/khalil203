/* K.LINKO JARVIS — install button + folder access (File System Access API, Chrome/Edge desktop). */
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

  /* ── Folders ── */
  const canFolders = 'showDirectoryPicker' in window;
  const dbp = new Promise((res, rej) => { const r = indexedDB.open('jarvis-folders', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idb = async (mode, fnc) => { const db = await dbp; return new Promise((res, rej) => { const t = db.transaction('h', mode), q = fnc(t.objectStore('h')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  const folders = {};
  idb('readonly', s => s.getAll()).then(() => idb('readonly', s => s.getAllKeys())).then(async keys => {
    for (const k of keys || []) folders[k] = await idb('readonly', s => s.get(k));
    refreshRow();
  }).catch(() => {});

  const frow = $('#btnFolder');
  frow.hidden = !canFolders;
  function refreshRow() { const n = Object.keys(folders).length; frow.textContent = n ? `Folders: ${Object.keys(folders).join(', ')}` : 'Connect a folder'; }
  frow.onclick = async () => {
    try {
      const h = await showDirectoryPicker({ mode: 'readwrite', id: 'jarvis' });
      folders[h.name] = h; await idb('readwrite', s => s.put(h, h.name)); refreshRow();
      J.add('t', `Folder connected: ${h.name}`); J.say(`I can now work with your ${h.name} folder.`);
    } catch (e) { if (e.name !== 'AbortError') J.add('e', 'Folder: ' + e.message); }
  };

  async function access(name) {
    const h = folders[name] || Object.values(folders).find(x => x.name.toLowerCase() === String(name).toLowerCase()) || (Object.keys(folders).length === 1 && Object.values(folders)[0]);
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
    def: fn('folder_list', 'List files in a folder Linko connected (Menu → Connect a folder). Omit folder to use the only one.', { folder: S_('Connected folder name'), path: S_('Sub-folder path, optional') }),
    run: async ({ folder, path = '' }) => {
      const d = await walk(await access(folder), path), out = [];
      for await (const [n, h] of d.entries()) out.push(h.kind === 'directory' ? n + '/' : n);
      return out.sort().slice(0, 300).join('\n') || 'Empty folder.';
    },
  };
  B.folder_read = {
    def: fn('folder_read', 'Read a text file (txt, md, csv, json, html, code…) from a connected folder.', { folder: S_('Connected folder'), path: S_('File path inside it') }, ['path']),
    run: async ({ folder, path }) => {
      const [dir, name] = split(path), f = await (await (await walk(await access(folder), dir)).getFileHandle(name)).getFile();
      if (f.size > 2e6) return `File is ${Math.round(f.size / 1e6)} MB, too big to read whole.`;
      return JT.clip(await f.text(), 12000);
    },
  };
  B.folder_write = {
    def: fn('folder_write', 'Create or overwrite a text file in a connected folder (notes, scripts, captions, CSV, HTML…).', { folder: S_('Connected folder'), path: S_('File path'), content: S_('Text content') }, ['path', 'content']),
    run: async ({ folder, path, content }) => {
      const root = await access(folder), [dir, name] = split(path);
      if (J.S.settings.confirm && !await J.confirm(`Write ${path} in ${root.name}?`)) return 'User declined.';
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
})();
