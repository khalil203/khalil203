/* K.LINKO JARVIS — cloud: encrypted brain sync (private GitHub Gist) + free cloud computers
   (GitHub Actions in a private repo, Hugging Face Space, Oracle VM). */
'use strict';
(() => {
  const $ = s => document.querySelector(s), B = JT.BUILTIN, st = () => J.S.settings;
  const S_ = d => ({ type: 'string', description: d });
  const fn = (name, description, properties = {}, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
  const GIST_DESC = 'JARVIS brain (encrypted)', FILE = 'jarvis-brain.enc.json', RAW = 'https://raw.githubusercontent.com/khalil203/khalil203/main/cloud/';
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const enc = new TextEncoder(), dec = new TextDecoder();

  async function gh(method, path, body, token = st().ghToken) {
    if (!token) throw new Error('Add your GitHub token in Settings → Cloud.');
    const r = await fetch('https://api.github.com' + path, { method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 204) return {};
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`GitHub ${r.status}: ${d.message || ''}`);
    return d;
  }

  /* ── Encryption ──
     v2: the brain is sealed with a random 256-bit brain key. That key is wrapped twice:
     by the recovery phrase (PBKDF2 600k) and, separately, inside the face vault on the cloud server. */
  async function keyFrom(pass, salt, iterations = 250000) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const aesKey = raw => crypto.subtle.importKey('raw', unb64(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
  J.brainKey = () => localStorage.getItem('jarvis.bk') || '';
  const ensureBrainKey = () => { let k = J.brainKey(); if (!k) { k = b64(crypto.getRandomValues(new Uint8Array(32))); localStorage.setItem('jarvis.bk', k); vaultDirty = true; } return k; };
  async function seal(obj) {
    const bk = ensureBrainKey(), iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(bk), enc.encode(JSON.stringify(obj))));
    const out = { v: 2, iv: b64(iv), data: b64(data), at: obj.updatedAt || Date.now(), wraps: {} };
    if (st().syncPass && st().syncPass.length >= 12) {          // short phrases are too easy to guess, so they never unlock the cloud copy
      const salt = crypto.getRandomValues(new Uint8Array(16)), wiv = crypto.getRandomValues(new Uint8Array(12));
      const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: wiv }, await keyFrom(st().syncPass, salt, 600000), unb64(bk)));
      out.wraps.phrase = { salt: b64(salt), iv: b64(wiv), key: b64(wrapped), it: 600000 };
    }
    return JSON.stringify(out);
  }
  async function open_(text, { pass, brainKey } = {}) {
    const e = JSON.parse(text);
    try {
      if (e.v !== 2) return { brain: JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv) }, await keyFrom(pass, unb64(e.salt)), unb64(e.data)))) };
      let bk = brainKey;
      if (!bk) { const w = e.wraps?.phrase; if (!w) throw 0; bk = b64(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, await keyFrom(pass, unb64(w.salt), w.it || 600000), unb64(w.key)))); }
      return { brain: JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv) }, await aesKey(bk), unb64(e.data)))), brainKey: bk };
    } catch { throw new Error(brainKey ? 'Could not open the brain with that key.' : 'Wrong sync passphrase.'); }
  }
  let vaultDirty = !localStorage.getItem('jarvis.vaultAt');
  J.markVaultDirty = () => { vaultDirty = true; };

  /* ── Brain sync ── */
  let gistId = localStorage.getItem('jarvis.gist') || '', pushing = false, timer = 0, lastPushed = 0;
  const status = t => { const el = $('#syncStatus'); if (el) el.textContent = t; };
  async function findGist(token) {
    if (gistId && token === st().ghToken) return gistId;
    for (let page = 1; page <= 5; page++) {
      const list = await gh('GET', `/gists?per_page=100&page=${page}`, null, token);
      const g = list.find(x => x.description === GIST_DESC); if (g) return g.id;
      if (list.length < 100) break;
    }
    return '';
  }
  async function pull(token = st().ghToken, pass = st().syncPass) {
    const id = await findGist(token); if (!id) return null;
    const g = await gh('GET', '/gists/' + id, null, token), f = g.files[FILE];
    const text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
    const r = await open_(text, J.brainKey() && JSON.parse(text).v === 2 ? { brainKey: J.brainKey() } : { pass });
    if (r.brainKey && !J.brainKey()) localStorage.setItem('jarvis.bk', r.brainKey);
    return { id, brain: r.brain };
  }
  // New device: open the brain with the key the face vault released (secret gist, no GitHub token needed)
  J.openWithKey = async (gistId, brainKey, raw) => {
    let text = '';
    if (raw) { const r = await fetch(raw + FILE + '?t=' + Date.now()); if (r.ok) text = await r.text(); }
    if (!text) { const g = await (await fetch('https://api.github.com/gists/' + gistId, { headers: { Accept: 'application/vnd.github+json' } })).json(); const f = g.files?.[FILE]; if (!f) throw new Error('Brain not found in the cloud.'); text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content; }
    const { brain } = await open_(text, { brainKey });
    localStorage.setItem('jarvis.bk', brainKey); localStorage.setItem('jarvis.gist', gistId); localStorage.setItem('jarvis.vaultAt', String(Date.now()));
    gistId_(gistId); adopt(brain); return brain;
  };
  const gistId_ = id => { gistId = id; };
  async function push() {
    if (pushing || !st().ghToken) return; pushing = true;
    try {
      const content = await seal(J.S);
      if (!gistId) gistId = await findGist(st().ghToken);
      const files = { [FILE]: { content } };
      if (gistId && vaultDirty && st().cloudUrl && st().cloudToken) {        // refresh the face vault on the cloud server
        const faces = (J.S.faces || []).filter(f => f.name === (st().owner || J.S.faces[0]?.name)).flatMap(f => f.embs);
        if (faces.length) {
          const r = await fetch(st().cloudUrl + '/vault/seal', { method: 'POST', headers: { 'X-Jarvis-Token': st().cloudToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ faces, brainKey: J.brainKey(), gistId }) });
          if (r.ok) { files['vault.enc.json'] = { content: (await r.json()).blob }; vaultDirty = false; localStorage.setItem('jarvis.vaultAt', String(Date.now())); }
        }
      }
      if (gistId) await gh('PATCH', '/gists/' + gistId, { files });
      else { gistId = (await gh('POST', '/gists', { description: GIST_DESC, public: false, files })).id; vaultDirty = true; setTimeout(push, 1500); }
      localStorage.setItem('jarvis.gist', gistId); lastPushed = J.S.updatedAt;
      status('Synced to the cloud ' + new Date().toLocaleTimeString());
    } catch (e) { status('Sync failed: ' + e.message); }
    finally { pushing = false; }
  }
  J.onSaved = () => { if (!st().ghToken) return; clearTimeout(timer); timer = setTimeout(push, 4000); };
  addEventListener('pagehide', () => { if (J.S.updatedAt > lastPushed) push(); });

  async function syncOnStart() {
    if (!st().ghToken) return status('Add a GitHub token to keep your brain safe in the cloud.');
    try {
      const c = await pull();
      if (c && (c.brain.updatedAt || 0) > (J.S.updatedAt || 0) + 2000) { adopt(c.brain); status('Loaded your newer brain from the cloud.'); J.add('t', 'Brain updated from the cloud.'); }
      else await push();
    } catch (e) { status('Sync: ' + e.message); J._wrongPass = /Wrong sync passphrase/.test(e.message); try { banner(); } catch {} }
  }
  function adopt(brain) {
    const keepLocal = { bridge: st().bridge, token: st().token, builtinModel: st().builtinModel || 'off' };   // device-specific       // laptop-specific
    J.S = { ...J.S, ...brain, settings: { ...st(), ...brain.settings, ...keepLocal } };
    localStorage.setItem(KEY, JSON.stringify(J.S));
  }

  // Restore on a new computer (boot screen)
  $('#btnRestore').onclick = async () => {
    const t = $('#restoreGh').value.trim(), p = $('#restorePass').value; const m = $('#restoreMsg');
    if (!t || !p) return m.textContent = 'Enter both.';
    m.textContent = 'Restoring…';
    try {
      localStorage.removeItem('jarvis.bk');
      const c = await pull(t, p); if (!c) return m.textContent = 'No JARVIS brain found on that GitHub account.';
      gistId = c.id; localStorage.setItem('jarvis.gist', gistId);
      adopt({ ...c.brain, settings: { ...c.brain.settings, ghToken: t, syncPass: p } });
      m.textContent = 'Restored. Starting…'; setTimeout(() => location.reload(), 800);
    } catch (e) { m.textContent = e.message; }
  };
  $('#restore').hidden = !!(st().key && st().ghToken);

  /* ── Recovery phrase made for you (no typing, nothing to remember up front) ── */
  const WORDS = 'tiger mango river cloud rocket silver garden falcon lemon ocean thunder pepper coconut jungle orbit violet anchor bamboo canyon dragon ember forest glacier harbor island jasmine kettle lantern meadow nectar olive panda quartz raven saffron temple urban velvet willow yonder zebra amber basil cobalt delta eagle frost ginger hazel indigo jade karma lotus marble noble opal pearl quest ruby sunset tango ultra vivid wonder xenon yellow zenith'.split(' ');
  const rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const makePhrase = () => [0, 1, 2, 3].map(() => WORDS[rnd(WORDS.length)]).join('-') + '-' + (10 + rnd(90));
  async function createPhrase() {
    const phrase = makePhrase();
    J._wrongPass = false; st().syncPass = phrase; const inp = $('#sSyncPass'); if (inp) inp.value = phrase; J.save(); banner();
    $('#askText').innerHTML = `<b style="font-size:13px;color:var(--soft)">YOUR RECOVERY PHRASE</b><br><span style="font-size:26px;color:var(--white);letter-spacing:.03em;user-select:all">${phrase}</span><br><br>Write it down or take a screenshot now. You need it to open your JARVIS on another device. Your brain is being saved to the cloud with it.`;
    $('#ask').hidden = false; $('#askYes').textContent = 'I saved it'; $('#askNo').hidden = true;
    $('#askYes').onclick = () => { $('#ask').hidden = true; $('#askYes').textContent = 'Yes'; $('#askNo').hidden = false; };
    await push();
  }
  const bar = Object.assign(document.createElement('div'), { id: 'syncBanner', className: 'syncbanner', hidden: true });
  bar.innerHTML = '<span>Your cloud backup needs a recovery phrase.</span> <button type="button">Create my recovery phrase</button>';
  document.body.appendChild(bar); bar.querySelector('button').onclick = createPhrase;
  function banner() { const need = st().ghToken && (!st().syncPass || J._wrongPass || st().syncPass.length < 12); bar.hidden = !need; bar.querySelector('span').textContent = J._wrongPass ? 'This passphrase does not open your old cloud backup. Make a new recovery phrase to back up this device instead.' : st().syncPass && st().syncPass.length < 12 ? 'Your recovery phrase is too short to protect your backup. Make a strong one.' : 'Your cloud backup needs a recovery phrase.'; }
  banner(); setInterval(banner, 3000);
  const passRow = $('#sSyncPass')?.closest('.keyrow') || $('#sSyncPass');
  const mk = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Make one for me' });
  mk.onclick = createPhrase; passRow?.after(mk);
  B.new_recovery_phrase = { def: fn('new_recovery_phrase', 'Create a new cloud-backup recovery phrase for Linko (when he forgot his passphrase) and show it on screen.'), run: async () => { await createPhrase(); return 'New recovery phrase shown on screen and brain saved to the cloud. Remind him to write it down.'; } };
  setTimeout(syncOnStart, 1500);
  B.cloud_sync_now = { def: fn('cloud_sync_now', 'Save your whole brain to the encrypted cloud backup right now.'), run: async () => { await push(); return $('#syncStatus')?.textContent || 'Done.'; } };

  /* ── Cloud computers ── */
  const workerRepo = async () => (await gh('GET', '/user')).login + '/jarvis-cloud';
  const newToken = () => b64(crypto.getRandomValues(new Uint8Array(18))).replace(/[+/=]/g, '');

  async function setupGithub() {
    const repo = await workerRepo(), [owner, name] = repo.split('/');
    try { await gh('GET', '/repos/' + repo); } catch { await gh('POST', '/user/repos', { name, private: true, auto_init: true, description: 'JARVIS cloud computer (private)' }); await new Promise(r => setTimeout(r, 2500)); }
    const put = async (path, text) => {
      let sha; try { sha = (await gh('GET', `/repos/${repo}/contents/${path}`)).sha; } catch {}
      await gh('PUT', `/repos/${repo}/contents/${path}`, { message: 'JARVIS setup', content: b64(enc.encode(text)), sha });
    };
    for (const f of ['.github/workflows/job.yml', 'scripts/due.py']) await put(f, await (await fetch(RAW + 'github-worker/' + f)).text());
    let jobs = { jobs: [], ping: [] }; try { jobs = JSON.parse(dec.decode(unb64((await gh('GET', `/repos/${repo}/contents/jobs.json`)).content.replace(/\n/g, '')))); } catch {}
    if (st().cloudUrl && !jobs.ping.includes(st().cloudUrl + '/health')) jobs.ping.push(st().cloudUrl + '/health');
    await put('jobs.json', JSON.stringify(jobs, null, 1));
    return `GitHub cloud computer ready (private repo ${repo}).`;
  }
  async function setupHf() {
    const t = st().hfToken; if (!t) return 'Hugging Face: add a Hugging Face token in Settings → Cloud first.';
    const hf = async (method, path, body, type = 'application/json') => {
      const r = await fetch('https://huggingface.co' + path, { method, headers: { Authorization: 'Bearer ' + t, 'Content-Type': type }, body });
      const txt = await r.text(); if (!r.ok && !(r.status === 409)) throw new Error(`Hugging Face ${r.status}: ${txt.slice(0, 160)}`); return txt;
    };
    const user = JSON.parse(await hf('GET', '/api/whoami-v2')).name, id = `${user}/jarvis-cloud`;
    await hf('POST', '/api/repos/create', JSON.stringify({ type: 'space', name: 'jarvis-cloud', private: false, sdk: 'docker' }));
    const token = st().cloudToken || newToken();
    await hf('POST', `/api/spaces/${id}/secrets`, JSON.stringify({ key: 'JARVIS_TOKEN', value: token }));
    const files = { 'README.md': 'SPACE_README.md', 'Dockerfile': 'Dockerfile', 'app.py': 'app.py', 'requirements.txt': 'requirements.txt' };
    const lines = [JSON.stringify({ key: 'header', value: { summary: 'JARVIS cloud worker' } })];
    for (const [dest, src] of Object.entries(files)) lines.push(JSON.stringify({ key: 'file', value: { path: dest, encoding: 'base64', content: b64(enc.encode(await (await fetch(RAW + src)).text())) } }));
    await hf('POST', `/api/spaces/${id}/commit/main`, lines.join('\n'), 'application/x-ndjson');
    st().cloudUrl = `https://${user.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-jarvis-cloud.hf.space`; st().cloudToken = token; J.save();
    $('#sCloudUrl').value = st().cloudUrl; $('#sCloudToken').value = token;
    return `Hugging Face cloud computer is building at ${st().cloudUrl} (ready in about 3 minutes).`;
  }
  async function setup() {
    const out = [];
    if (st().cloudUrl) { try { const h = await (await fetch(st().cloudUrl + '/health', { signal: AbortSignal.timeout(90000) })).json(); out.push(h.ok ? `Cloud server online at ${st().cloudUrl}.` : 'Cloud server not answering yet.'); } catch { out.push('Cloud server is waking up, try again in a minute.'); } }
    else if (st().hfToken) { try { out.push(await setupHf()); } catch (e) { out.push(/402|PRO/.test(e.message) ? 'Hugging Face now needs a paid PRO plan for servers, so it was skipped.' : 'Hugging Face: ' + e.message); } }
    try { out.push(await setupGithub()); } catch (e) { out.push('GitHub: ' + e.message); }
    const tok = st().cloudToken || (st().cloudToken = newToken(), J.save(), st().cloudToken);
    out.push(`Oracle (optional, always on 24/7): on your Oracle VM run\ncurl -fsSL ${RAW}oracle-install.sh | sudo bash -s -- ${tok}\nthen paste the address it prints into Cloud computer address.`);
    return out.join('\n\n');
  }
  $('#btnCloudSetup').onclick = async () => { const b = $('#btnCloudSetup'); b.disabled = true; b.textContent = 'Setting up…'; const r = await setup(); J.add('t', r); b.textContent = 'Set up my cloud computers'; b.disabled = false; };

  const server = async (method, path, body) => {
    if (!st().cloudUrl) throw new Error('No cloud server yet. Run cloud_setup.');
    const r = await fetch(st().cloudUrl.replace(/\/$/, '') + path, { method, headers: { 'X-Jarvis-Token': st().cloudToken, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(3600e3) });
    const t = await r.text(); if (!r.ok) throw new Error(`cloud ${r.status}: ${t.slice(0, 150)}`); return JSON.parse(t);
  };
  async function githubRun(script, wait) {
    const repo = await workerRepo(), id = Date.now().toString(36);
    await gh('POST', `/repos/${repo}/actions/workflows/job.yml/dispatches`, { ref: 'main', inputs: { id, script: btoa(unescape(encodeURIComponent(script))) } });
    if (!wait) return `Started GitHub job ${id}. Ask me for cloud_result ${id} later.`;
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 15000)); const r = await githubResult(id); if (!/not finished/.test(r)) return r; }
    return `Job ${id} is still running. Ask me for cloud_result ${id} later.`;
  }
  async function githubResult(id) {
    try { const f = await gh('GET', `/repos/${await workerRepo()}/contents/results/${id}.txt`); return JT.clip(dec.decode(unb64(f.content.replace(/\n/g, ''))), 10000); }
    catch { return `Job ${id} not finished yet.`; }
  }

  B.cloud_setup = { def: fn('cloud_setup', 'Create or repair Linko\'s free cloud computers (Hugging Face server, GitHub Actions worker) and give the Oracle install command.'), run: setup };
  B.cloud_run = {
    def: fn('cloud_run', 'Run a bash script on your free cloud computer (works when his laptop is off): install tools (pip, npm, apt on GitHub), download, convert media with ffmpeg, scrape, run Python, long jobs. where: server (instant, Hugging Face/Oracle) or github (fresh Ubuntu with sudo, up to 6 h).',
      { script: S_('Bash script'), where: S_('server or github'), background: { type: 'boolean', description: 'Do not wait for the result' } }, ['script']),
    run: async ({ script, where, background }) => {
      if (st().confirm && !await J.confirm(`Run on the cloud computer?\n\n${JT.clip(script, 600)}`)) return 'User declined.';
      if (where === 'github' || !st().cloudUrl) return githubRun(script, !background);
      try { const r = await server('POST', '/run', { script, background: !!background, timeout: 1800 }); return r.job ? `Started job ${r.job} on the server. Ask cloud_result ${r.job}.` : `exit ${r.exit}\n${r.output}`; }
      catch (e) { if (/Failed to fetch|timed? ?out|50\d/.test(e.message)) return 'Server is waking up or offline, using GitHub instead.\n' + await githubRun(script, !background); throw e; }
    },
  };
  B.cloud_result = {
    def: fn('cloud_result', 'Get the result of a cloud job by id.', { id: S_('Job id') }, ['id']),
    run: async ({ id }) => /^[0-9a-f]{8}$/.test(id) && st().cloudUrl ? JSON.stringify(await server('GET', '/jobs/' + id)) : githubResult(id),
  };
  B.cloud_schedule = {
    def: fn('cloud_schedule', 'Make a job run automatically every N minutes in the cloud, even when no device is on (reports, checks, backups, posting via webhooks). Set every_minutes 0 to delete it.',
      { name: S_('Short name'), every_minutes: { type: 'number' }, script: S_('Bash script'), where: S_('github (default, permanent, hourly at most) or server (every few minutes, resets when the server updates)') }, ['name', 'every_minutes']),
    run: async ({ name, every_minutes, script = '', where }) => {
      if (where === 'server' && st().cloudUrl) {          // server schedules reset when the server redeploys; GitHub ones are permanent
        if (!every_minutes) { await server('DELETE', '/schedules/' + encodeURIComponent(name)); return 'Schedule removed.'; }
        await server('POST', '/schedules', { name, every_minutes, script }); return `Scheduled "${name}" every ${every_minutes} minutes on the server.`;
      }
      const repo = await workerRepo(), f = await gh('GET', `/repos/${repo}/contents/jobs.json`), jobs = JSON.parse(dec.decode(unb64(f.content.replace(/\n/g, ''))));
      jobs.jobs = jobs.jobs.filter(j => j.name !== name);
      if (every_minutes) jobs.jobs.push({ name, every_minutes: Math.max(60, every_minutes), script: btoa(unescape(encodeURIComponent(script))), last: 0 });
      await gh('PUT', `/repos/${repo}/contents/jobs.json`, { message: 'JARVIS schedule ' + name, content: b64(enc.encode(JSON.stringify(jobs, null, 1))), sha: f.sha });
      return every_minutes ? `Scheduled "${name}" on GitHub (hourly checks; results in results/${name}-latest.txt).` : 'Schedule removed.';
    },
  };
  B.cloud_status = {
    def: fn('cloud_status', 'Check that the cloud computers are online and list scheduled jobs.'),
    run: async () => {
      const out = {};
      try { out.server = st().cloudUrl ? { ...(await (await fetch(st().cloudUrl + '/health', { signal: AbortSignal.timeout(20000) })).json()), schedules: await server('GET', '/schedules').then(s => Object.keys(s)) } : 'not set up'; } catch (e) { out.server = 'offline or waking up: ' + e.message; }
      try { const repo = await workerRepo(); const f = await gh('GET', `/repos/${repo}/contents/jobs.json`); out.github = { repo, jobs: JSON.parse(dec.decode(unb64(f.content.replace(/\n/g, '')))).jobs.map(j => `${j.name} every ${j.every_minutes} min`) }; } catch (e) { out.github = 'not set up: ' + e.message; }
      out.sync = $('#syncStatus')?.textContent || '';
      return out;
    },
  };
  // keep the free server awake while JARVIS is open
  if (st().cloudUrl) fetch(st().cloudUrl + '/health').catch(() => {});
})();
