/* K.LINKO JARVIS — self-learning.
   1) Daily research (GitHub worker, free search + keyless AI) → briefing, insights, new skills, money and tool ideas.
   2) Reflection: every few messages JARVIS extracts lasting facts and rules from the conversation by itself. */
'use strict';
(() => {
  const B = JT.BUILTIN, st = () => J.S.settings, S_ = d => ({ type: 'string', description: d });
  const fn = (name, description, properties = {}, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
  const RAW = 'https://raw.githubusercontent.com/khalil203/khalil203/main/cloud/github-worker/', WORKER_V = 2;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => dec.decode(Uint8Array.from(atob(s.replace(/\n/g, '')), c => c.charCodeAt(0)));
  async function gh(method, path, body) {
    const r = await fetch('https://api.github.com' + path, { method, headers: { Authorization: 'Bearer ' + st().ghToken, Accept: 'application/vnd.github+json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 204) return {}; const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`GitHub ${r.status}: ${d.message || ''}`); return d;
  }
  let repo = '';
  const workerRepo = async () => repo || (repo = (await gh('GET', '/user')).login + '/jarvis-cloud');
  const readFile = async path => { const f = await gh('GET', `/repos/${await workerRepo()}/contents/${path}`); return { text: unb64(f.content), sha: f.sha }; };
  const writeFile = async (path, text, message) => { let sha; try { sha = (await readFile(path)).sha; } catch {} await gh('PUT', `/repos/${await workerRepo()}/contents/${path}`, { message, content: b64(enc.encode(text)), sha }); };

  // keep the learning worker files up to date in the private repo
  async function upgradeWorker() {
    if (+localStorage.getItem('jarvis.workerV') >= WORKER_V) return;
    for (const f of ['.github/workflows/learn.yml', 'scripts/learn.py']) await writeFile(f, await (await fetch(RAW + f)).text(), 'JARVIS learning upgrade');
    try { await readFile('learn.json'); } catch { await writeFile('learn.json', await (await fetch(RAW + 'learn.json')).text(), 'JARVIS learning topics'); }
    localStorage.setItem('jarvis.workerV', String(WORKER_V));
  }

  // take in what the daily job learned
  async function ingest(announce) {
    let k; try { k = JSON.parse((await readFile('knowledge/latest.json')).text); } catch { return null; }
    if (!k?.date || J.S.lastLearned === k.date) return k;
    for (const sk of (k.skills || []).slice(0, 4)) if (sk.name && sk.instruction) {
      const name = 'auto-' + String(sk.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
      J.S.skills = J.S.skills.filter(x => x.name !== name).concat({ name, instruction: sk.instruction, ts: k.date, auto: true });
    }
    J.S.skills = [...J.S.skills.filter(x => !x.auto), ...J.S.skills.filter(x => x.auto).slice(-20)];          // keep the newest 20 learned skills
    const have = new Set(J.S.memory.map(m => m.text));
    for (const t of (k.insights || []).slice(0, 8)) { const text = `(learned ${k.date}) ${t}`; if (!have.has(text)) J.S.memory.push({ id: JT.uid(), text, ts: new Date().toISOString(), auto: true }); }
    J.S.memory = [...J.S.memory.filter(m => !m.auto), ...J.S.memory.filter(m => m.auto).slice(-60)];
    const body = [k.briefing, k.money_ideas?.length ? '\nMoney ideas:\n- ' + k.money_ideas.join('\n- ') : '', k.tool_ideas?.length ? '\nTool ideas:\n- ' + k.tool_ideas.join('\n- ') : '', k.sources?.length ? '\nSources:\n' + k.sources.join('\n') : ''].join('\n');
    J.S.notes.unshift({ id: JT.uid(), title: `Daily briefing ${k.date}`, body, tags: 'briefing,learned', ts: new Date().toISOString() });
    J.S.notes = [...J.S.notes.filter(n => !/^Daily briefing/.test(n.title)), ...J.S.notes.filter(n => /^Daily briefing/.test(n.title)).slice(0, 14)];
    J.S.lastLearned = k.date; J.S.lastBriefing = String(k.briefing || '').slice(0, 700); J.save();
    J.add('t', `Learned today: ${(k.skills || []).length} skills, ${(k.insights || []).length} insights, ${(k.money_ideas || []).length} money ideas.`);
    if (announce) J.say?.(`I learned ${(k.skills || []).length} new skills and ${(k.money_ideas || []).length} money ideas overnight. Ask me for today's briefing.`);
    return k;
  }

  async function start() {
    if (!st().ghToken) return;
    try { await upgradeWorker(); } catch (e) { console.warn('learning upgrade', e.message); }
    try { await ingest(false); } catch {}
  }
  setTimeout(start, 6000);
  document.querySelector('#btnWake')?.addEventListener('click', () => setTimeout(() => ingest(true).catch(() => {}), 15000));

  B.learn_now = {
    def: fn('learn_now', 'Research a topic on the web right now in the cloud and learn from it (new skills, insights, money ideas). Takes about 2 minutes; results arrive automatically.', { topic: S_('What to learn about') }, ['topic']),
    run: async ({ topic }) => {
      if (!st().ghToken) return 'Add the GitHub token first.';
      await upgradeWorker();
      await gh('POST', `/repos/${await workerRepo()}/actions/workflows/learn.yml/dispatches`, { ref: 'main', inputs: { topic } });
      setTimeout(() => ingest(true).catch(() => {}), 150000); setTimeout(() => ingest(true).catch(() => {}), 300000);
      return `Started researching "${topic}". I will add what I learn in a few minutes.`;
    },
  };
  B.learn_topics = {
    def: fn('learn_topics', 'See or change the topics JARVIS studies every morning.', { add: S_('Topic to add'), remove: S_('Topic to remove') }),
    run: async ({ add, remove }) => {
      await upgradeWorker(); const f = await readFile('learn.json'), c = JSON.parse(f.text);
      if (add) c.topics = [...new Set([...c.topics, add])];
      if (remove) c.topics = c.topics.filter(t => t.toLowerCase() !== String(remove).toLowerCase());
      if (add || remove) await writeFile('learn.json', JSON.stringify(c, null, 2), 'JARVIS topics');
      return 'Daily topics: ' + c.topics.join('; ');
    },
  };
  B.todays_briefing = {
    def: fn('todays_briefing', 'What JARVIS learned in its latest daily research: briefing, money ideas, tool ideas, new skills.'),
    run: async () => (await ingest(false)) || 'No briefing yet. The first one arrives tomorrow morning, or use learn_now.',
  };

  /* ── Reflection: remember lasting facts and rules from conversation without being told ── */
  let turns = 0, reflecting = false;
  J.onTurn = () => { if (++turns % 6 === 0) reflect().catch(() => {}); };
  async function reflect() {
    if (reflecting || !J.llmText) return; reflecting = true;
    try {
      const convo = J.S.history.slice(-12).map(m => `${m.role}: ${String(m.content).slice(0, 400)}`).join('\n');
      const known = J.S.memory.slice(-40).map(m => m.text).join('\n') + '\n' + J.S.skills.map(s => s.name).join(', ');
      const out = await J.llmText(`From this conversation, extract only NEW lasting things worth remembering about Linko, his businesses, customers, goals and preferences, and any standing rule he gave ("always", "from now on", "never").
Already known:\n${known}\n\nConversation:\n${convo}\n\nReturn ONLY JSON: {"facts": ["..."], "rules": [{"name": "short-name", "instruction": "..."}]}. Use empty lists if nothing new. Never store passwords, keys or card numbers.`);
      const j = JSON.parse((out.match(/\{[\s\S]*\}/) || ['{}'])[0]);
      const have = new Set(J.S.memory.map(m => m.text.toLowerCase()));
      (j.facts || []).slice(0, 5).forEach(t => { if (t && !have.has(t.toLowerCase()) && !/password|api key|token|card number/i.test(t)) J.S.memory.push({ id: JT.uid(), text: t, ts: new Date().toISOString() }); });
      (j.rules || []).slice(0, 3).forEach(r => { if (r?.name && r.instruction) J.S.skills = J.S.skills.filter(x => x.name !== r.name).concat({ name: r.name, instruction: r.instruction, ts: new Date().toISOString() }); });
      if ((j.facts || []).length || (j.rules || []).length) { J.save(); J.add('t', `Remembered ${(j.facts || []).length} new facts${(j.rules || []).length ? ' and ' + j.rules.length + ' rules' : ''}.`); }
    } finally { reflecting = false; }
  }
})();
