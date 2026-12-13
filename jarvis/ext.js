/* K.LINKO JARVIS — extensions: other AI brains (ChatGPT, Claude, Gemini), GitHub, self-upgrade, Orpheus voice. */
'use strict';
(() => {
  const B = JT.BUILTIN, S_ = d => ({ type: 'string', description: d });
  const fn = (name, description, properties = {}, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });

  /* ── Providers ── */
  const PROVIDERS = {
    groq:   { base: 'https://api.groq.com/openai/v1', key: 'key' },
    openai: { base: 'https://api.openai.com/v1', key: 'openaiKey', prefer: [/^gpt-\d+(\.\d+)?$/, /^gpt-\d+(\.\d+)?-mini$/, /^gpt-/] },
    cerebras: { base: 'https://api.cerebras.ai/v1', key: 'cerebrasKey', prefer: [/^gpt-oss-120b$/, /qwen.*235b/i, /llama-?3\.3-70b/i, /llama/i] },
    openrouter: { base: 'https://openrouter.ai/api/v1', key: 'openrouterKey' },
    mistral: { base: 'https://api.mistral.ai/v1', key: 'mistralKey', prefer: [/^mistral-large-latest$/, /^mistral-medium-latest$/, /^mistral-small-latest$/] },
    local: { base: '', key: null, prefer: [/gpt-oss/, /qwen3/, /llama3\.[123]/, /mistral|gemma/] },
    gemini: { base: 'https://generativelanguage.googleapis.com/v1beta/openai', key: 'geminiKey', prefer: [/^gemini-flash-latest$/, /^gemini-[\d.]+-flash$/, /^gemini-pro-latest$/] },
  };
  const modelCache = {};
  async function pickModel(p) {
    if (modelCache[p]) return modelCache[p];
    const I = J.providerInfo(p);
    const r = await fetch(I.base + '/models', { headers: I.headers, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`${p} key rejected (${r.status})`);
    let list = (await r.json()).data;
    if (p === 'openrouter') {                     // only free models that can use tools
      list = list.filter(m => /:free$/.test(m.id) && (m.supported_parameters || []).includes('tools'));
      const pref = [/gpt-oss-120b/, /qwen3/, /deepseek/, /llama-3\.3-70b/, /./];
      for (const re of pref) { const m = list.find(x => re.test(x.id)); if (m) return modelCache[p] = m.id; }
      throw new Error('no free tool models on OpenRouter right now');
    }
    const ids = list.map(m => m.id.replace(/^models\//, ''));
    const ver = i => (i.match(/\d+(\.\d+)?/) || ['0'])[0].split('.').map(Number), newer = (a, b) => { const x = ver(a), y = ver(b); return (x[0] - y[0]) || ((x[1] || 0) - (y[1] || 0)); };
    const P = PROVIDERS[p] || {};
    for (const re of P.prefer || []) { const m = ids.filter(i => re.test(i)).sort(newer).pop(); if (m) return modelCache[p] = m; }
    return modelCache[p] = ids[0];
  }
  async function claudeModel() {
    if (modelCache.claude) return modelCache.claude;
    const r = await fetch('https://api.anthropic.com/v1/models', { headers: claudeHeaders() });
    if (!r.ok) throw new Error('Claude key rejected (' + r.status + ')');
    const ids = (await r.json()).data.map(m => m.id);
    return modelCache.claude = ids.find(i => /sonnet/.test(i)) || ids.find(i => /opus/.test(i)) || ids[0];
  }
  const claudeHeaders = () => ({ 'x-api-key': J.S.settings.anthropicKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'content-type': 'application/json' });

  const desktop = /Electron/.test(navigator.userAgent);
  J.providerInfo = p => {
    const s = J.S.settings;
    if (p === 'pollinations') return { url: 'https://text.pollinations.ai/openai', base: '', headers: {}, noTools: true };
    if (p === 'builtin') return { url: 'builtin', base: '', headers: {}, builtin: true };
    if (p === 'local') {
      const base = s.localUrl || (desktop && s.bridge ? s.bridge.replace(/\/$/, '') + '/ollama/v1' : 'http://localhost:11434/v1');
      return { base, url: base + '/chat/completions', headers: desktop && !s.localUrl ? { Authorization: 'Bearer ' + s.token } : {} };
    }
    const P = PROVIDERS[p], key = s[P.key];
    return { base: P.base, url: P.base + '/chat/completions', headers: { Authorization: 'Bearer ' + key }, key };
  };
  const has = p => p === 'pollinations' || (p === 'builtin' ? !!J.builtinReady?.() : false) || (p === 'local' ? J.S.settings.localAI : !!J.S.settings[PROVIDERS[p]?.key]);
  J.chain = () => {
    const auto = ['groq', 'cerebras', 'mistral', 'gemini', 'openrouter', 'local', 'openai', 'builtin', 'pollinations'];
    const first = J.S.settings.provider && J.S.settings.provider !== 'auto' ? [J.S.settings.provider] : [];
    return [...new Set([...first, ...auto])].filter(has);
  };
  J.brainEndpoint = () => {
    const p = J.S.settings.provider || 'groq', P = PROVIDERS[p] || PROVIDERS.groq;
    return { provider: p, base: P.base, key: J.S.settings[P.key] };
  };
  J.geminiLadder = ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-pro-latest'];
  J.pickModel = pickModel; J.clearModels = () => Object.keys(modelCache).forEach(k => delete modelCache[k]);

  B.ask_ai = {
    def: fn('ask_ai', 'Ask another AI for a second opinion, long writing, deep reasoning or code: chatgpt (OpenAI), claude (Anthropic), gemini (Google). Returns its full answer.',
      { ai: S_('chatgpt | claude | gemini'), prompt: S_('Full self-contained request, include all context it needs') }, ['ai', 'prompt']),
    run: async ({ ai, prompt }) => {
      const s = J.S.settings;
      if (/claude/i.test(ai)) {
        if (!s.anthropicKey) return 'Claude is not connected. Add an Anthropic API key in Settings → Connections.';
        const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: claudeHeaders(), body: JSON.stringify({ model: await claudeModel(), max_tokens: 2000, messages: [{ role: 'user', content: prompt }] }) });
        const d = await r.json(); if (!r.ok) return 'Claude error: ' + (d.error?.message || r.status);
        return d.content.map(c => c.text || '').join('');
      }
      const p = /gem/i.test(ai) ? 'gemini' : 'openai', P = PROVIDERS[p];
      if (!s[P.key]) return `${p === 'gemini' ? 'Gemini' : 'ChatGPT'} is not connected. Add the API key in Settings → Connections.`;
      const models = p === 'gemini' ? [...new Set([await pickModel(p), ...J.geminiLadder])] : [await pickModel(p)];
      let last = '';
      for (const model of models) {
        const r = await fetch(P.base + '/chat/completions', { method: 'POST', signal: AbortSignal.timeout(45000), headers: { Authorization: 'Bearer ' + s[P.key], 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }] }) });
        const d = await r.json().catch(() => ({}));
        if (r.ok) return d.choices[0].message.content;
        last = `${p} error: ` + (d.error?.message || d[0]?.error?.message || r.status);
        if (r.status < 500 && r.status !== 429) break;          // only busy/overloaded errors try the next model
      }
      return last;
    },
  };

  /* ── GitHub ── */
  const gh = async (method, path, body) => {
    const t = J.S.settings.ghToken; if (!t) throw new Error('GitHub is not connected. Add a GitHub token in Settings → Connections.');
    const r = await fetch('https://api.github.com' + path, { method, headers: { Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const txt = await r.text(); let d; try { d = JSON.parse(txt); } catch { d = txt; }
    if (!r.ok) throw new Error(`GitHub ${r.status}: ${d.message || txt.slice(0, 200)}`);
    return d;
  };
  const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), c => c.charCodeAt(0)));
  const b64e = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(o); };
  const repo = () => J.S.settings.ghRepo || 'khalil203/khalil203';

  B.github = {
    def: fn('github', 'Use Linko\'s GitHub through the REST API: list repos, read files, issues, commits, create issues, etc. path like /user/repos or /repos/owner/name/issues.',
      { method: S_('GET, POST, PATCH, PUT or DELETE'), path: S_('API path starting with /'), body: { type: 'object', description: 'JSON body for writes' } }, ['path']),
    run: async ({ method = 'GET', path, body }) => {
      if (method !== 'GET' && J.S.settings.confirm && !await J.confirm(`GitHub ${method} ${path}?`)) return 'User declined.';
      const d = await gh(method, path, body);
      return JT.clip(JSON.stringify(Array.isArray(d) ? d.map(x => x.full_name || x.name || x.title || x.sha || x) : d), 6000);
    },
  };

  /* ── Self-upgrade: JARVIS edits its own code in the repo; GitHub Pages redeploys ── */
  const own = p => { p = String(p || '').replace(/^\/+/, ''); if (!p.startsWith('jarvis/')) p = 'jarvis/' + p; if (p.includes('..')) throw new Error('bad path'); return p; };
  const getFile = async p => { const d = await gh('GET', `/repos/${repo()}/contents/${own(p)}`); return { sha: d.sha, text: b64d(d.content) }; };
  const putFile = async (p, text, sha, message) => gh('PUT', `/repos/${repo()}/contents/${own(p)}`, { message: 'JARVIS self-upgrade: ' + message, content: b64e(text), sha });

  B.self_list_files = {
    def: fn('self_list_files', 'List your own source files (the JARVIS app in GitHub).'),
    run: async () => (await gh('GET', `/repos/${repo()}/contents/jarvis`)).map(f => `${f.name} ${f.size}b`).join('\n'),
  };
  B.self_read_file = {
    def: fn('self_read_file', 'Read your own source code. Give find= to get only the matching parts with line numbers (best for big files like app.js), or start/lines for a range.',
      { path: S_('e.g. app.js, tools.js, ext.js, core.js, style.css, index.html'), find: S_('Text to search for, optional'), start: { type: 'number' }, lines: { type: 'number' } }, ['path']),
    run: async ({ path, find, start = 1, lines = 120 }) => {
      const L = (await getFile(path)).text.split('\n'), num = (a, b) => L.slice(a, b).map((l, i) => `${a + i + 1}| ${l}`).join('\n');
      if (find) { const hits = L.map((l, i) => l.includes(find) ? i : -1).filter(i => i >= 0).slice(0, 3); return hits.length ? hits.map(i => num(Math.max(0, i - 25), i + 25)).join('\n…\n') : 'Not found.'; }
      return `${L.length} lines total\n` + num(start - 1, start - 1 + lines);
    },
  };
  B.self_patch_file = {
    def: fn('self_patch_file', 'Upgrade yourself: replace an exact piece of your own source code and publish it (live in about a minute). Keep each change small. find must match the file exactly once.',
      { path: S_('File'), find: S_('Exact existing text'), replace: S_('New text'), message: S_('What this upgrade does') }, ['path', 'find', 'replace', 'message']),
    run: async ({ path, find, replace, message }) => {
      const f = await getFile(path), n = f.text.split(find).length - 1;
      if (n !== 1) return `find matched ${n} times; it must match exactly once. Read the file again and use a longer exact snippet.`;
      const text = f.text.replace(find, () => replace);
      if (/\.js$/.test(path) && !/^\s*(export|import)\b/m.test(text)) { try { new Function(text); } catch (e) { return 'Upgrade rejected, the code would break: ' + e.message; } }
      if (!await J.confirm(`Upgrade my own code?\n\n${message}\n\nFile: ${path}`)) return 'User declined.';
      await putFile(path, text, f.sha, message);
      J.S.undo = { path: own(path), text: f.text, message }; J.save();
      return `Published "${message}". It goes live in about a minute; then use reload_app.`;
    },
  };
  B.self_write_file = {
    def: fn('self_write_file', 'Create a NEW file in your own app folder (for example a new module). For existing files use self_patch_file.',
      { path: S_('New file name'), content: S_('Full content'), message: S_('Why') }, ['path', 'content', 'message']),
    run: async ({ path, content, message }) => {
      let sha; try { sha = (await getFile(path)).sha; return 'File exists already; use self_patch_file.'; } catch {}
      if (!await J.confirm(`Create new file ${path}?\n\n${message}`)) return 'User declined.';
      await putFile(path, content, sha, message); return `Created ${path}. Remember to load it (patch index.html) if it is a script.`;
    },
  };
  B.self_undo_last_change = {
    def: fn('self_undo_last_change', 'Roll back your last self-upgrade if something broke.'),
    run: async () => {
      const u = J.S.undo; if (!u) return 'Nothing to undo.';
      if (!await J.confirm(`Roll back the last self-upgrade?\n\n${u.message}\n\nFile: ${u.path}`)) return 'User declined.';
      const f = await getFile(u.path); await putFile(u.path, u.text, f.sha, 'undo: ' + u.message); J.S.undo = null; J.save();
      return 'Rolled back. Live in about a minute.';
    },
  };
  B.reload_app = {
    def: fn('reload_app', 'Reload JARVIS to apply a published upgrade.'),
    run: async () => { setTimeout(() => location.reload(), 2500); return 'Reloading in a moment.'; },
  };

  /* ── Orpheus voice (Groq) ── */
  J.orpheus = async (text, ctx) => {
    const r = await fetch('https://api.groq.com/openai/v1/audio/speech', { method: 'POST', headers: { Authorization: 'Bearer ' + J.S.settings.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'canopylabs/orpheus-v1-english', voice: J.S.settings.orpheusVoice || 'daniel', input: text.slice(0, 200), response_format: 'wav' }) });
    if (!r.ok) throw new Error('Orpheus ' + r.status);
    return ctx.decodeAudioData(await r.arrayBuffer());
  };

  /* ── Save buttons for keys: save + verify ── */
  const CHECK = {
    sKey: async v => (await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + v } })).ok,
    sOpenai: async v => (await fetch('https://api.openai.com/v1/models', { headers: { Authorization: 'Bearer ' + v } })).ok,
    sGemini: async v => (await fetch('https://generativelanguage.googleapis.com/v1beta/openai/models', { headers: { Authorization: 'Bearer ' + v } })).ok,
    sAnthropic: async v => (await fetch('https://api.anthropic.com/v1/models', { headers: { ...claudeHeaders(), 'x-api-key': v } })).ok,
    sCerebras: async v => (await fetch('https://api.cerebras.ai/v1/models', { headers: { Authorization: 'Bearer ' + v } })).ok,
    sMistral: async v => (await fetch('https://api.mistral.ai/v1/models', { headers: { Authorization: 'Bearer ' + v } })).ok,
    sSyncPass: async v => { if (v.length < 8) return false; if (!J.S.settings.ghToken) return true; const r = String(await JT.runTool('cloud_sync_now', {}, J)); return /Synced|Loaded/.test(r); },
    sHf: async v => (await fetch('https://huggingface.co/api/whoami-v2', { headers: { Authorization: 'Bearer ' + v } })).ok,
    sOpenrouter: async v => (await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: 'Bearer ' + v } })).ok,
    sLocalUrl: async () => !!(await pickModel('local').catch(() => null)),
    sGh: async v => (await fetch('https://api.github.com/user', { headers: { Authorization: 'Bearer ' + v } })).ok,
    sToken: async () => /^Connected/.test(String(await JT.runTool('pc_command', { action: 'info' }, J))),
  };
  for (const [id, check] of Object.entries(CHECK)) {
    const input = document.getElementById(id); if (!input) continue;
    const row = document.createElement('div'); row.className = 'keyrow';
    const btn = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Save' });
    const msg = Object.assign(document.createElement('p'), { className: 'keymsg' });
    const paste = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Paste', title: 'Paste from clipboard and save' });
    paste.onclick = async () => { try { const t = (await navigator.clipboard.readText()).trim(); if (!t) return show('Clipboard is empty. Copy the key first.'); input.value = t; btn.click(); } catch { show('Allow clipboard access, or paste with a long press.', false); } };
    input.after(row); row.append(input, ...(input.type === 'password' && id !== 'sSyncPass' ? [paste] : []), btn); row.after(msg);
    const show = (t, ok) => { msg.textContent = t; msg.className = 'keymsg ' + (ok ? 'ok' : ok === false ? 'bad' : ''); };
    if (input.value) show('Saved', true);
    btn.onclick = async () => {
      input.value = input.value.trim(); input.dispatchEvent(new Event('change'));     // saves through the normal settings binding
      if (!input.value) return show('Cleared');
      show('Checking…'); btn.disabled = true;
      try { const ok = await check(input.value); show(ok ? 'Saved and working' : 'Saved, but this key was rejected. Check it and try again.', ok); }
      catch { show('Saved, but I could not reach the service to check it.', false); }
      btn.disabled = false; Object.keys(modelCache).forEach(k => delete modelCache[k]);
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); btn.click(); } });
  }
  try { hud(); } catch {}
})();
