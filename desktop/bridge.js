/* Built-in laptop bridge: same API as bridge/jarvis_bridge.py, no Python needed. Local only, token protected. */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { exec } = require('child_process');
const { shell, clipboard, app } = require('electron');
const PORT = 8765, ORIGINS = new Set(['https://khalil203.github.io']), MAX = 8000;
const clip = s => (s = String(s ?? '')).length > MAX ? s.slice(0, MAX) + '\n...[cut]' : s;
const home = p => path.resolve(String(p || '~').replace(/^~(?=$|\/|\\)/, os.homedir()));

function tokenFile() { return path.join(app.getPath('userData'), 'bridge-token'); }
function getToken() {
  try { return fs.readFileSync(tokenFile(), 'utf8').trim(); } catch {}
  const t = crypto.randomBytes(18).toString('base64url'); fs.mkdirSync(path.dirname(tokenFile()), { recursive: true }); fs.writeFileSync(tokenFile(), t); return t;
}

async function handle(action, arg, content) {
  switch (action) {
    case 'info': return `Connected to ${os.hostname()} — ${os.type()} ${os.release()}, ${os.cpus().length} CPU, ${Math.round(os.totalmem() / 2 ** 30)} GB RAM, home ${os.homedir()} (JARVIS desktop app)`;
    case 'run': return new Promise(res => exec(arg, { cwd: os.homedir(), timeout: 120000, maxBuffer: 4e6, shell: process.platform === 'win32' ? undefined : (process.env.SHELL || '/bin/sh') },
      (err, out, errOut) => res(clip(`exit ${err ? err.code ?? 1 : 0}\n${out}\n${errOut}`.trim()))));
    case 'open': if (/^https?:\/\//.test(arg)) { await shell.openExternal(arg); return 'Opened ' + arg; }
      if (fs.existsSync(home(arg))) { const e = await shell.openPath(home(arg)); return e || 'Opened ' + arg; }
      return new Promise(res => exec(process.platform === 'darwin' ? `open -a ${JSON.stringify(arg)}` : process.platform === 'win32' ? `start "" ${JSON.stringify(arg)}` : arg, e => res(e ? 'Could not open ' + arg : 'Opened ' + arg)));
    case 'read_file': return clip(fs.readFileSync(home(arg), 'utf8'));
    case 'write_file': fs.mkdirSync(path.dirname(home(arg)), { recursive: true }); fs.writeFileSync(home(arg), content ?? ''); return `Wrote ${String(content ?? '').length} chars to ${home(arg)}`;
    case 'list_dir': return clip(fs.readdirSync(home(arg || '~'), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).map(d => (d.isDirectory() ? '[dir] ' : '') + d.name).join('\n'));
    case 'delete': {   // moved to ~/JARVIS-Trash so it can be recovered
      const src = home(arg); if (!fs.existsSync(src) || src === os.homedir() || src === path.parse(src).root) return `Not deleted: ${src} does not exist or is protected.`;
      const trash = path.join(os.homedir(), 'JARVIS-Trash'); fs.mkdirSync(trash, { recursive: true });
      const dest = path.join(trash, `${Date.now()}-${path.basename(src)}`); fs.renameSync(src, dest); return `Moved ${src} to ${dest} (recoverable).`;
    }
    case 'move': fs.mkdirSync(path.dirname(home(content)), { recursive: true }); fs.renameSync(home(arg), home(content)); return 'Moved to ' + home(content);
    case 'copy': fs.mkdirSync(path.dirname(home(content)), { recursive: true }); fs.cpSync(home(arg), home(content), { recursive: true }); return 'Copied to ' + home(content);
    case 'mkdir': fs.mkdirSync(home(arg), { recursive: true }); return 'Folder ready: ' + home(arg);
    case 'search': {
      const q = String(content || '').toLowerCase(), out = [], walk = d => { if (out.length >= 100) return; let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
        for (const e of es) { if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'Library') continue; const p = path.join(d, e.name); if (e.name.toLowerCase().includes(q)) out.push(p); if (e.isDirectory()) walk(p); } };
      walk(home(arg || '~')); return clip(out.slice(0, 100).join('\n') || 'No matches.');
    }
    case 'clipboard_get': return clip(clipboard.readText());
    case 'clipboard_set': clipboard.writeText(content ?? ''); return 'Clipboard set.';
    default: return 'Unknown action ' + action;
  }
}

function start() {
  const TOKEN = getToken();
  const server = http.createServer((req, res) => {
    const o = req.headers.origin || '';
    if (ORIGINS.has(o)) { res.setHeader('Access-Control-Allow-Origin', o); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Jarvis-Token, Authorization'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); res.setHeader('Access-Control-Allow-Private-Network', 'true'); }
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const reply = (c, t) => { res.writeHead(c, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(t); };
    if (req.url.startsWith('/ollama/')) {                 // local AI proxy: page -> bridge -> Ollama (no CORS setup needed)
      const auth = String(req.headers.authorization || '').replace(/^Bearer /, ''), g = Buffer.from(auth), w = Buffer.from(TOKEN);
      if (g.length !== w.length || !crypto.timingSafeEqual(g, w)) return reply(401, 'Bad token.');
      const up = http.request({ host: '127.0.0.1', port: 11434, path: req.url.slice(7), method: req.method, headers: { 'content-type': req.headers['content-type'] || 'application/json' } }, ur => {
        res.writeHead(ur.statusCode, { 'Content-Type': ur.headers['content-type'] || 'application/json' }); ur.pipe(res);
      });
      up.on('error', () => reply(502, JSON.stringify({ error: { message: 'Local AI is not running. Install Ollama from ollama.com and run: ollama pull qwen3:8b' } })));
      return req.pipe(up);
    }
    if (req.method !== 'POST' || req.url !== '/cmd') return reply(404, 'not found');
    const got = Buffer.from(String(req.headers['x-jarvis-token'] || '')), want = Buffer.from(TOKEN);
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return reply(401, 'Bad token.');
    let body = ''; req.on('data', d => { body += d; if (body.length > 2e7) req.destroy(); });
    req.on('end', async () => { try { const d = JSON.parse(body || '{}'); reply(200, await handle(d.action, d.arg, d.content)); } catch (e) { reply(200, 'Error: ' + e.message); } });
  });
  server.on('error', e => console.error('bridge:', e.message));
  server.listen(PORT, '127.0.0.1');
  return { url: `http://127.0.0.1:${PORT}`, token: TOKEN };
}
module.exports = { start, handle };
