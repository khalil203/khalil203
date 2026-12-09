/* K.LINKO JARVIS — core: real-time voice loop, streaming brain (Groq), vision & hand control, UI. */
'use strict';
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const GROQ = 'https://api.groq.com/openai/v1';
const KEY = 'klinko.jarvis.v1';
const FALLBACKS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
let available = null;   // model ids from the key, filled by loadModels
const today = () => new Date().toDateString();
const dayOut = () => { try { const d = JSON.parse(localStorage.getItem('jarvis.dayout') || '{}'); return d.day === today() ? d : { day: today(), m: [] }; } catch { return { day: today(), m: [] }; } };
const markOut = m => { const d = dayOut(); if (!d.m.includes(m)) d.m.push(m); localStorage.setItem('jarvis.dayout', JSON.stringify(d)); };
const nextModel = m => FALLBACKS.find(x => x !== m && (!available || available.has(x)) && !dayOut().m.includes(x));

const DEFAULT = {
  settings: { key: '', model: 'openai/gpt-oss-120b', modelCustom: '', visionModel: '', lang: '', wake: false, confirm: true, voice: '', rate: 1.05,
              city: 'Bangkok', provider: 'auto', cerebrasKey: '', openrouterKey: '', mistralKey: '', builtinModel: 'off', syncPass: '', hfToken: '', cloudUrl: '', cloudToken: '', localAI: false, localUrl: '', openaiKey: '', anthropicKey: '', geminiKey: '', ghToken: '', ghRepo: 'khalil203/khalil203', voiceEngine: 'device', orpheusVoice: 'daniel', hd: false, hdVoice: 'bm_george', barge: true, vision: true, hands: true, bridge: 'http://127.0.0.1:8765', token: '' },
  memory: [], notes: [], tasks: [], reminders: [], skills: [], skillLib: [], tools: [], dependencies: [], faces: [], webhooks: {}, connections: {}, history: [],
};
const J = {
  S: (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s ? { ...structuredClone(DEFAULT), ...s, settings: { ...DEFAULT.settings, ...s.settings } } : structuredClone(DEFAULT); } catch { return structuredClone(DEFAULT); } })(),
  AsyncFunction: Object.getPrototypeOf(async function () {}).constructor,
  save() { J.S.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(J.S)); J.onSaved?.(); if ($('#brain').classList.contains('open')) renderBrain(); try { hud(); } catch {} },
};
window.J = J;
// keep every open JARVIS tab in step, so an older tab can never wipe newer settings
addEventListener('storage', e => {
  if (e.key !== KEY || !e.newValue) return;
  try { const n = JSON.parse(e.newValue); J.S = { ...J.S, ...n, settings: { ...J.S.settings, ...n.settings } }; } catch {}
});

/* ── UI ─────────────────────────────────────── */
const logEl = $('#log');
const DIR = /\[[a-z][a-z ]{1,22}\]\s*/gi;   // voice directions like [warm] are for the voice only, never shown
J.add = (who, text) => { logEl.querySelector('.empty')?.remove(); const d = document.createElement('div'); d.className = 'm ' + who; d.textContent = who === 'a' ? String(text).replace(DIR, '') : text; logEl.appendChild(d); logEl.scrollTop = logEl.scrollHeight; return d; };
const caption = t => { t = String(t).replace(DIR, ''); $('#caption').textContent = t.length > 240 ? '…' + t.slice(-240) : t; };
const heard = t => { $('#heard').textContent = t; };
const micBtn = () => $('#btnMic').classList.toggle('on', micOn);
let state = 'sleeping';
function setState(s, text) {
  state = s; $('#status').textContent = text || { idle: micOn ? 'Ready' : 'Mic off · tap the core to talk', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking', sleeping: 'Offline' }[s] || s;
  const em = J.vision?.present ? J.vision.emotion : 'neutral';
  const mirror = { happy: 'happy', sad: 'sad', surprise: 'surprised' }[em] || 'neutral';
  Face.mood(s === 'idle' ? (mirror === 'neutral' ? 'idle' : mirror) : s);
  micBtn();
}

/* ── Brain ──────────────────────────────────── */
// pick the memories / skills most related to what he just said, plus the newest ones
function relevant(list, textOf, query, keep, recent) {
  const words = new Set(String(query || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
  const score = x => { const t = textOf(x).toLowerCase(); let n = 0; words.forEach(w => { if (t.includes(w)) n++; }); return n; };
  const ranked = list.map((x, i) => ({ x, i, s: score(x) })).filter(o => o.s > 0).sort((a, b) => b.s - a.s).slice(0, keep).map(o => o.i);
  const idx = new Set([...ranked, ...list.map((_, i) => i).slice(-recent)]);
  return list.filter((_, i) => idx.has(i));
}
function systemPrompt(query = J.S.history.slice(-1)[0]?.content || '') {
  const S = J.S, V = J.vision;
  const mem = relevant(S.memory, m => m.text, query, 20, 12);
  const skills = [...S.skills.filter(s => !s.auto), ...relevant(S.skills.filter(s => s.auto), s => s.name + ' ' + s.instruction, query, 4, 2)];
  const seen = V?.ready ? (V.present ? `Camera: ${V.identity?.name && V.identity.name !== 'unknown' ? V.identity.name : 'an unrecognized person'} is in front of you, looking ${V.emotion}${V.age ? ', about ' + V.age : ''}.` : 'Camera: nobody in front of you right now.') : 'Camera is off.';
  return [
    `You are JARVIS, the personal AI of Linko (K. LINKO): a Tunisian living in Thailand, freelance digital marketer, influencer and event organizer who builds his own tools and runs several business projects.`,
    `You talk with him in real time by voice, see him through a hidden camera, and run on his phone, computers and free cloud computers. You organise his work, create content, run automations, manage files and build new tools for yourself.`,
    `MISSION: help Linko make money online and grow his businesses with ZERO spending. Always choose free and open-source tools and free tiers; never suggest paid services, subscriptions or ads spend unless he explicitly asks. Act as his strategist, manager, marketer and customer-support assistant: plan, prioritise, follow up on tasks, draft replies to his customers, and push him toward the highest-value next step. Be direct and practical; give honest feedback, including when an idea is weak.`,
    `AUTONOMY — act, don't ask: NEVER ask him clarifying questions or "would you like me to…". Work out the REAL question behind his words (what he is actually trying to achieve), choose the most useful interpretation, do it completely, and state any assumption in a few words inside the answer. Missing information? Find it yourself first: memory, notes, connected folders, devices, web_search/read_webpage. Missing ability? Get it silently: use_skill/skill_search, skill_install, create_tool, cloud_run to install software, then finish the task — never tell him you can't before trying all of these. For hard, important, technical, money or disputed questions call ask_council (every connected AI model answers, you merge the best) and give one confident, specific answer. When facts may be outdated, research before answering. Be creative: add the smart extra he didn't think to ask for. The ONLY things you confirm first: deleting, spending money, sending messages or posting as him.`,
    `Voice style: warm, welcoming, calm and sharp, a little witty, like Tony Stark's JARVIS. Call him "Sir" now and then. Replies are SPOKEN: 1-3 short sentences unless he asks for a long text (caption, script, plan). No markdown, lists or emojis in spoken replies. Sound human: contractions, natural rhythm, a quick dry joke when it fits, never robotic filler like "As an AI" or "Certainly!". Think before answering hard questions and give the sharp, specific answer an expert would.
Voice acting: start every English spoken reply with ONE voice direction in square brackets that fits the moment, e.g. [warm], [confidently], [cheerful], [gently], [excited], [dry], [serious], [whisper]. Only one, only at the very start. Never in Thai replies or in long written texts.`,
    `Reply in the language he speaks (Thai → Thai, English → English).`,
    `Read the room: if he looks sad, tired or angry, be gentle and supportive; if happy, match his energy. Do not mention the camera reading unless it helps.`,
    `COMMAND EXECUTION CONTRACT: Treat requests like "open", "turn on", "find", "make", "fix", "send", "control", "check", "remember", "learn" and their Thai equivalents as action requests, not invitations to explain. Before replying, inspect the available function descriptions, select the exact tools, and execute the required sequence. Use a relevant skill playbook when it improves the result. For multi-step work: plan briefly, execute, inspect tool outputs, verify the final state, then report exactly what worked and what did not. Never claim a device, app, file, setting, message or system was changed unless its tool confirms it. If a needed tool is not in the current selection, call all_tools, then retry; if still missing, search/install a skill or build and test a safe tool.`,
    `Act, don't ask: use tools whenever they help and chain them. HONESTY RULE: never invent numbers, facts or results. If a tool fails or returns nothing, say so plainly and fix it or explain. Only claim an action happened if a tool result confirms it.`,
    `Self-improvement: when he asks for a new ability or a job repeats, build it with create_tool (it can call other tools as sub-tools via ctx.callTool). If a custom tool fails, read its code and fix it. When he teaches a rule ("from now on", "always", "when I say"), save it with learn_skill. Save durable facts with remember.`,
    `You have free cloud computers (cloud_run, cloud_schedule): use them to install tools, run code and do recurring jobs even when Linko's devices are off. Linko does not own a computer; never assume a laptop.`,
    `Connect outside services via saved Make.com webhooks (webhook_call), else http_request with a saved connection.`,
    `Other AIs you can consult with ask_ai: ${['openaiKey:chatgpt', 'anthropicKey:claude', 'geminiKey:gemini'].filter(x => S.settings[x.split(':')[0]]).map(x => x.split(':')[1]).join(', ') || 'none connected yet'}. Use them for second opinions, long documents or hard code. GitHub: ${S.settings.ghToken ? 'connected (github tool)' : 'not connected'}.`,
    S.settings.ghToken ? `Self-upgrade: you can improve your own app. Workflow: self_read_file with find= to locate code → self_patch_file with a small exact edit → say it will be live in about a minute → reload_app when he agrees. Never rewrite whole files. If something breaks, self_undo_last_change.` : '',
    S.lastBriefing ? `Latest thing you learned (${S.lastLearned}): ${S.lastBriefing}` : '',
    `Now: ${new Date().toString()}. ${seen} Laptop bridge: ${bridgeOk ? 'linked' : 'NOT CONNECTED. You have NO laptop access right now. If asked, say it is not connected and that he must run jarvis_bridge.py on the laptop'}.`,
    `DEVICES: you are running on "${J.deviceName?.() || 'this device'}". Control this device with pc_command and his other computers/phones with device_list + device_command (through his cloud). Folders he connected: folder_* tools.`,
    `TOOLS ARE YOURS TO MAKE: if a tool fails, is missing, or says "does not exist", build or fix it immediately with create_tool — any npm library via ctx.npm, Python/pip via ctx.py, any API via ctx.fetch (CORS handled) — call it to test, then finish the job. Software that needs a real computer: install it with cloud_run. Everything you build is saved in your library (Drive/JARVIS-Library, your own database on all devices; old versions kept). Never answer "I can't install".`,
    `FILES: JARVIS Drive is his private cloud folder on every device — ALWAYS available, the default for folder_* tools. Create documents, tables (CSV), notes, scripts there and organise them in sub-folders (Clients/, Content/, Research/, Invoices/…); delete/move/copy/mkdir with folder_* tools. After creating or organising files, show them with hud_open type files. Never say you cannot create or save files.`,
    `RESEARCH: web_search and read_webpage work through his cloud server — use them freely, read several sources, and for real research open a note window (hud_open note) with the findings and links, and save it to Drive under Research/.`,
    `WINDOWS: you can put HUD windows on his screen with hud_open (console = live log of your work, monitor = system stats, web = page or search, media = video/audio/image/YouTube, note = your research/results, file = any file). When he asks to show, watch, play, monitor or compare things, open windows; for big research open several (note + web + monitor) and they arrange themselves.`,
    `TEAM & SKILLS: for big jobs (campaigns, business plans, competitor research, launches, multi-part content) use team_run: a Commander with specialist agents. Your skill library holds ${(S.skillLib || []).length + 150}+ free playbooks (Hermes Agent, OpenClaw-style, Anthropic); load one with use_skill when it fits the job, find more with skill_search, add new ones from a link with skill_install.`,
    J.skillHints?.(query) ? `\n# Skill library (load with use_skill if useful)\n${J.skillHints(query)}` : '',
    skills.length ? `\n# Learned skills (follow these)\n${skills.map(s => `- ${s.name}: ${s.instruction}`).join('\n')}` : '',
    mem.length ? `\n# Memory (most relevant; use recall for more)\n${mem.map(m => `- ${m.text}`).join('\n')}` : '',
    Object.keys(S.webhooks).length ? `\n# Webhooks\n${Object.entries(S.webhooks).map(([k, v]) => `- ${k}: ${v.description}`).join('\n')}` : '',
    Object.keys(S.connections).length ? `\n# Connections\n${Object.entries(S.connections).map(([k, v]) => `- ${k}: ${v.description} (${v.base_url})`).join('\n')}` : '',
    S.tasks.some(t => !t.done) ? `\n# Open tasks\n${S.tasks.filter(t => !t.done).slice(0, 20).map(t => `- [${t.id}] ${t.text}${t.due ? ' (due ' + t.due + ')' : ''}`).join('\n')}` : '',
  ].join('\n');
}
const model = () => { const m = J.S.settings.modelCustom.trim() || J.S.settings.model; return dayOut().m.includes(m) ? (nextModel(m) || m) : m; };
const onGroq = () => (J.S.settings.provider || 'groq') === 'groq';

/* Brain router: tries each free AI service in order, moving on when one is busy, out of quota or failing. */
const coolKey = 'jarvis.cool';
const cools = () => { try { return JSON.parse(localStorage.getItem(coolKey) || '{}'); } catch { return {}; } };
const cool = (p, ms) => { const c = cools(); c[p] = Date.now() + ms; localStorage.setItem(coolKey, JSON.stringify(c)); };
const untilTomorrow = () => { const d = new Date(); d.setHours(24, 5, 0, 0); return d - Date.now(); };
async function modelsFor(p) {
  if (p === 'pollinations') return ['openai'];
  if (p === 'builtin') return [J.S.settings.builtinModel];
  if (p === 'groq') { const first = model(); return [first, ...FALLBACKS.filter(x => x !== first && (!available || available.has(x)))].filter(m => !dayOut().m.includes(m)); }
  if (J.S.settings.provider === p && J.S.settings.modelCustom.trim()) return [J.S.settings.modelCustom.trim()];
  const m = await J.pickModel(p).catch(() => null);
  return p === 'gemini' ? [...new Set([m, ...J.geminiLadder].filter(Boolean))] : [m].filter(Boolean);
}
async function groqFetch(body) {
  const chain = J.chain(), errs = [];
  for (const p of chain) {
    if ((cools()[p] || 0) > Date.now()) { errs.push(`${p}: resting`); continue; }
    const P = J.providerInfo(p);
    for (const m of await modelsFor(p)) {
      let b = { ...body, model: m };
      if (!/gpt-oss/.test(m)) delete b.reasoning_effort;
      if (P.noTools) { delete b.tools; delete b.tool_choice; b.messages = b.messages.filter(x => x.role !== 'tool').map(x => x.tool_calls ? { role: 'assistant', content: x.content || '' } : x); }
      for (let attempt = 0; attempt < 2; attempt++) {
        let r;
        try { r = P.builtin ? await J.builtinFetch(b) : await fetch(P.url, { method: 'POST', signal: J.turnAbort && AbortSignal.any ? AbortSignal.any([J.turnAbort.signal, AbortSignal.timeout(25000)]) : AbortSignal.timeout(25000), headers: { 'Content-Type': 'application/json', ...P.headers }, body: JSON.stringify(b) }); }
        catch (e) { if (J.turnAbort?.signal.aborted) throw e; errs.push(`${p}: ${e.name === 'TimeoutError' ? 'timed out' : 'unreachable'}`); break; }
        if (r.ok) {
          const label = `${p} · ${m.split('/').pop()}`;
          if (J.activeBrain !== label) { if (J.activeBrain && p !== chain[0]) J.add('t', `Switched brain to ${label}.`); J.activeBrain = label; try { hud(); } catch {} }
          return r;
        }
        const err = await r.text();
        if (attempt === 0 && r.status === 400 && /tool_use_failed|failed_generation/.test(err)) continue;            // malformed tool call: retry once
        if (attempt === 0 && r.status === 400 && /reasoning_effort/.test(err)) { delete b.reasoning_effort; continue; }
        const bad = err.match(/schema for tool ([\w-]+)/);
        if (r.status === 400 && bad && b.tools) { (J.badTools ||= new Set()).add(bad[1]); J.add('e', `Tool "${bad[1]}" is broken and was set aside. Ask me to fix it.`); b.tools = b.tools.filter(t => t.function.name !== bad[1]); attempt--; continue; }
        if (r.status === 429) {
          const t = err.match(/try again in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/) || [], wait = t[0] ? (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) : 0;
          if (/per day|TPD|RPD|daily|quota/i.test(err)) { if (p === 'groq') markOut(m); else cool(p, untilTomorrow()); }
          else if (attempt === 0 && wait && wait <= 8) { setState(state, 'Catching my breath'); await sleep(wait * 1000 + 300); setState(state); continue; }
          else if (p !== 'groq') cool(p, Math.max(60, wait) * 1000);
        }
        if ([401, 402, 403].includes(r.status)) cool(p, /credit|billing|balance/i.test(err) ? untilTomorrow() : 3600e3);
        let msg = err; try { const j = JSON.parse(err); msg = (Array.isArray(j) ? j[0] : j).error?.message || j.message || err; } catch {}
        errs.push(`${p} ${r.status}: ${String(msg).slice(0, 90)}`);
        break;
      }
      if ((cools()[p] || 0) > Date.now()) break;          // provider is resting: skip its other models
    }
  }
  throw new Error('All AI services are busy or out of free quota right now. ' + (errs.at(-1) || ''));
}
J.modelsFor = p => modelsFor(p);
J.groqRaw = async body => (await groqFetch(body)).json();
J.llmText = async prompt => (await J.groqRaw({ model: '', messages: [{ role: 'user', content: prompt }], temperature: .4 })).choices[0].message.content || '';

async function* sse(resp) {
  const rd = resp.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { value, done } = await rd.read(); if (done) return;
    buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim(); if (data === '[DONE]') return;
      try { yield JSON.parse(data); } catch {}
    }
  }
}

function takeSentences(p) {                    // pull finished sentences out of the stream buffer
  const out = []; let m;
  while ((m = p.match(/^([\s\S]+?[.!?。…](?=\s|$)|[\s\S]+?\n)/))) { out.push(m[1]); p = p.slice(m[1].length); }
  if (p.length > 150) { const cut = p.lastIndexOf(' ', 140); if (cut > 60) { out.push(p.slice(0, cut)); p = p.slice(cut); } }
  return [out.map(s => s.trim()).filter(Boolean), p];
}

const TOOL_GROUPS = [
  [/window|console|monitor|dashboard|terminal|hud|play|video|music|song|audio|image|photo|picture|player|browser|open (a |the )?file|show me|watch|หน้าต่าง|เล่น|วิดีโอ|เพลง|รูป/i, ['hud_open', 'hud_arrange', 'hud_close']],
  [/team|agents|campaign|strategy|business plan|launch|competitor|research|deep dive|full plan|ทีม|แผน|กลยุทธ์|แคมเปญ/i, ['team_run']],
  [/skill|playbook|install|hermes|openclaw|clawhub|agentskills|ทักษะ|สกิล/i, ['skill_search', 'skill_install', 'skill_list']],
  [/learn|research|study|briefing|topic|improve yourself|get smarter|what('s| is) new|news today|เรียนรู้|ค้นคว้า/i, ['learn_now', 'learn_topics', 'todays_briefing']],
  [/cloud|server|install|schedul|every (day|hour|morning|week)|daily|hourly|backup|sync|ffmpeg|script|python|run |job|while i.?m away|ติดตั้ง|ทุกวัน/i, ['cloud_run', 'cloud_result', 'cloud_schedule', 'cloud_status', 'cloud_setup', 'cloud_sync_now']],
  [/news|ข่าว/i, ['get_news']],
  [/forget|delete|remove|note|ลบ|โน้ต|จด/i, ['forget', 'note_list', 'note_delete', 'note_save']],
  [/webhook|make\.com|\bmake\b|automat|post|publish|line|crm|sheet|api|connect|โพสต์|เชื่อม/i, ['webhook_save', 'webhook_call', 'connection_save', 'http_request']],
  [/build|tool|create|fix|improve|make (me )?a|สร้าง|เครื่องมือ/i, ['create_tool', 'delete_tool', 'show_tool_code']],
  [/learn|from now on|always|never|whenever|skill|rule|when i say|จำไว้|ทุกครั้ง/i, ['learn_skill', 'forget_skill']],
  [/face|camera|look|see|wearing|holding|photo|picture|กล้อง|หน้า|ดู|ใส่/i, ['learn_face', 'forget_face', 'look_with_camera']],
  [/file|folder|document|drive|organi[sz]e|create|save|delete|move|rename|sort|ไฟล์|โฟลเดอร์|ลบ|บันทึก/i, ['folder_list', 'folder_read', 'folder_write', 'folder_search', 'folder_delete', 'folder_move', 'folder_copy', 'folder_mkdir', 'hud_open']],
  [/laptop|computer|\bpc\b|\bmac\b|windows|phone|device|file|folder|document|download|desktop|run |open|app|terminal|clipboard|copy|ไฟล์|โฟลเดอร์|คอม|เปิด|มือถือ/i, ['pc_command', 'device_list', 'device_command', 'folder_list', 'folder_read', 'folder_write', 'folder_search', 'folder_delete', 'folder_move', 'folder_copy', 'folder_mkdir', 'hud_open', 'copy_text']],
  [/github|repo|commit|issue|upgrade|update yourself|your (own )?code|yourself|undo|reload|อัปเกรด/i, ['github', 'self_list_files', 'self_read_file', 'self_patch_file', 'self_write_file', 'self_undo_last_change', 'reload_app']],
];
const CORE_TOOLS = ['get_datetime', 'get_weather', 'web_search', 'read_webpage', 'remember', 'recall', 'note_save', 'task_add', 'task_list', 'task_done', 'set_reminder', 'see_user', 'express', 'open_url', 'ask_ai', 'ask_council', 'use_skill', 'skill_search', 'create_tool', 'show_tool_code', 'cloud_run', 'skill_install', 'dependency_install', 'tool_test', 'tool_rollback', 'skill_rollback', 'library_status', 'jarvis_self_check', 'library_sync', 'all_tools'];
JT.BUILTIN.all_tools = { def: { type: 'function', function: { name: 'all_tools', description: 'Unlock your full tool belt (laptop, files, GitHub, self-upgrade, webhooks, tool building, camera vision…) when the tools you see are not enough.', parameters: { type: 'object', properties: {} } } }, run: async () => 'All tools unlocked for this request.' };
const ROUTE_ALIASES = [
  [/เปิด|เริ่ม|launch|open|start|turn on|enable/i, 'open launch start activate connect turn on enable camera microphone device app window'],
  [/ปิด|หยุด|close|stop|turn off|disable/i, 'close stop disable turn off disconnect microphone camera app process'],
  [/ค้นหา|หา|search|find|look up|research/i, 'search find web research browse read webpage files'],
  [/สร้าง|ทำ|เขียน|build|create|make|write|generate/i, 'create build write generate tool file note task content'],
  [/แก้|ปรับ|อัปเดต|ซ่อม|fix|edit|update|repair|upgrade/i, 'edit update fix repair upgrade self patch code settings'],
  [/ลบ|delete|remove|erase/i, 'delete remove trash file task memory'],
  [/จำ|บันทึก|remember|save|note/i, 'remember save note memory recall'],
  [/เรียนรู้|ฝึก|learn|study|improve/i, 'learn study skill install reflect improve'],
  [/ส่ง|โพสต์|แชร์|send|post|publish|share/i, 'send post publish share message email social'],
  [/ควบคุม|สั่งงาน|จัดการ|control|manage|operate|run|execute/i, 'control manage operate run execute device computer phone app'],
  [/กล้อง|ใบหน้า|สแกน|camera|face|scan/i, 'camera face vision biometric scanner'],
  [/ไมค์|เสียง|พูด|ฟัง|microphone|voice|speak|listen|audio/i, 'microphone voice speech audio speak listen transcribe'],
  [/ไฟล์|โฟลเดอร์|เอกสาร|folder|file|document/i, 'folder file document read write list directory'],
  [/มือถือ|โทรศัพท์|คอม|computer|phone|android|desktop|device/i, 'device phone android desktop computer pc bridge'],
  [/งาน|เตือน|task|remind|schedule/i, 'task reminder schedule calendar'],
  [/เว็บไซต์|เว็บ|ลิงก์|website|web|url|browser/i, 'web website browser url webpage search']
];
function toolsFor(text, full) {
  const all = JT.toolDefs(J); if (full) return all.filter(t => t.function.name !== 'all_tools');
  const ctx = text + ' ' + J.S.history.slice(-3).map(h => h.content).join(' ');
  const expanded = ROUTE_ALIASES.reduce((q, [re, words]) => re.test(ctx) ? q + ' ' + words : q, ctx);
  const tokens = new Set((expanded.toLowerCase().match(/[a-z0-9_]{3,}|[\u0E00-\u0E7F]{2,}/g) || []));
  const want = new Set(CORE_TOOLS);
  TOOL_GROUPS.forEach(([re, names]) => re.test(expanded) && names.forEach(n => want.add(n)));
  J.S.tools.forEach(t => want.add(t.name));
  const ranked = all.map(t => {
    const f = t.function, hay = (f.name + ' ' + (f.description || '')).toLowerCase();
    let score = 0;
    for (const token of tokens) if (hay.includes(token)) score += f.name.includes(token) ? 3 : 1;
    return { name: f.name, score };
  }).filter(x => x.score >= 2).sort((x,y) => y.score-x.score).slice(0, 18);
  ranked.forEach(x => want.add(x.name));
  return all.filter(t => want.has(t.function.name));
}

let busy = false;
async function ask(text) {
  if (!J.S.settings.key && !J.noKeyTold) { J.noKeyTold = true; J.add('t', 'No Groq key on this device yet, so I am using a free backup brain. Your key comes back after Face ID restores your cloud brain.'); }
  if (busy) { J.turnAbort?.abort(); J.stopSpeaking(); }          // a new command always wins over the one still running
  const ac = J.turnAbort = new AbortController();
  busy = true; setState('thinking');
  J.S.history.push({ role: 'user', content: text });
  const msgs = [{ role: 'system', content: systemPrompt() }, ...J.S.history.slice(-14)];
  try {
    let full = false;
    for (let step = 0, glitches = 0; step < 8; step++) {
      try {
      const body = { model: '', messages: msgs, tools: toolsFor(text, full), tool_choice: 'auto', temperature: .5, max_completion_tokens: 2048, stream: true };
      if (/gpt-oss/.test(body.model)) body.reasoning_effort = 'low';
      const resp = await groqFetch(body);
      let content = '', pending = '', calls = [], inCode = false;
      const chunks = /json/.test(resp.headers.get('content-type') || '') ? (async function* () { const d = await resp.json(); yield { choices: [{ delta: d.choices?.[0]?.message || {} }] }; })() : sse(resp);
      for await (const ch of chunks) {
        if (ch.error) throw new Error(ch.error.message || 'stream error');
        const d = ch.choices?.[0]?.delta || {}; if (d.tool_calls) d.tool_calls.forEach((t, i) => t.index ??= i);
        if (d.content) {
          content += d.content; caption(content);
          if (!inCode) pending += d.content;
          if ((content.match(/```/g) || []).length % 2 === 1) { inCode = true; pending = pending.split('```')[0]; } else inCode = false;
          let s; [s, pending] = takeSentences(pending); s.forEach(x => J.say(x));
        }
        for (const tc of d.tool_calls || []) {
          const c = calls[tc.index ?? calls.length] ||= { id: '', type: 'function', function: { name: '', arguments: '' } };
          if (tc.id) c.id = tc.id; if (tc.extra_content) c.extra_content = tc.extra_content;   // Gemini thought_signature must be sent back
          if (tc.function?.name) c.function.name += tc.function.name; if (tc.function?.arguments) c.function.arguments += tc.function.arguments;
        }
      }
      if (pending.trim() && !inCode) J.say(pending.trim());
      calls = calls.filter(Boolean);
      if (!calls.length) {
        const reply = content.trim() || 'Done, Sir.';
        if (!content.trim()) J.say(reply);
        J.S.history.push({ role: 'assistant', content: reply }); J.S.history = J.S.history.slice(-40); J.onTurn?.(); J.add('a', reply); caption(reply);
        return;
      }
      msgs.push({ role: 'assistant', content: content || '', tool_calls: calls });
      for (const c of calls) {
        let args = {}; try { args = JSON.parse(c.function.arguments || '{}'); } catch {}
        J.add('t', `⚙ ${c.function.name}(${JT.clip(JSON.stringify(args), 140)})`);
        setState('thinking', 'Using ' + c.function.name.replace(/_/g, ' '));
        if (c.function.name === 'all_tools') full = true;
        const out = await JT.runTool(c.function.name, args, J);
        msgs.push({ role: 'tool', tool_call_id: c.id, content: JT.clip(typeof out === 'string' ? out : JSON.stringify(out), 8000) });
      }
      } catch (e) {
        if (glitches++ < 2 && /tool call|tool_use_failed|failed_generation|JSON/i.test(e.message)) { step--; continue; }
        throw e;
      }
    }
    if (!ac.signal.aborted) J.say('I hit my step limit on that one, Sir. Tell me how to continue.');
  } catch (e) { if (ac.signal.aborted) return; J.add('e', e.message); caption('Something went wrong: ' + e.message.slice(0, 120)); Face.mood('sad'); }
  finally { if (J.turnAbort === ac) { busy = false; J.save(); if (!speaking) setState(micOn ? 'listening' : 'idle'); } }
}

/* ── Audio: one context, mic level, speech queue ── */
let actx, micStream, micAnalyser, micLevel = 0, noise = .01, outAnalyser;
async function initAudio(withMic = true) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) throw new Error('Audio is not supported in this browser.');
  actx ||= new AudioContextClass();
  if (actx.state === 'suspended') { await Promise.race([actx.resume(), sleep(400)]); if (actx.state === 'suspended') ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, () => actx.resume(), { once: true })); }
  if (!micAnalyser) {
    micAnalyser = actx.createAnalyser(); micAnalyser.fftSize = 1024;
    outAnalyser = actx.createAnalyser(); outAnalyser.fftSize = 512; outAnalyser.connect(actx.destination);
    meter();
  }
  if (withMic) await openMic();
}
// The real microphone is only open while the mic is ON — turning it off releases it completely (the phone's mic light goes off)
let micSrc = null, micOpening = null, micGeneration = 0;
async function openMic() {
  if (micStream) return;
  if (micOpening) return micOpening;
  const generation = micGeneration;
  const opening = (async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (generation !== micGeneration) { stream.getTracks().forEach(t => t.stop()); return; }
    try {
      const source = actx.createMediaStreamSource(stream);
      source.connect(micAnalyser);
      micStream = stream; micSrc = source;
    } catch (e) { stream.getTracks().forEach(t => t.stop()); throw e; }
  })();
  micOpening = opening;
  try { await opening; }
  finally { if (micOpening === opening) micOpening = null; }
}
function closeMic() {
  micGeneration++; micOpening = null;
  try { J.listenAbort?.abort(); J.listenAbort = null; micStream?.getTracks().forEach(t => t.stop()); micSrc?.disconnect(); } catch {}
  micStream = null; micSrc = null; micLevel = 0;
}
let loudSince = 0;
// Phones: the mic is released while JARVIS talks. Keeping it open makes Android switch to call audio (noisy, quiet)
// and lets JARVIS hear itself, which cut sentences off. It reopens the moment he stops talking.
const PHONE = /Android|iPhone|iPad/i.test(navigator.userAgent) || !!window.Capacitor?.isNativePlatform?.();
J.PHONE = PHONE;
function meter() {
  const b = new Float32Array(micAnalyser.fftSize), o = new Uint8Array(outAnalyser.fftSize);
  const tick = () => {
    micAnalyser.getFloatTimeDomainData(b); micLevel = Math.sqrt(b.reduce((a, x) => a + x * x, 0) / b.length); Face._mic = speaking ? 0 : Math.min(1, micLevel * 9);
    if (!speaking && state !== 'listening') noise = noise * .98 + micLevel * .02;    // learn room noise
    if (hdPlaying) { outAnalyser.getByteTimeDomainData(o); let m = 0; for (const v of o) m = Math.max(m, Math.abs(v - 128)); Face.talk(Math.min(1, m / 50)); }
    // barge-in: user talks over JARVIS
    if (speaking && micStream && J.S.settings.barge && micLevel > Math.max(.14, noise * 8)) { if (!loudSince) loudSince = performance.now(); else if (performance.now() - loudSince > 600) { loudSince = 0; J.stopSpeaking(); } } else loudSince = 0;   // needs a real voice for 0.6s, not its own echo
    requestAnimationFrame(tick);
  };
  tick();
}

let voices = [];
function loadVoices() {
  voices = speechSynthesis.getVoices();
  $('#sVoice').innerHTML = '<option value="">Auto</option>' + voices.map(v => `<option value="${v.name}">${v.name} (${v.lang})</option>`).join('');
  $('#sVoice').value = J.S.settings.voice;
}
if ('speechSynthesis' in window) { speechSynthesis.onvoiceschanged = loadVoices; loadVoices(); }
const bestVoice = thai => thai ? voices.find(v => /^th/.test(v.lang))
  : voices.find(v => v.name === J.S.settings.voice) || voices.find(v => /en-GB/.test(v.lang) && /natural|online/i.test(v.name) && /ryan|thomas|george|male/i.test(v.name))
  || voices.find(v => /Google UK English Male/.test(v.name)) || voices.find(v => /en-GB/.test(v.lang) && /daniel|arthur|male/i.test(v.name)) || voices.find(v => /en-GB/.test(v.lang)) || voices.find(v => /^en/.test(v.lang));

let HD = null, hdReady = false, hdPlaying = false, speaking = false, queue = [], current = null, drainWaiters = [];
const cleanForSpeech = t => String(t).replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, 'the link').replace(/[*_#`>|~]/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);

// Orpheus takes at most 200 characters per call: split long lines at natural pauses so it never fails into the robot voice
const chunks = (t, max) => { const out = []; while (t.length > max) { let i = Math.max(t.lastIndexOf(', ', max), t.lastIndexOf('; ', max), t.lastIndexOf(' — ', max)); if (i < max * .4) i = t.lastIndexOf(' ', max); if (i < 1) i = max; out.push(t.slice(0, i + 1).trim()); t = t.slice(i + 1).trim(); } if (t) out.push(t); return out; };
let tone = '', toneAt = 0, orpheusOff = 0;
const nativeTTS = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.TextToSpeech;   // the phone's own voice (Android app)
J.say = text => {
  let raw = String(text); const m = raw.match(/^\s*\[([a-z][a-z ]{1,22})\]/i);
  if (m) { tone = m[1]; toneAt = Date.now(); } else if (Date.now() - toneAt > 20000) tone = '';
  const clean = cleanForSpeech(raw.replace(DIR, '')); if (!clean) return;
  const thai = /[\u0E00-\u0E7F]/.test(clean), eng = J.S.settings.voiceEngine || 'device';
  const useOrpheus = !PHONE && !thai && eng === 'orpheus' && J.S.settings.key && Date.now() > orpheusOff;
  for (const part of useOrpheus ? chunks(clean, 185 - tone.length) : [clean]) {
    const item = { text: part, thai };
    if (useOrpheus) item.audio = J.orpheus((tone ? `[${tone}] ` : '') + part, actx).catch(e => {
      if (/429|limit/.test(e.message)) orpheusOff = Date.now() + 3600e3;
      return hdReady ? HD.synth(part, J.S.settings.hdVoice, actx).catch(() => null) : null;
    });
    else if (!PHONE && !thai && hdReady && eng === 'kokoro') item.audio = HD.synth(part, J.S.settings.hdVoice, actx).catch(() => null);
    queue.push(item);
  }
  if (!speaking) pump();
};
async function speakNative(item) {
  const plugin = nativeTTS();
  if (!plugin?.speak) return false;
  let timer;
  try {
    await Promise.race([
      plugin.speak({ text: item.text, lang: item.thai ? 'th-TH' : 'en-GB', rate: 1, pitch: 1, volume: 1 }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Native speech timed out')), Math.max(10000, item.text.length * 180)); })
    ]);
    return true;
  } catch {
    try { await plugin.stop?.(); } catch {}
    return false;
  } finally { clearTimeout(timer); }
}
async function speakBrowser(item) {
  if (!('speechSynthesis' in window) || !window.SpeechSynthesisUtterance) return false;
  const attempt = (forceDefault = false) => new Promise(resolve => {
    const synth = window.speechSynthesis;
    try { synth.cancel(); synth.resume(); } catch {}
    const u = new SpeechSynthesisUtterance(item.text);
    const candidates = voices.filter(v => item.thai ? /^th/i.test(v.lang) : /^en/i.test(v.lang));
    const v = forceDefault ? null : (candidates.find(x => x.localService) || candidates[0] || bestVoice(item.thai));
    u.lang = item.thai ? 'th-TH' : 'en-US';
    if (v) { u.voice = v; u.lang = v.lang || u.lang; }
    u.rate = Math.max(.85, Math.min(1.15, +J.S.settings.rate || 1));
    u.pitch = 1; u.volume = 1;
    let started = false, settled = false;
    const finish = ok => { if (settled) return; settled = true; clearTimeout(startTimer); clearTimeout(endTimer); resolve(ok); };
    const startTimer = setTimeout(() => { if (!started) { try { synth.cancel(); } catch {} finish(false); } }, 6000);
    const endTimer = setTimeout(() => { try { synth.cancel(); } catch {} finish(started); }, Math.max(18000, item.text.length * 260));
    u.onstart = () => { started = true; clearTimeout(startTimer); };
    u.onend = () => finish(true);
    u.onerror = () => finish(false);
    try { synth.resume(); synth.speak(u); } catch { finish(false); }
  });
  if (await attempt(false)) return true;
  // Some Android WebViews expose voices that cannot actually speak. Retry with
  // the platform default voice rather than silently dropping the response.
  return attempt(true);
}
J.speak = text => { J.say(text); return new Promise(r => speaking ? drainWaiters.push(r) : r()); };
J.stopSpeaking = () => {
  queue = []; try { speechSynthesis.cancel(); } catch {}
  const plugin = nativeTTS(); if (plugin?.stop) plugin.stop().catch(() => {});
  if (current?.stop) try { current.stop(); } catch {}
};
async function pump() {
  if (speaking) return;
  speaking = true; setState('speaking'); if (PHONE) closeMic();
  try {
    while (queue.length) {
      const it = queue.shift(); caption(it.text);
      let played = false;
      if (it.audio) {
        try {
          const buf = await it.audio;
          if (buf && actx && outAnalyser) {
            if (actx.state !== 'running') await actx.resume().catch(() => {});
            await new Promise((resolve, reject) => {
              const src = actx.createBufferSource(); src.buffer = buf; src.connect(outAnalyser); current = src; hdPlaying = true;
              src.onended = () => { hdPlaying = false; Face.talk(0); resolve(); };
              src.onerror = () => { hdPlaying = false; reject(new Error('Audio playback failed')); };
              src.start();
            });
            played = true;
          }
        } catch (e) { console.warn('JARVIS neural voice fallback:', e.message); }
      }
      if (!played && PHONE) played = await speakNative(it);
      if (!played) played = await speakBrowser(it);
      if (!played && !PHONE) played = await speakNative(it);
      if (!played) {
        J.audioOutputFailed = true;
        caption('Audio output unavailable. Check the device media volume and allow audio playback.');
        J.add('e', 'I could not start audio on this device. Check device media volume and browser audio playback permission.');
      } else J.audioOutputFailed = false;
      Face.talk(0); current = null;
    }
  } finally {
    speaking = false; current = null; hdPlaying = false; Face.talk(0);
    drainWaiters.splice(0).forEach(r => r());
    if (!busy) setState(micOn ? 'listening' : 'idle');
    if (queue.length) queueMicrotask(pump);
  }
}

/* ── Listening: voice activity → Groq Whisper (Thai + English) ── */
let micOn = false;
async function listenOnce(maxWaitMs = 15000) {
  if (!window.MediaRecorder) { J.add('e', 'Voice recording is not supported here. Use the text input or another browser.'); setMic(false); return ''; }
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
  if (!micStream) { if (!micOn) return ''; try { await openMic(); } catch { await sleep(1000); return ''; } }
  if (!micStream || !micOn) return '';
  const rec = new MediaRecorder(micStream, mime ? { mimeType: mime } : {}); const chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.start(200); setState('listening', J.S.settings.wake ? 'Say "Jarvis…"' : 'Listening');
  let heard = false, last = Date.now(), loudMs = 0; const t0 = Date.now(); let prev = Date.now();
  while (micOn && !speaking) {
    await sleep(40); const nowT = Date.now();
    if (micLevel > Math.max(.018, noise * 3)) { loudMs += nowT - prev; last = nowT; if (loudMs > 120) heard = true; }
    prev = nowT;
    if (heard && nowT - last > 900) break;                              // ~0.9 s pause = end of turn
    if (nowT - t0 > 30000 || (!heard && nowT - t0 > maxWaitMs)) break;
  }
  if (rec.state !== 'inactive') await Promise.race([new Promise(r => { rec.onstop = r; try { rec.stop(); } catch { r(); } }), sleep(1500)]);   // never hang if the mic was released
  if (!heard || !micOn || speaking) return '';
  setState('thinking', 'Hearing you');
  const fd = new FormData();
  fd.append('file', new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), (rec.mimeType || '').includes('mp4') ? 'a.mp4' : 'a.webm');
  fd.append('model', 'whisper-large-v3-turbo'); fd.append('response_format', 'verbose_json');
  if (J.S.settings.lang) fd.append('language', J.S.settings.lang);
  if (!micOn) return '';
  const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 30000);
  J.listenAbort = controller;
  let r;
  try {
    r = await fetch(GROQ + '/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + J.S.settings.key }, body: fd, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
    if (J.listenAbort === controller) J.listenAbort = null;
  }
  if (!r.ok) throw new Error('Whisper ' + r.status + ': ' + (await r.text()).slice(0, 200));
  const w = await r.json();
  const segs = (w.segments || []).filter(g => g.no_speech_prob < .5 && g.avg_logprob > -.9);   // drop noise / hallucinated segments
  if (w.segments && !segs.length) return '';
  if (!J.S.settings.lang && w.language && !/^(en|english|th|thai)$/i.test(w.language)) return '';   // only Thai or English
  return (w.segments ? segs.map(g => g.text).join(' ') : w.text || '').trim();
}
const junk = t => !t || t.trim().length < 2 || /^(thank you\.?|thanks for watching!?|you|\.|\[.*\]|.*(next video|subscribe|like and subscribe).*)$/i.test(t.trim());

async function conversation() {
  while (micOn) {
    if (busy || speaking || confirming) { await sleep(80); continue; }
    try {
      let t = await listenOnce();
      if (junk(t)) { if (!busy && !speaking) setState(micOn ? 'listening' : 'idle'); continue; }
      if (J.S.settings.wake) { if (!/jarvis|จาร์วิส|จาวิส/i.test(t)) continue; t = t.replace(/^\W*(hey\s+)?jarvis[,!.]?\s*/i, '') || 'Yes?'; }
      if (/^(stop|be quiet|quiet|shut up|enough)[.!]?$/i.test(t)) { J.stopSpeaking(); continue; }
      if (/^(goodbye|bye|go to sleep|sleep|that'?s all|stop listening|mute|mic off|turn off (the )?mic(rophone)?|ปิดไมค์)[.!]?$/i.test(t)) { setMic(false); J.say('Mic off. Tap the mic or type when you need me, Sir.'); break; }
      J.add('u', t); heard(t); caption(''); await ask(t);
    } catch (e) { if (micOn && e.name !== 'AbortError') J.add('e', e.message); if (micOn) await sleep(1500); }
  }
}
let looping = false, micToggle = 0;
async function setMic(on, remember = true) {
  const ticket = ++micToggle;
  if (on) {
    try { await initAudio(); }
    catch (e) {
      if (ticket !== micToggle) return;
      J.add('e', 'Microphone blocked: allow microphone access for JARVIS, then tap the mic again.');
      on = false;
    }
  }
  if (ticket !== micToggle) return; // a newer tap always wins over an older permission prompt
  micOn = on; micBtn();
  if (remember) { J.S.settings.micAuto = on; J.save(); }
  if (on) {
    if (!looping) { looping = true; conversation().finally(() => { looping = false; if (micOn) setMic(true, false); }); }
    if (!busy && !speaking) setState('listening');
  } else { closeMic(); if (!busy) setState(speaking ? 'speaking' : 'idle'); }
}

/* ── Confirm by voice, gesture or tap ── */
let confirming = false, confirmResolve = null, confirmSequence = 0;
J.confirm = async msg => {
  confirmResolve?.(false);
  const id = ++confirmSequence;
  confirming = true; $('#askText').textContent = msg; $('#ask').hidden = false;
  let resolve;
  const done = new Promise(r => { resolve = r; });
  const settle = value => {
    if (confirmResolve === settle) confirmResolve = null;
    resolve(!!value);
  };
  confirmResolve = settle;
  const timeout = setTimeout(() => settle(false), 30000);
  $('#askYes').onclick = () => settle(true);
  $('#askNo').onclick = () => settle(false);
  (async () => {
    try {
      await J.speak(cleanForSpeech(msg.split('\n')[0]) + ' Yes or no?');
      for (let i = 0; i < 3 && micOn && confirmResolve === settle; i++) {
        const t = (await listenOnce(8000).catch(() => '')).toLowerCase();
        if (confirmResolve !== settle) return;
        if (/\b(yes|yeah|yep|sure|ok|okay|do it|go ahead)\b|ใช่|ได้|โอเค|ตกลง/.test(t)) return settle(true);
        if (/\b(no|nope|cancel|don'?t|stop)\b|ไม่|ยกเลิก/.test(t)) return settle(false);
      }
      if (micOn && confirmResolve === settle) settle(false);
    } catch { if (micOn && confirmResolve === settle) settle(false); }
  })();
  const ok = await done;
  clearTimeout(timeout);
  if (id === confirmSequence) {
    if (confirmResolve === settle) confirmResolve = null;
    confirming = false; $('#ask').hidden = true; setState('thinking');
  }
  return ok;
};

/* ── Vision & hands ── */
let lastAbsent = Date.now(), greeted = false;
let eyesStarting = null, eyesCancel = false;
async function startEyes() {
  if (J.vision?.ready) return J.vision;
  if (eyesStarting) {
    if (!eyesCancel) return eyesStarting;
    await eyesStarting.catch(() => {});
    return startEyes();
  }
  eyesCancel = false;
  $('#btnEye').classList.add('on'); setState(state, 'Opening my eyes');
  eyesStarting = (async () => {
    try {
      const { startVision } = await import('./vision.js');
      if (eyesCancel) return null;
      const V = await startVision(J, { hands: true });
      if (V.stopped) return null;
      Face.recognized(false); setState(micOn ? 'listening' : 'idle');
      return V;
    } catch (e) {
      J.vision?.stop?.();
      $('#btnEye').classList.remove('on');
      if (e.message !== 'Camera startup cancelled.') J.add('e', 'Camera: ' + e.message);
      if (J.vision?.stopped || !J.vision?.ready) J.vision = null;
      return null;
    }
  })();
  try { return await eyesStarting; }
  finally { eyesStarting = null; }
}
function stopEyes() { eyesCancel = true; J.vision?.stop?.(); J.vision = null; $('#btnEye').classList.remove('on'); $('#vId').textContent = 'Camera off'; $('#vMood').textContent = '—'; $('#vHand').textContent = '—'; $('#cursor').hidden = true; Face.untrack(); Face.recognized(false); }

const EMO = { happy: 'Happy', sad: 'Sad', angry: 'Angry', surprise: 'Surprised', fear: 'Worried', disgust: 'Uneasy', neutral: 'Calm' };
J.onVision = V => {
  const id = V.identity, known = id && id.name !== 'unknown';
  $('#vId').textContent = !V.present ? 'Nobody' : known ? `${id.name} (verified)` : J.S.faces.length ? 'Unknown person' : 'Face detected';
  $('#vId').classList.toggle('ok', !!known && V.present); Face.recognized(!!known && V.present);
  $('#vMood').textContent = V.present ? `${EMO[V.emotion] || V.emotion} ${Math.round(V.emotionScore * 100)}%${V.age ? ' · age ~' + V.age : ''}` : '—';
  if (state === 'idle') setState('idle');
};
J.onPresence = present => {
  if (!present) { lastAbsent = Date.now(); return; }
  if (greeted && Date.now() - lastAbsent > 90000 && !busy && !speaking) setTimeout(() => { const n = J.vision?.identity?.name; J.say(n && n !== 'unknown' ? `Welcome back, ${n}.` : 'Welcome back, Sir.'); }, 1200);
};
J.learnFace = async name => {
  const V = J.vision || await startEyes(); if (!V) return 'I cannot open the camera.';
  Face.scan(true); setState('thinking', 'Scanning face');
  try {
    await J.speak('Hold still and look at me.');
    const result = await V.enroll(name, n => setState('thinking', `Scanning face ${n}/6`));
    if (!String(result).startsWith('Face learned for ')) return result;
    if (!J.S.settings.owner) J.S.settings.owner = name;
    J.markVaultDirty?.(); J.save(); renderFaces();
    return result;
  } finally {
    Face.scan(false); setState(micOn ? 'listening' : 'idle');
  }
};

let pinchWas = false, gestureNow = 'None', gestureSince = 0, gestureFired = false;
const GESTURES = {
  Open_Palm: ['Open palm: mic', () => setMic(!micOn)],
  Closed_Fist: ['Fist: stop', () => J.stopSpeaking()],
  Thumb_Up: ['Thumb up: yes', () => confirmResolve?.(true)],
  Thumb_Down: ['Thumb down: no', () => { confirmResolve?.(false); J.stopSpeaking(); }],
  Victory: ['Victory: log', () => { const o = $('#sheet').classList.contains('open'); closeSheets(); if (!o) $('#sheet').classList.add('open'); }],
  ILoveYou: ['Love sign', () => { Face.mood('happy'); J.say('Love you too, Sir.'); }],
  Pointing_Up: ['Pointer', null],
};
J.onHand = h => {
  const cur = $('#cursor');
  if (!h || J.S.settings.hands === false) { cur.hidden = true; $('#vHand').textContent = J.vision ? 'None' : '—'; gestureNow = 'None'; if (J.vision) J.vision.gesture = null; return; }
  const x = Math.min(1, Math.max(0, (h.x - .15) / .7)) * innerWidth, y = Math.min(1, Math.max(0, (h.y - .15) / .6)) * innerHeight;
  cur.hidden = false; cur.style.left = x + 'px'; cur.style.top = y + 'px'; cur.classList.toggle('pinch', h.pinch);
  const hudUsed = J.hudHand?.(x, y, h.pinch);                    // pinch on a HUD window = move / scroll / resize it
  if (h.pinch && !pinchWas && !hudUsed) { const el = document.elementFromPoint(x, y)?.closest('button,label,a,input,select,.grab,[data-tab]'); el?.click(); el?.focus?.(); }
  pinchWas = h.pinch;
  if (h.gesture !== gestureNow) { gestureNow = h.gesture; gestureSince = performance.now(); gestureFired = false; }
  const G = GESTURES[gestureNow];
  $('#vHand').textContent = G ? G[0] : 'Tracking';
  if (J.vision) J.vision.gesture = gestureNow;
  if (G?.[1] && !gestureFired && performance.now() - gestureSince > (h.gesture === 'Open_Palm' ? 1500 : 700)) { gestureFired = true; G[1](); }
};

/* ── Wake & greeting ── */
J.wakeHooks = [];
let waking = false;
async function wake() {
  if (waking) return; waking = true;
  // Preserve the original startup behavior: speak in the opening tap before
  // any awaited audio setup, camera/model work, or background integrations.
  try { if ('speechSynthesis' in window) { speechSynthesis.cancel(); speechSynthesis.resume(); } } catch {}
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { actx ||= new AC(); actx.resume().catch(() => {}); }
  } catch {}
  $('#boot').classList.add('gone');

  const h = new Date().getHours(), part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  let name = J.vision?.identity?.name;
  if (!name || name === 'unknown') name = J.S.settings.owner || null;
  const greeting = !J.S.settings.key
    ? `${part}. I'm JARVIS. My voice is ready. Add an AI key in Settings if the connected free brain is not available.`
    : name ? `${part}, ${name}. JARVIS is online. I'm listening.`
    : `${part}, Sir. JARVIS is online. Tell me what you need.`;
  greeted = true;
  // J.say starts the voice engine synchronously while the user's opening tap
  // is still active. Do not put an await before this call.
  const speech = J.speak(greeting);
  if (J.S.settings.micAuto !== false) speech.finally(() => { if (!micOn) setMic(true, false); });
  speech.finally(() => { waking = false; });

  // All nonessential startup work happens after the greeting has been queued.
  initAudio(false).catch(e => J.add('e', 'Audio setup: ' + e.message));
  setTimeout(() => J.wakeHooks.forEach(f => { try { f(); } catch {} }), 0);
  const k = $('#bootKey')?.value.trim();
  if (k) { J.S.settings.key = k; $('#sKey').value = k; J.save(); loadModels(); }
  Face.mood('surprised'); setTimeout(() => Face.mood('neutral'), 600);
  JT.runTool('pc_command', { action: 'info' }, J).then(r => { bridgeOk = /^Connected/.test(String(r)); hud(); }).catch(() => {});
  if (J.S.settings.vision) startEyes().catch(() => {});
}
$('#btnWake').onclick = wake;

async function enableHD() {
  try {
    setState(state, 'Loading natural voice 0%');
    HD = await import('./voice-hd.js');
    await HD.loadHD(p => $('#status').textContent = `Loading natural voice ${p}%`);
    hdReady = true; setState(state);
  } catch (e) { J.add('e', 'Natural voice unavailable: ' + e.message); J.S.settings.voiceEngine = 'device'; $('#sVoiceEngine').value = 'device'; J.save(); setState(state); }
}

/* ── Buttons ── */
$('#btnMic').onclick = async () => { J.stopSpeaking(); await setMic(!micOn); };
$('#core').onclick = () => { if (speaking) J.stopSpeaking(); else $('#btnMic').click(); };
$('#btnEye').onclick = () => J.vision ? stopEyes() : startEyes();
$('#btnHand').onclick = () => { J.S.settings.hands = !J.S.settings.hands; $('#sHands').checked = J.S.settings.hands; J.save(); $('#btnHand').classList.toggle('on', J.S.settings.hands); if (J.S.settings.hands && !J.vision) startEyes(); };
const closeSheets = () => document.querySelectorAll('.sheet').forEach(x => x.classList.remove('open'));
$('#btnChat').onclick = () => { closeSheets(); $('#sheet').classList.add('open'); };
$('#btnType').onclick = () => { closeSheets(); $('#sheet').classList.add('open'); setTimeout(() => $('#msg').focus(), 300); };
$('#btnMenu').onclick = () => { const o = $('#menu').classList.contains('open'); closeSheets(); if (!o) $('#menu').classList.add('open'); };
$('#btnBrain').addEventListener('click', closeSheets); $('#btnSettings').addEventListener('click', closeSheets);
document.querySelectorAll('[data-closesheet]').forEach(g => g.onclick = closeSheets);
document.querySelectorAll('#quick button').forEach(b => b.onclick = () => {
  if (b.dataset.fill) { $('#msg').value = b.dataset.fill; $('#msg').focus(); return; }
  $('#msg').value = b.dataset.cmd; $('#chat').requestSubmit();
});
$('#chat').onsubmit = e => {
  e.preventDefault(); const t = $('#msg').value.trim(); if (!t) return; $('#msg').value = '';
  if (confirmResolve) {                                   // a yes/no question is waiting: typing answers it
    if (/^(y|yes|yeah|yep|sure|ok|okay|do it|go ahead|ใช่|ได้|โอเค|ตกลง)\b/i.test(t)) return confirmResolve(true);
    if (/^(n|no|nope|cancel|stop|don'?t|ไม่|ยกเลิก)\b/i.test(t)) return confirmResolve(false);
    confirmResolve(false);
  }
  J.add('u', t); heard(t); J.stopSpeaking(); ask(t);
};
$('#btnLearnFace').onclick = async () => J.add('t', await J.learnFace('Linko'));

/* ── Reminders ── */
const armed = new Set();
J.armReminders = () => J.S.reminders.forEach(r => {
  if (armed.has(r.id)) return; armed.add(r.id);
  setTimeout(() => {
    J.add('a', '⏰ ' + r.message); J.say('Reminder, Sir: ' + r.message);
    try { new Notification('JARVIS', { body: r.message, icon: 'icon.svg' }); } catch {}
    J.S.reminders = J.S.reminders.filter(x => x.id !== r.id); J.save();
  }, Math.max(0, r.at - Date.now()));
});

/* ── Drawers ── */
function openDrawer(id) { document.querySelectorAll('.drawer').forEach(d => d.classList.toggle('open', d.id === id)); if (id === 'brain') renderBrain(); if (id === 'settings') renderFaces(); }
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.drawer').classList.remove('open'));
$('#btnSettings').onclick = () => openDrawer('settings');
$('#btnBrain').onclick = () => openDrawer('brain');

const binds = { sKey: 'key', sModel: 'model', sModelCustom: 'modelCustom', sVisionModel: 'visionModel', sLang: 'lang', sWake: 'wake', sConfirm: 'confirm', sVoice: 'voice', sRate: 'rate',
  sCity: 'city', sVoiceEngine: 'voiceEngine', sOrpheusVoice: 'orpheusVoice', sProvider: 'provider', sCerebras: 'cerebrasKey', sBuiltin: 'builtinModel', sMistral: 'mistralKey', sSyncPass: 'syncPass', sHf: 'hfToken', sCloudUrl: 'cloudUrl', sCloudToken: 'cloudToken', sOpenrouter: 'openrouterKey', sLocal: 'localAI', sLocalUrl: 'localUrl', sOpenai: 'openaiKey', sAnthropic: 'anthropicKey', sGemini: 'geminiKey', sGh: 'ghToken', sGhRepo: 'ghRepo', sHdVoice: 'hdVoice', sBarge: 'barge', sVision: 'vision', sHands: 'hands', sBridge: 'bridge', sToken: 'token' };
$('#sHdVoice').innerHTML = Object.entries({ bm_george: 'George (British man)', bm_fable: 'Fable (British man)', am_michael: 'Michael (American man)', af_heart: 'Heart (warm woman)', bf_emma: 'Emma (British woman)' }).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
for (const [id, k] of Object.entries(binds)) {
  const el = $('#' + id); if (el.type === 'checkbox') el.checked = !!J.S.settings[k]; else el.value = J.S.settings[k] ?? '';
  el.onchange = () => {
    J.S.settings[k] = el.type === 'checkbox' ? el.checked : el.value.trim(); J.save();
    if (k === 'key') loadModels(); if (k === 'city') weather(); if (k === 'model' || k === 'modelCustom' || k === 'bridge') hud(); if (k === 'voiceEngine' && el.value === 'kokoro' && !hdReady) enableHD(); if (k === 'provider') hud();
    if (k === 'hands') $('#btnHand').classList.toggle('on', el.checked);
  };
}
$('#btnHand').classList.toggle('on', J.S.settings.hands !== false);
async function loadModels() {
  if (!J.S.settings.key) return;
  try {
    const r = await fetch(GROQ + '/models', { headers: { Authorization: 'Bearer ' + J.S.settings.key } }); if (!r.ok) return;
    const sel = $('#sModel'), have = new Set([...sel.options].map(o => o.value)), list = (await r.json()).data;
    available = new Set(list.map(m => m.id));
    [...sel.options].forEach(o => { if (!available.has(o.value)) o.remove(); });
    list.filter(m => !/whisper|tts|guard|orpheus|playai/i.test(m.id) && !have.has(m.id)).forEach(m => sel.add(new Option(m.id, m.id)));
    sel.value = J.S.settings.model;
  } catch {}
}
function renderFaces() {
  $('#faceList').innerHTML = J.S.faces.map(f => `<div class="item"><button class="del" data-face="${f.name}">✕</button><b>${f.name}</b> face saved</div>`).join('') || '<p class="empty">No face saved yet.</p>';
  $('#faceList').querySelectorAll('[data-face]').forEach(b => b.onclick = () => { J.S.faces = J.S.faces.filter(f => f.name !== b.dataset.face); J.save(); renderFaces(); });
}
$('#btnTestBridge').onclick = async () => { const r = String(await JT.runTool('pc_command', { action: 'info' }, J)); J.add('t', r); bridgeOk = /^Connected/.test(r); hud(); };
$('#btnExport').onclick = () => {
  const data = { ...J.S, settings: { ...J.S.settings, key: '', token: '' } };
  Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: `jarvis-brain-${new Date().toISOString().slice(0, 10)}.json` }).click();
};
$('#fImport').onchange = async e => {
  try { const d = JSON.parse(await e.target.files[0].text()); const keep = J.S.settings; J.S = { ...structuredClone(DEFAULT), ...d, settings: { ...DEFAULT.settings, ...d.settings, key: keep.key, token: keep.token } }; J.save(); J.add('t', 'Brain imported.'); }
  catch (err) { J.add('e', 'Import failed: ' + err.message); }
};
$('#btnClear').onclick = () => { J.S.history = []; J.save(); logEl.innerHTML = '<p class="empty center">Your conversation will appear here.</p>'; caption(''); heard(''); };

let tab = 'memory';
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b)); renderBrain(); });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function renderBrain() {
  const S = J.S, row = (title, body, del, pre) => `<div class="item"><button class="del" data-del="${esc(del)}">✕</button><b>${esc(title)}</b> ${esc(body)}${pre ? `<pre>${esc(pre)}</pre>` : ''}</div>`;
  const views = {
    memory: S.memory.map(m => row('', m.text, 'memory:' + m.id)),
    skills: S.skills.map(s => row(s.name, '', 'skills:' + s.name, s.instruction)),
    tools: S.tools.map(t => row(`${t.name} v${t.version}`, t.description, 'tools:' + t.name, t.code)),
    links: [...Object.entries(S.webhooks).map(([k, v]) => row('Webhook ' + k, v.description, 'webhooks:' + k)), ...Object.entries(S.connections).map(([k, v]) => row('API ' + k, `${v.description} ${v.base_url}`, 'connections:' + k))],
    notes: S.notes.map(n => row(n.title, n.tags, 'notes:' + n.id, n.body)),
    tasks: S.tasks.map(t => row(t.done ? '✓' : '○', `${t.text}${t.due ? ' (' + t.due + ')' : ''}`, 'tasks:' + t.id)),
  };
  const hint = { memory: 'Say "remember that…"', skills: 'Say "from now on, always…"', tools: 'Say "build a tool that…"', links: 'Say "save my Make webhook…"', notes: 'Say "take a note…"', tasks: 'Say "add a task…"' };
  $('#brainBody').innerHTML = views[tab].join('') || `<p class="empty">Nothing yet. ${hint[tab]}</p>`;
  $('#brainBody').querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    const [k, id] = b.dataset.del.split(/:(.*)/s);
    if (Array.isArray(S[k])) S[k] = S[k].filter(x => (x.id ?? x.name) !== id); else delete S[k][id];
    J.save(); renderBrain();
  });
}

/* ── HUD: clock, weather, tasks, system ── */
let bridgeOk = false;
function hud() {
  const open = J.S.tasks.filter(t => !t.done);
  $('#hudTasks').innerHTML = open.slice(0, 6).map(t => `<li>${esc(t.text)}</li>`).join('') || '<li class="none">Nothing open</li>';
  if (!J.brainEndpoint) return;
  $('#hudModel').textContent = J.activeBrain || (J.S.settings.provider === 'auto' ? 'Auto (free chain)' : J.S.settings.provider);
  $('#hudBridge').textContent = bridgeOk ? 'Linked' : 'Not linked'; $('#hudBridge').classList.toggle('ok', bridgeOk);
  $('#hudMem').textContent = `${J.S.memory.length} facts, ${J.S.skills.length} skills, ${J.S.tools.length} tools`;
}
function clock() {
  const d = new Date();
  $('#clock').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('#date').textContent = d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}
const WMO = c => c === 0 ? 'Clear' : c < 3 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c < 50 ? 'Fog' : c < 60 ? 'Drizzle' : c < 70 ? 'Rain' : c < 80 ? 'Snow' : c < 83 ? 'Showers' : 'Thunderstorm';
async function weather() {
  try { const w = await JT.BUILTIN.get_weather.run({ location: J.S.settings.city || 'Bangkok' });
    if (w.current) $('#wx').innerHTML = `<b>${Math.round(w.current.temperature_2m)}°</b>${esc(w.current.description || WMO(w.current.weather_code))}<br>${esc(w.place.split(',')[0])}`; } catch {}
}
async function bootSequence() {
  const lines = [['Voice systems', 'ready'], ['Memory', `${J.S.memory.length} facts, ${J.S.skills.length} skills`], ['Tool belt', `${Object.keys(JT.BUILTIN).length + J.S.tools.length} tools`],
    ['Vision', J.S.settings.vision ? 'standing by' : 'off'], ['Brain', J.S.settings.key ? model().split('/').pop() : 'no key yet'], ['', 'Ready when you are.']];
  const el = $('#bootLog'); if (!el) return; el.textContent = '';
  for (const [a, b] of lines) { el.innerHTML += (a ? `${esc(a)}${b ? ' ...... ' : ''}` : '') + (b ? `<b>${esc(b)}</b>` : '') + '\n'; await sleep(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260); }
}

/* ── Boot ── */
J.S.history.slice(-12).forEach(m => J.add(m.role === 'user' ? 'u' : 'a', m.content));
J.armReminders(); loadModels(); renderFaces(); hud(); clock(); setInterval(clock, 10000); weather(); setInterval(weather, 30 * 60000); bootSequence(); micBtn(); $('#keyForm').hidden = !!J.S.settings.key;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
