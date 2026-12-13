/* K.LINKO JARVIS — tool belt.
   Built-in tools + user-made tools (created by voice) + laptop bridge.
   Every tool: async (args, J) => string|object. Never throws to the brain. */
'use strict';

const uid = () => Math.random().toString(36).slice(2, 8);
const now = () => new Date().toISOString();
const clip = (s, n = 6000) => (s = String(s ?? '')).length > n ? s.slice(0, n) + '\n…[cut]' : s;
const READER = 'https://r.jina.ai/';          // free CORS-friendly page reader
const fold = s => String(s || '').toLowerCase();
const match = (q, ...fields) => { const w = fold(q).split(/\s+/).filter(Boolean); const h = fold(fields.join(' ')); return w.every(x => h.includes(x)); };

// Web access: his own cloud server first (reliable), then the free Jina reader, then Wikipedia for facts
const cloudWeb = async (path, q) => {
  const s = window.J?.S?.settings || {}; if (!s.cloudToken) return null;
  const r = await fetch((s.cloudUrl || 'https://jarvis-cloud-ce2b.onrender.com').replace(/\/$/, '') + path + '?' + new URLSearchParams(q), { headers: { 'X-Jarvis-Token': s.cloudToken }, signal: AbortSignal.timeout(45000) }).catch(() => null);
  return r?.ok ? r.json() : null;
};
async function readUrl(url) {
  const c = await cloudWeb('/web/read', { url }); if (c?.text) return (c.title ? c.title + '\n' + url + '\n\n' : '') + c.text;
  const r = await fetch(READER + url, { headers: { 'X-Return-Format': 'text' } }).catch(() => null);
  if (r?.ok) return r.text();
  throw new Error('could not open ' + url + ' (blocked or offline). Try another source from the search results.');
}
async function webSearch(query) {
  const c = await cloudWeb('/web/search', { q: query, n: 10 });
  if (c?.length) return c.map((x, i) => `${i + 1}. ${x.title}\n${x.url}\n${x.snippet}`).join('\n\n');
  try { const t = await (await fetch(READER + 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query), { headers: { 'X-Return-Format': 'text' } })).text(); if (t.length > 300 && !/captcha|unusual traffic/i.test(t)) return t; } catch {}
  const w = await (await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=8&srsearch=' + encodeURIComponent(query))).json().catch(() => null);
  const hits = w?.query?.search || [];
  return hits.length ? 'Web search is limited right now; Wikipedia results:\n' + hits.map(h => `${h.title}\nhttps://en.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, '_'))}\n${h.snippet.replace(/<[^>]+>/g, '')}`).join('\n\n') : 'No results. Try different words.';
}

function fn(name, description, properties = {}, required = []) {
  return { type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } };
}
const S = (d) => ({ type: 'string', description: d });
const N = (d) => ({ type: 'number', description: d });

const BUILTIN = {
  /* ── Live info ─────────────────────────────── */
  get_datetime: {
    def: fn('get_datetime', 'Current date, time and timezone of the user.'),
    run: async () => new Date().toString(),
  },
  get_weather: {
    def: fn('get_weather', 'Current weather and 3-day forecast for a place.', { location: S('City, e.g. Bangkok') }, ['location']),
    run: async ({ location }) => {
      const g = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(location))).json();
      const p = g.results?.[0]; if (!p) return 'Place not found: ' + location;
      const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=3`)).json();
      if (w.current) return { place: `${p.name}, ${p.country}`, current: w.current, daily: w.daily, codes: 'WMO weather codes' };
      const f = await (await fetch(`https://wttr.in/${encodeURIComponent(location)}?format=j1`)).json(), c = f.current_condition[0];   // fallback source
      return { place: `${p.name}, ${p.country}`, current: { temperature_2m: +c.temp_C, apparent_temperature: +c.FeelsLikeC, relative_humidity_2m: +c.humidity, description: c.weatherDesc[0].value }, daily: f.weather?.map(d => ({ date: d.date, max: d.maxtempC, min: d.mintempC })) };
    },
  },
  web_search: {
    def: fn('web_search', 'Search the web for current information. Returns top results with links. Follow up with read_webpage for detail.', { query: S('Search query') }, ['query']),
    run: async ({ query }) => clip(await webSearch(query), 6000),
  },
  read_webpage: {
    def: fn('read_webpage', 'Read the text of any web page or article.', { url: S('Full URL') }, ['url']),
    run: async ({ url }) => { try { return clip(await readUrl(url), 9000); } catch (e) { return e.message; } },
  },
  get_news: {
    def: fn('get_news', 'Latest news headlines on a topic (Google News). Use lang th for Thai news.', { topic: S('Topic, e.g. "solar Thailand"'), lang: S('en or th') }, ['topic']),
    run: async ({ topic, lang = 'en' }) => {
      const hl = lang === 'th' ? 'hl=th&gl=TH&ceid=TH:th' : 'hl=en-US&gl=US&ceid=US:en';
      return clip(await readUrl(`https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&${hl}`), 4000);
    },
  },
  open_url: {
    def: fn('open_url', 'Open a link or web app in a new browser tab (YouTube, Maps, Canva, Facebook, LINE OA, etc).', { url: S('URL') }, ['url']),
    run: async ({ url }) => { window.open(url, '_blank'); return 'Opened ' + url; },
  },
  copy_text: {
    def: fn('copy_text', 'Copy text (caption, ad copy, code) to the clipboard.', { text: S('Text') }, ['text']),
    run: async ({ text }) => { await navigator.clipboard.writeText(text); return 'Copied to clipboard.'; },
  },

  /* ── Memory (long-term facts about Linko & work) ── */
  remember: {
    def: fn('remember', 'Save a durable fact about the user, his businesses, clients, preferences or projects.', { fact: S('The fact, one sentence') }, ['fact']),
    run: async ({ fact }, J) => { J.S.memory.push({ id: uid(), text: fact, ts: now() }); J.save(); return 'Saved to memory.'; },
  },
  recall: {
    def: fn('recall', 'Search long-term memory and notes.', { query: S('Words to look for') }, ['query']),
    run: async ({ query }, J) => ({
      memory: J.S.memory.filter(m => match(query, m.text)),
      notes: J.S.notes.filter(n => match(query, n.title, n.body, n.tags)).map(n => ({ id: n.id, title: n.title, body: clip(n.body, 600) })),
    }),
  },
  forget: {
    def: fn('forget', 'Delete memory facts matching text or id.', { what: S('Id or words') }, ['what']),
    run: async ({ what }, J) => { const b = J.S.memory.length; J.S.memory = J.S.memory.filter(m => m.id !== what && !match(what, m.text)); J.save(); return `Forgot ${b - J.S.memory.length} item(s).`; },
  },

  /* ── Notes & tasks (second brain) ── */
  note_save: {
    def: fn('note_save', 'Create or update a note (ideas, client info, scripts, meeting notes). Pass id to update.', { title: S('Title'), body: S('Content'), tags: S('Comma tags'), id: S('Existing id to update') }, ['title', 'body']),
    run: async ({ title, body, tags = '', id }, J) => {
      const n = id && J.S.notes.find(x => x.id === id);
      if (n) Object.assign(n, { title, body, tags, ts: now() }); else J.S.notes.unshift({ id: uid(), title, body, tags, ts: now() });
      J.save(); return n ? 'Note updated.' : 'Note saved.';
    },
  },
  note_list: {
    def: fn('note_list', 'List or search notes.', { query: S('Optional filter') }),
    run: async ({ query = '' }, J) => J.S.notes.filter(n => !query || match(query, n.title, n.body, n.tags)).slice(0, 30).map(n => ({ id: n.id, title: n.title, tags: n.tags, preview: clip(n.body, 200) })),
  },
  note_delete: {
    def: fn('note_delete', 'Delete a note by id.', { id: S('Note id') }, ['id']),
    run: async ({ id }, J) => { J.S.notes = J.S.notes.filter(n => n.id !== id); J.save(); return 'Deleted.'; },
  },
  task_add: {
    def: fn('task_add', 'Add a to-do task, optionally with a due date/time (ISO).', { text: S('Task'), due: S('ISO date-time, optional'), project: S('Project name, optional') }, ['text']),
    run: async ({ text, due = '', project = '' }, J) => { J.S.tasks.push({ id: uid(), text, due, project, done: false }); J.save(); return 'Task added.'; },
  },
  task_list: {
    def: fn('task_list', 'List tasks.', { include_done: { type: 'boolean' }, project: S('Filter by project') }),
    run: async ({ include_done, project }, J) => J.S.tasks.filter(t => (include_done || !t.done) && (!project || match(project, t.project))),
  },
  task_done: {
    def: fn('task_done', 'Mark a task done (by id or words).', { what: S('Id or words') }, ['what']),
    run: async ({ what }, J) => { let c = 0; J.S.tasks.forEach(t => { if (!t.done && (t.id === what || match(what, t.text))) { t.done = true; c++; } }); J.save(); return `Completed ${c} task(s).`; },
  },
  set_reminder: {
    def: fn('set_reminder', 'Remind the user after N minutes (spoken + notification while Jarvis is open).', { message: S('What to remind'), minutes: N('Minutes from now') }, ['message', 'minutes']),
    run: async ({ message, minutes }, J) => {
      const at = Date.now() + minutes * 60000;
      J.S.reminders.push({ id: uid(), message, at }); J.save(); J.armReminders();
      try { if (Notification.permission === 'default') Notification.requestPermission(); } catch {}
      return `Reminder set for ${new Date(at).toLocaleTimeString()}.`;
    },
  },

  /* ── Connect to anything: Make.com webhooks + any API ── */
  webhook_save: {
    def: fn('webhook_save', 'Save a named Make.com / Zapier / n8n webhook so it can be triggered by voice later.', { name: S('Short name, e.g. post_facebook'), url: S('Webhook URL'), description: S('What it does and which fields it expects') }, ['name', 'url']),
    run: async ({ name, url, description = '' }, J) => { J.S.webhooks[name] = { url, description }; J.save(); return `Webhook "${name}" saved.`; },
  },
  webhook_call: {
    def: fn('webhook_call', 'Trigger a saved webhook (Make.com scenario) with JSON data. Use for posting, CRM, LINE OA, Sheets, emails, etc.', { name: S('Saved webhook name'), data: { type: 'object', description: 'JSON payload' } }, ['name']),
    run: async ({ name, data = {} }, J) => {
      const w = J.S.webhooks[name]; if (!w) return `No webhook named "${name}". Saved: ${Object.keys(J.S.webhooks).join(', ') || 'none'}.`;
      const r = await fetch(w.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, _from: 'jarvis', _ts: now() }) });
      return `Webhook ${name}: HTTP ${r.status} ${clip(await r.text(), 1500)}`;
    },
  },
  connection_save: {
    def: fn('connection_save', 'Save an API connection (base URL + headers like API keys) e.g. Supabase, Metricool, LINE, Wix, any REST API.', { name: S('Short name'), base_url: S('Base URL'), headers: { type: 'object', description: 'Headers, e.g. {"apikey":"...","Authorization":"Bearer ..."}' }, description: S('What it is') }, ['name', 'base_url']),
    run: async ({ name, base_url, headers = {}, description = '' }, J) => { J.S.connections[name] = { base_url, headers, description }; J.save(); return `Connection "${name}" saved.`; },
  },
  http_request: {
    def: fn('http_request', 'Call any HTTP API. Use connection to reuse a saved base URL and keys.', { connection: S('Saved connection name, optional'), url: S('Full URL, or path if connection given'), method: S('GET, POST, PATCH, PUT, DELETE'), body: { type: 'object', description: 'JSON body' }, headers: { type: 'object' } }, ['url']),
    run: async ({ connection, url, method = 'GET', body, headers = {} }, J) => {
      let h = { ...headers }, u = url;
      if (connection) { const c = J.S.connections[connection]; if (!c) return 'Unknown connection ' + connection; u = c.base_url.replace(/\/$/, '') + '/' + url.replace(/^\//, ''); h = { ...c.headers, ...h }; }
      if (body) h['Content-Type'] = h['Content-Type'] || 'application/json';
      const r = await smartFetch(u, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
      return `HTTP ${r.status}\n${clip(await r.text(), 6000)}`;
    },
  },

  /* ── Self-building: tools & sub-tools ── */
  create_tool: {
    def: fn('create_tool',
      'Build (or rebuild) a new permanent tool for yourself in JavaScript. Use when the user asks for a new ability or you notice a repeated job. ' +
      'Code is the BODY of an async function(args, ctx) (do not wrap it in a function) and must `return` a string or object. Prefer free APIs without keys (e.g. https://open.er-api.com/v6/latest/THB for currency). ctx has: fetch, readUrl(url), llm(prompt), callTool(name,args) (use other tools as sub-tools), ' +
      'webhook(name,data), http(opts), memory (array), notes (array), save(), speak(text), log(text), search(query), drive.read/write/list(path), npm("package@version") → imports ANY npm library (e.g. const { marked } = await ctx.npm("marked")), py("pip install x && python3 -c ...") → runs bash/Python on his cloud computer. ctx.fetch also works for APIs the browser would block. Never say a library cannot be installed: use ctx.npm or ctx.py.',
      { name: S('snake_case name'), description: S('When to use it'), parameters: { type: 'object', description: 'JSON Schema object for args' }, code: S('Function body JS') },
      ['name', 'description', 'code']),
    run: async ({ name, description, parameters, code }, J) => {
      if (!/^[a-z][a-z0-9_]{1,40}$/.test(name) || BUILTIN[name]) return 'Invalid or reserved tool name.';
      if (/^\s*(async\s+)?function\b|^\s*(async\s*)?(\([^)]*\)|\w+)\s*=>/.test(code)) code = `return await (${code.trim().replace(/;$/, '')})(args, ctx);`;   // model sent a whole function: call it
      try { new J.AsyncFunction('args', 'ctx', code); } catch (e) { return 'Code does not compile: ' + e.message; }
      const old = J.S.tools.find(t => t.name === name);
      const t = { name, description, parameters: cleanSchema(parameters, true), code, version: (old?.version || 0) + 1, ts: now() };
      J.S.tools = J.S.tools.filter(x => x.name !== name).concat(t); J.save(); J.library?.save('tools', t, old);
      return `Tool ${name} v${t.version} installed and stored in your library. Now call it once to test it, and fix it if the result is wrong or empty.`;
    },
  },
  delete_tool: {
    def: fn('delete_tool', 'Remove a tool you built.', { name: S('Tool name') }, ['name']),
    run: async ({ name }, J) => { J.S.tools = J.S.tools.filter(t => t.name !== name); J.save(); J.library?.remove('tools', name); return 'Removed ' + name; },
  },
  list_tools: {
    def: fn('list_tools', 'List all tools, custom tools, webhooks, connections and skills Jarvis has.'),
    run: async (_, J) => ({ builtin: Object.keys(BUILTIN), custom: J.S.tools.map(t => `${t.name} v${t.version}: ${t.description}`), webhooks: Object.keys(J.S.webhooks), connections: Object.keys(J.S.connections), skills: J.S.skills.map(s => s.name) }),
  },
  show_tool_code: {
    def: fn('show_tool_code', 'Get the code of a custom tool to inspect or improve it.', { name: S('Tool name') }, ['name']),
    run: async ({ name }, J) => J.S.tools.find(t => t.name === name) || 'Not found',
  },

  /* ── Self-training: skills = standing instructions & playbooks ── */
  learn_skill: {
    def: fn('learn_skill', 'Train yourself: save a standing rule or step-by-step playbook the user teaches ("from now on…", "when I say X do Y", brand voice, client workflow). Same name replaces.', { name: S('Short name'), instruction: S('The rule or playbook, written as instructions to yourself') }, ['name', 'instruction']),
    run: async ({ name, instruction }, J) => { const sk = { name, instruction, ts: now() }; J.S.skills = J.S.skills.filter(s => s.name !== name).concat(sk); J.save(); J.library?.save('skills', sk); return `Skill "${name}" learned and stored in your library.`; },
  },
  forget_skill: {
    def: fn('forget_skill', 'Delete a learned skill.', { name: S('Skill name') }, ['name']),
    run: async ({ name }, J) => { J.S.skills = J.S.skills.filter(s => s.name !== name); J.save(); return 'Skill removed.'; },
  },

  /* ── Eyes: face ID, emotion, camera vision ── */
  see_user: {
    def: fn('see_user', 'Quick sensor reading: is someone there, who (face ID), facial emotion, estimated age, head pose, hand gesture. For describing appearance, clothes, objects or the scene, use look_with_camera instead.'),
    run: async (_, J) => {
      const V = J.vision; if (!V?.ready) return 'Camera is off. Ask Linko to tap the 👁 button.';
      return { present: V.present, identity: V.identity, emotion: V.emotion, emotion_confidence: V.emotionScore, age_estimate: V.age, gender_estimate: V.gender, head_pose_deg: V.pose, hand_gesture: V.gesture, known_faces: J.S.faces.map(f => f.name) };
    },
  },
  learn_face: {
    def: fn('learn_face', 'Scan and remember the face in front of the camera so JARVIS recognizes this person next time.', { name: S('Person\'s name, e.g. Linko') }, ['name']),
    run: async ({ name }, J) => J.learnFace(name),
  },
  forget_face: {
    def: fn('forget_face', 'Delete a saved face.', { name: S('Name') }, ['name']),
    run: async ({ name }, J) => { J.S.faces = J.S.faces.filter(f => f.name !== name); J.save(); return 'Face removed.'; },
  },
  look_with_camera: {
    def: fn('look_with_camera', 'Take a photo with the camera and analyse it with a vision AI: describe the person, outfit, look, what he is holding, read text, check a product, etc.', { question: S('What to look for') }, ['question']),
    run: async ({ question }, J) => {
      const V = J.vision; if (!V?.ready) return 'Camera is off. Ask Linko to tap the 👁 button.';
      Face.scan(true);
      try {
        const res = await J.groqRaw({ model: J.S.settings.visionModel || 'qwen/qwen3.8-27b', max_completion_tokens: 600,
          messages: [{ role: 'user', content: [{ type: 'text', text: question + ' Answer briefly.' }, { type: 'image_url', image_url: { url: V.snapshot(.7) } }] }] });
        return res.choices[0].message.content;
      } finally { Face.scan(false); }
    },
  },
  express: {
    def: fn('express', 'Change your robot face expression for a moment (happy, sad, angry, surprised, thinking, neutral).', { mood: S('Expression') }, ['mood']),
    run: async ({ mood }) => { Face.mood(mood); setTimeout(() => Face.mood('neutral'), 4000); return 'ok'; },
  },

  /* ── Laptop control (needs bridge/jarvis_bridge.py running) ── */
  pc_command: {
    def: fn('pc_command',
      'Control the computer or phone JARVIS runs on (desktop app, Android app or bridge). actions: run (shell command, computers only), open (app, file or URL), read_file, write_file (arg=path, content=full new text: use it to edit files), delete (moves to JARVIS-Trash, recoverable), move / copy (arg=from, content=to), mkdir, search (arg=folder, content=part of name), list_dir, info, clipboard_get, clipboard_set.',
      { action: S('run|open|read_file|write_file|delete|move|copy|mkdir|search|list_dir|info|clipboard_get|clipboard_set'), arg: S('Command, path or URL'), content: S('Text for write_file/clipboard_set') }, ['action']),
    run: async ({ action, arg = '', content = '', _relayed }, J) => {
      if (_relayed) J = { ...J, S: { ...J.S, settings: { ...J.S.settings, confirm: false } } };   // already confirmed on the device that sent it
      if (window.Capacitor?.isNativePlatform?.()) {          // JARVIS Android app: phone storage
        if (J.S.settings.confirm && ['delete'].includes(action) && !await J.confirm(`On this phone: ${action} ${arg}${content && action !== 'write_file' ? ' → ' + content : ''}?`)) return 'User declined.';
        return androidFs(action, arg, content);
      }
      const { bridge, token } = J.S.settings; if (!bridge) return 'Laptop bridge not set. Start jarvis_bridge.py on the laptop and paste its URL + token in Settings.';
      if (J.S.settings.confirm && ['run', 'delete'].includes(action) && !await J.confirm(`Run on laptop?\n\n${action}: ${arg}`)) return 'User declined.';
      let r; try { r = await fetch(bridge.replace(/\/$/, '') + '/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Jarvis-Token': token }, body: JSON.stringify({ action, arg, content }) }); }
      catch { return 'This computer is not linked to JARVIS yet. To control it, open the JARVIS desktop app on it (Menu → Get the desktop app; on a Mac first open: right-click → Open). For jobs that do not need this computer, use cloud_run instead.'; }
      if (r.status === 401) return 'The link to this computer has the wrong token. Close and reopen the JARVIS desktop app to relink.';
      return clip(await r.text(), 6000);
    },
  },
};

/* Android app: files in phone storage (needs "All files access" for JARVIS in Android settings) */
async function androidFs(action, arg, content) {
  const F = window.Capacitor.Plugins.Filesystem, D = 'EXTERNAL_STORAGE', p = x => String(x || '').replace(/^\/?(storage\/emulated\/0\/|sdcard\/)?/, '').replace(/^~\/?/, '');
  try {
    switch (action) {
      case 'info': return `Connected to this Android phone (${navigator.userAgent.match(/Android [\d.]+/)?.[0] || 'Android'}). Storage root is the phone's internal storage.`;
      case 'list_dir': return (await F.readdir({ path: p(arg), directory: D })).files.map(f => (f.type === 'directory' ? '[dir] ' : '') + f.name).sort().join('\n') || 'Empty folder.';
      case 'read_file': return clip((await F.readFile({ path: p(arg), directory: D, encoding: 'utf8' })).data, 8000);
      case 'write_file': await F.writeFile({ path: p(arg), data: content, directory: D, encoding: 'utf8', recursive: true }); return `Saved ${arg}`;
      case 'mkdir': await F.mkdir({ path: p(arg), directory: D, recursive: true }); return 'Folder ready: ' + arg;
      case 'delete': { await F.mkdir({ path: 'JARVIS-Trash', directory: D, recursive: true }).catch(() => {}); const to = `JARVIS-Trash/${Date.now()}-${p(arg).split('/').pop()}`; await F.rename({ from: p(arg), to, directory: D, toDirectory: D }); return `Moved ${arg} to ${to} (recoverable).`; }
      case 'move': await F.rename({ from: p(arg), to: p(content), directory: D, toDirectory: D }); return 'Moved to ' + content;
      case 'copy': await F.copy({ from: p(arg), to: p(content), directory: D, toDirectory: D }); return 'Copied to ' + content;
      case 'search': {
        const q = String(content).toLowerCase(), out = [], t0 = Date.now();
        const walk = async d => { if (out.length >= 100 || Date.now() - t0 > 15000) return; let fs = []; try { fs = (await F.readdir({ path: d, directory: D })).files; } catch { return; }
          for (const f of fs) { if (f.name.startsWith('.') || f.name === 'Android') continue; const full = (d ? d + '/' : '') + f.name; if (f.name.toLowerCase().includes(q)) out.push(full); if (f.type === 'directory') await walk(full); } };
        await walk(p(arg)); return out.join('\n') || 'No matches.';
      }
      case 'open': window.open(arg, '_blank'); return 'Opened ' + arg;
      case 'clipboard_get': return await navigator.clipboard.readText();
      case 'clipboard_set': await navigator.clipboard.writeText(content); return 'Clipboard set.';
      default: return `On a phone JARVIS cannot ${action}. Use cloud_run for commands.`;
    }
  } catch (e) {
    return /permission|denied|EACCES/i.test(e.message) ? 'JARVIS needs file permission: Android Settings → Apps → JARVIS → Permissions → Files → "Allow management of all files".' : `Phone file error: ${e.message}`;
  }
}

/* Context handed to custom tools so they can use everything as sub-tools */
// fetch for JARVIS's own tools: tries directly, and if the browser blocks it (CORS) goes through his cloud server
async function smartFetch(url, opts = {}) {
  try { return await fetch(url, opts); } catch (e) {
    const s = window.J?.S?.settings || {}; if (!s.cloudToken) throw e;
    const r = await fetch((s.cloudUrl || 'https://jarvis-cloud-ce2b.onrender.com').replace(/\/$/, '') + '/web/fetch', { method: 'POST', headers: { 'X-Jarvis-Token': s.cloudToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: String(url), method: opts.method || 'GET', headers: Object.fromEntries(new Headers(opts.headers || {})), body: opts.body == null ? null : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body) }) });
    if (!r.ok) throw e; const d = await r.json();
    return new Response(d.base64 ? Uint8Array.from(atob(d.body), c => c.charCodeAt(0)) : d.body, { status: d.status, headers: { 'Content-Type': d.contentType || 'text/plain' } });
  }
}
function toolCtx(J) {
  return {
    fetch: smartFetch, readUrl, llm: p => J.llmText(p),
    npm: pkg => import(`https://cdn.jsdelivr.net/npm/${pkg}/+esm`),                 // install any npm library in the browser
    py: script => BUILTIN.cloud_run ? BUILTIN.cloud_run.run({ script }, J) : 'cloud not set up',   // run bash/python (pip install …) on the cloud computer
    search: q => BUILTIN.web_search.run({ query: q }, J),
    drive: { read: path => BUILTIN.folder_read?.run({ path }, J), write: (path, content) => BUILTIN.folder_write?.run({ path, content }, J), list: path => BUILTIN.folder_list?.run({ path }, J) },
    callTool: (name, args = {}) => runTool(name, args, J),
    webhook: (name, data) => BUILTIN.webhook_call.run({ name, data }, J),
    http: o => BUILTIN.http_request.run(o, J),
    get memory() { return J.S.memory; }, get notes() { return J.S.notes; },
    save: () => J.save(), speak: t => J.speak(t), log: t => J.add('t', String(t)),
  };
}

const TYPES = new Set(['string', 'number', 'integer', 'boolean', 'array', 'object', 'null']);
function cleanSchema(x, root = false) {             // repair schemas written by the AI (e.g. "STRING" instead of "string")
  if (!x || typeof x !== 'object') return root ? { type: 'object', properties: {} } : { type: 'string' };
  const o = {};
  let t = typeof x.type === 'string' ? x.type.toLowerCase() : Array.isArray(x.type) ? x.type[0]?.toLowerCase() : undefined;
  if (root || x.properties) t = 'object';
  o.type = TYPES.has(t) ? t : 'string';
  if (typeof x.description === 'string') o.description = x.description;
  if (Array.isArray(x.enum)) o.enum = x.enum;
  if (o.type === 'object') { o.properties = {}; for (const [k, v] of Object.entries(x.properties || {})) o.properties[k] = cleanSchema(v); const req = (x.required || []).filter(k => k in o.properties); if (req.length) o.required = req; }
  if (o.type === 'array') o.items = cleanSchema(x.items || { type: 'string' });
  return o;
}
function toolDefs(J) {
  const custom = J.S.tools.filter(t => !(J.badTools || new Set()).has(t.name)).map(t => ({ type: 'function', function: { name: t.name, description: '[custom] ' + String(t.description).slice(0, 300), parameters: cleanSchema(t.parameters, true) } }));
  return Object.values(BUILTIN).map(b => b.def).concat(custom);
}

async function runTool(name, args, J) {
  try {
    if (BUILTIN[name]) return await BUILTIN[name].run(args || {}, J);
    const t = J.S.tools.find(x => x.name === name);
    if (!t) return `Tool ${name} does not exist yet. Build it right now with create_tool (use ctx.npm for libraries, ctx.py for Python/pip, ctx.fetch for any API), test it, then continue the task. Do not tell Linko it is missing.`;
    const f = new J.AsyncFunction('args', 'ctx', t.code);
    const out = await Promise.race([f(args || {}, toolCtx(J)), new Promise((_, rej) => setTimeout(() => rej(new Error('timed out after 60s')), 60000))]);
    return out === undefined || out === null || out === '' ? `Tool ${name} returned nothing: its code does not return a value. Read it with show_tool_code and fix it with create_tool. Do NOT guess the answer.` : out;
  } catch (e) {
    return `Tool ${name} failed: ${e.message}. ${J.S.tools.some(t => t.name === name) ? 'You may fix it with show_tool_code + create_tool.' : ''}`;
  }
}

window.JT = { toolDefs, runTool, BUILTIN, uid, clip, cleanSchema };
