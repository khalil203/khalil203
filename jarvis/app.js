/* K.LINKO JARVIS — core: brain (Groq), agent loop, voice, UI. */
'use strict';
const $ = s => document.querySelector(s);
const GROQ = 'https://api.groq.com/openai/v1';
const KEY = 'klinko.jarvis.v1';
const FALLBACK_MODEL = 'llama-3.3-70b-versatile';

const DEFAULT = {
  settings: { key: '', model: 'openai/gpt-oss-120b', modelCustom: '', lang: '', wake: false, confirm: true, voice: '', rate: 1.05, bridge: 'http://127.0.0.1:8765', token: '' },
  memory: [], notes: [], tasks: [], reminders: [], skills: [], tools: [], webhooks: {}, connections: {}, history: [],
};

const J = {
  S: (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s ? { ...DEFAULT, ...s, settings: { ...DEFAULT.settings, ...s.settings } } : structuredClone(DEFAULT); } catch { return structuredClone(DEFAULT); } })(),
  AsyncFunction: Object.getPrototypeOf(async function () {}).constructor,
  save() { localStorage.setItem(KEY, JSON.stringify(J.S)); if ($('#brain').classList.contains('open')) renderBrain(); },
};
window.J = J;

/* ── UI helpers ─────────────────────────────── */
const log = $('#log');
J.add = (who, text) => {
  const d = document.createElement('div'); d.className = 'm ' + who;
  d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
};
const status = (t, mode) => { $('#status').textContent = t; if (mode) $('#orb').className = 'orb ' + mode; };
J.confirm = msg => Promise.resolve(window.confirm(msg));

/* ── Brain ──────────────────────────────────── */
function systemPrompt() {
  const S = J.S;
  return [
    `You are JARVIS, the personal AI operating system of Linko (K. LINKO): a Tunisian living in Thailand, freelance digital marketer, influencer and event organizer who builds his own tools and runs several business projects.`,
    `You are his main brain: you organise his work, create content, run automations, control his laptop and build new tools for yourself.`,
    `Style: calm, sharp, loyal, a little witty, like Tony Stark's JARVIS. Call him "Sir" sometimes. Replies are SPOKEN aloud: keep them short (1-3 sentences) unless he asks for a long text like a caption, script or plan. No markdown tables or emojis in spoken replies.`,
    `Language: reply in the language he speaks (Thai → Thai, English → English). For Thai customers write natural Thai marketing copy.`,
    `Act, don't ask: use tools whenever they help. Chain tools when needed. Never invent results of tools.`,
    `Self-improvement: when he asks for a new ability, or a job repeats, build it with create_tool (it can call other tools as sub-tools via ctx.callTool). If a custom tool fails, read its code and fix it. When he teaches a rule or workflow ("from now on", "always", "when I say"), save it with learn_skill. Save durable facts about him, clients and projects with remember.`,
    `To connect to an outside service: prefer a saved Make.com webhook (webhook_call); else http_request with a saved connection; else explain what URL/key he must give you once.`,
    `Now: ${new Date().toString()}`,
    S.skills.length ? `\n# Learned skills (follow these)\n${S.skills.map(s => `- ${s.name}: ${s.instruction}`).join('\n')}` : '',
    S.memory.length ? `\n# Memory\n${S.memory.slice(-80).map(m => `- ${m.text}`).join('\n')}` : '',
    Object.keys(S.webhooks).length ? `\n# Webhooks\n${Object.entries(S.webhooks).map(([k, v]) => `- ${k}: ${v.description}`).join('\n')}` : '',
    Object.keys(S.connections).length ? `\n# Connections\n${Object.entries(S.connections).map(([k, v]) => `- ${k}: ${v.description} (${v.base_url})`).join('\n')}` : '',
    S.tasks.some(t => !t.done) ? `\n# Open tasks\n${S.tasks.filter(t => !t.done).slice(0, 20).map(t => `- [${t.id}] ${t.text}${t.due ? ' (due ' + t.due + ')' : ''}`).join('\n')}` : '',
  ].join('\n');
}

const model = () => J.S.settings.modelCustom.trim() || J.S.settings.model;

async function groq(body, retry = true) {
  const r = await fetch(GROQ + '/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + J.S.settings.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (r.ok) return r.json();
  const err = await r.text();
  if (retry && r.status === 400 && /tool_use_failed|failed_generation/.test(err)) return groq(body, false);         // malformed tool call: one retry
  if (retry && (r.status === 404 || /model_not_found|decommissioned/.test(err)) && body.model !== FALLBACK_MODEL) return groq({ ...body, model: FALLBACK_MODEL }, false);
  if (r.status === 429 && retry) { await new Promise(s => setTimeout(s, 4000)); return groq(body, false); }
  throw new Error(`Groq ${r.status}: ${err.slice(0, 300)}`);
}

J.llmText = async prompt => (await groq({ model: model(), messages: [{ role: 'user', content: prompt }], temperature: 0.4 })).choices[0].message.content || '';

let busy = false;
async function ask(text) {
  if (!J.S.settings.key) { J.add('e', 'Add your free Groq API key in ⚙ Settings first.'); openDrawer('settings'); return; }
  busy = true; status('Thinking…', 'thinking');
  J.S.history.push({ role: 'user', content: text });
  const msgs = [{ role: 'system', content: systemPrompt() }, ...J.S.history.slice(-24)];
  try {
    for (let step = 0; step < 8; step++) {
      const res = await groq({ model: model(), messages: msgs, tools: JT.toolDefs(J), tool_choice: 'auto', temperature: 0.5, max_completion_tokens: 2048 });
      const m = res.choices[0].message;
      if (!m.tool_calls?.length) {
        const reply = (m.content || '').trim() || 'Done, Sir.';
        J.S.history.push({ role: 'assistant', content: reply }); J.S.history = J.S.history.slice(-40); J.save();
        J.add('a', reply); await J.speak(reply); return;
      }
      msgs.push({ role: 'assistant', content: m.content || '', tool_calls: m.tool_calls });
      for (const c of m.tool_calls) {
        let args = {}; try { args = JSON.parse(c.function.arguments || '{}'); } catch {}
        J.add('t', `⚙ ${c.function.name}(${JT.clip(JSON.stringify(args), 140)})`);
        status('Using ' + c.function.name + '…', 'thinking');
        const out = await JT.runTool(c.function.name, args, J);
        msgs.push({ role: 'tool', tool_call_id: c.id, content: JT.clip(typeof out === 'string' ? out : JSON.stringify(out), 8000) });
      }
    }
    J.add('a', 'I hit my step limit on that one, Sir. Tell me how to continue.');
  } catch (e) { J.add('e', e.message); status('Error — check settings', 'idle'); }
  finally { busy = false; if (!convo) status('Tap the core to talk', 'idle'); J.save(); }
}

/* ── Voice out ──────────────────────────────── */
let voices = [];
function loadVoices() {
  voices = speechSynthesis.getVoices();
  const sel = $('#sVoice'); sel.innerHTML = '<option value="">Auto</option>' + voices.map(v => `<option value="${v.name}">${v.name} (${v.lang})</option>`).join('');
  sel.value = J.S.settings.voice;
}
if ('speechSynthesis' in window) { speechSynthesis.onvoiceschanged = loadVoices; loadVoices(); }

J.speak = text => new Promise(done => {
  if (!('speechSynthesis' in window)) return done();
  const clean = String(text).replace(/https?:\/\/\S+/g, 'link').replace(/[*_#`>|]/g, '').slice(0, 1200);
  const u = new SpeechSynthesisUtterance(clean);
  const thai = /[฀-๿]/.test(clean);
  const pick = thai ? voices.find(v => v.lang.startsWith('th'))
    : voices.find(v => v.name === J.S.settings.voice) || voices.find(v => /en-GB/.test(v.lang) && /male|daniel|arthur|george|ryan/i.test(v.name)) || voices.find(v => /en-GB/.test(v.lang));
  if (pick) { u.voice = pick; u.lang = pick.lang; } else if (thai) u.lang = 'th-TH';
  u.rate = +J.S.settings.rate || 1; u.onend = u.onerror = () => done();
  speechSynthesis.cancel(); status('Speaking…', 'speaking'); speechSynthesis.speak(u);
});

/* ── Voice in: mic → silence detection → Groq Whisper (Thai + English) ── */
let convo = false, stream, ctx, analyser;
async function listenOnce() {
  stream = stream || await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  ctx = ctx || new AudioContext(); if (ctx.state === 'suspended') await ctx.resume();
  if (!analyser) { analyser = ctx.createAnalyser(); analyser.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(analyser); }
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {}); const chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const buf = new Float32Array(analyser.fftSize);
  status(J.S.settings.wake ? 'Listening for "Jarvis"…' : 'Listening…', 'listening');
  rec.start(250);
  let heard = false, lastLoud = Date.now(); const t0 = Date.now();
  await new Promise(res => {
    const tick = () => {
      if (!convo) return res();
      analyser.getFloatTimeDomainData(buf); const rms = Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length);
      if (rms > 0.02) { heard = true; lastLoud = Date.now(); }
      const quiet = Date.now() - lastLoud;
      if ((heard && quiet > 1300) || Date.now() - t0 > 30000 || (!heard && Date.now() - t0 > 12000)) return res();
      requestAnimationFrame(tick);
    };
    tick();
  });
  await new Promise(r => { rec.onstop = r; rec.stop(); });
  if (!heard || !convo) return '';
  status('Transcribing…', 'thinking');
  const fd = new FormData();
  fd.append('file', new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), rec.mimeType.includes('mp4') ? 'a.mp4' : 'a.webm');
  fd.append('model', 'whisper-large-v3-turbo'); fd.append('response_format', 'json');
  if (J.S.settings.lang) fd.append('language', J.S.settings.lang);
  const r = await fetch(GROQ + '/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + J.S.settings.key }, body: fd });
  if (!r.ok) throw new Error('Whisper ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return ((await r.json()).text || '').trim();
}

async function conversation() {
  while (convo) {
    try {
      let t = await listenOnce();
      if (!t || /^(thank you\.?|you|\.)$/i.test(t)) continue;                 // Whisper silence artefacts
      if (J.S.settings.wake) { if (!/jarvis|จาร์วิส|จาวิส/i.test(t)) continue; t = t.replace(/^\W*(hey\s+)?jarvis[,!.]?\s*/i, '') || 'Yes?'; }
      if (/^(stop|goodbye|bye|sleep|that'?s all)[.!]?$/i.test(t)) { convo = false; J.speak('Standing by, Sir.'); break; }
      J.add('u', t); await ask(t);
    } catch (e) { J.add('e', e.message); convo = false; }
  }
  status('Tap the core to talk', 'idle');
}

$('#orb').onclick = () => {
  if (!J.S.settings.key) { J.add('e', 'Add your free Groq API key in ⚙ Settings first.'); return openDrawer('settings'); }
  speechSynthesis.cancel();
  convo = !convo;
  if (convo) { if (!busy) conversation(); } else status('Tap the core to talk', 'idle');
};
$('#chat').onsubmit = e => { e.preventDefault(); const t = $('#msg').value.trim(); if (!t || busy) return; $('#msg').value = ''; J.add('u', t); ask(t); };

/* ── Reminders ──────────────────────────────── */
const armed = new Set();
J.armReminders = () => J.S.reminders.forEach(r => {
  if (armed.has(r.id)) return; armed.add(r.id);
  setTimeout(() => {
    J.add('a', '⏰ ' + r.message); J.speak('Reminder, Sir: ' + r.message);
    try { new Notification('JARVIS', { body: r.message, icon: 'icon.svg' }); } catch {}
    J.S.reminders = J.S.reminders.filter(x => x.id !== r.id); J.save();
  }, Math.max(0, r.at - Date.now()));
});

/* ── Drawers: settings & brain ──────────────── */
function openDrawer(id) { document.querySelectorAll('.drawer').forEach(d => d.classList.toggle('open', d.id === id)); if (id === 'brain') renderBrain(); }
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.drawer').classList.remove('open'));
$('#btnSettings').onclick = () => openDrawer('settings');
$('#btnBrain').onclick = () => openDrawer('brain');

const binds = { sKey: 'key', sModel: 'model', sModelCustom: 'modelCustom', sLang: 'lang', sWake: 'wake', sConfirm: 'confirm', sVoice: 'voice', sRate: 'rate', sBridge: 'bridge', sToken: 'token' };
for (const [id, k] of Object.entries(binds)) {
  const el = $('#' + id); if (el.type === 'checkbox') el.checked = !!J.S.settings[k]; else el.value = J.S.settings[k] ?? '';
  el.onchange = () => { J.S.settings[k] = el.type === 'checkbox' ? el.checked : el.value.trim(); J.save(); if (k === 'key') loadModels(); };
}
async function loadModels() {
  if (!J.S.settings.key) return;
  try {
    const r = await fetch(GROQ + '/models', { headers: { Authorization: 'Bearer ' + J.S.settings.key } }); if (!r.ok) return;
    const sel = $('#sModel'), have = new Set([...sel.options].map(o => o.value));
    (await r.json()).data.filter(m => !/whisper|tts|guard|orpheus|playai/i.test(m.id) && !have.has(m.id)).forEach(m => sel.add(new Option(m.id, m.id)));
    sel.value = J.S.settings.model;
  } catch {}
}
$('#btnTestBridge').onclick = async () => J.add('t', String(await JT.runTool('pc_command', { action: 'info' }, J)));
$('#btnExport').onclick = () => {
  const data = { ...J.S, settings: { ...J.S.settings, key: '', token: '' } };
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: `jarvis-brain-${new Date().toISOString().slice(0, 10)}.json` }); a.click();
};
$('#fImport').onchange = async e => {
  try { const d = JSON.parse(await e.target.files[0].text()); const keep = J.S.settings; J.S = { ...DEFAULT, ...d, settings: { ...DEFAULT.settings, ...d.settings, key: keep.key, token: keep.token } }; J.save(); J.add('t', 'Brain imported.'); }
  catch (err) { J.add('e', 'Import failed: ' + err.message); }
};
$('#btnClear').onclick = () => { J.S.history = []; J.save(); log.innerHTML = ''; };

let tab = 'memory';
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b)); renderBrain(); });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function renderBrain() {
  const S = J.S, row = (title, body, del, pre) => `<div class="item"><button class="del" data-del="${esc(del)}">✕</button><b>${esc(title)}</b> ${esc(body)}${pre ? `<pre>${esc(pre)}</pre>` : ''}</div>`;
  const views = {
    memory: S.memory.map(m => row('', m.text, 'memory:' + m.id)),
    skills: S.skills.map(s => row(s.name, '', 'skills:' + s.name, s.instruction)),
    tools: S.tools.map(t => row(`${t.name} v${t.version}`, t.description, 'tools:' + t.name, t.code)),
    links: [...Object.entries(S.webhooks).map(([k, v]) => row('⚡ ' + k, v.description, 'webhooks:' + k)), ...Object.entries(S.connections).map(([k, v]) => row('🔌 ' + k, `${v.description} ${v.base_url}`, 'connections:' + k))],
    notes: S.notes.map(n => row(n.title, n.tags, 'notes:' + n.id, n.body)),
    tasks: S.tasks.map(t => row(t.done ? '✓' : '○', `${t.text}${t.due ? ' — ' + t.due : ''}`, 'tasks:' + t.id)),
  };
  const hint = { memory: 'Say "remember that…"', skills: 'Say "from now on, always…"', tools: 'Say "build a tool that…"', links: 'Say "save my Make webhook …"', notes: 'Say "take a note…"', tasks: 'Say "add a task…"' };
  $('#brainBody').innerHTML = views[tab].join('') || `<p class="empty">Empty. ${hint[tab]}</p>`;
  $('#brainBody').querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    const [k, id] = b.dataset.del.split(/:(.*)/s);
    if (Array.isArray(S[k])) S[k] = S[k].filter(x => (x.id ?? x.name) !== id); else delete S[k][id];
    J.save(); renderBrain();
  });
}

/* ── Boot ───────────────────────────────────── */
J.S.history.slice(-10).forEach(m => J.add(m.role === 'user' ? 'u' : 'a', m.content));
J.armReminders(); loadModels();
if (!J.S.settings.key) J.add('a', 'Good day, Sir. JARVIS online. Open ⚙ Settings and paste your free Groq key (console.groq.com → API Keys), then tap the core and speak — Thai or English.');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
