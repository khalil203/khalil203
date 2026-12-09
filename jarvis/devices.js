/* K.LINKO JARVIS — your devices, linked through your own cloud server.
   Every JARVIS that can control its machine (desktop app on Mac/Windows/Linux, Android app) waits for commands;
   any JARVIS on any device or browser can list them and send commands (files, open, run…).
   Auth: your private cloud token. Commands that change things are confirmed on the device that sends them. */
'use strict';
(() => {
  const B = JT.BUILTIN, st = () => J.S.settings, S_ = d => ({ type: 'string', description: d });
  const fn = (name, description, properties = {}, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
  const CLOUD = () => (st().cloudUrl || 'https://jarvis-cloud-ce2b.onrender.com').replace(/\/$/, '');
  const hdr = () => ({ 'X-Jarvis-Token': st().cloudToken || '', 'Content-Type': 'application/json' });
  const native = () => !!window.Capacitor?.isNativePlatform?.();
  const desktop = () => /Electron/i.test(navigator.userAgent);
  const myName = () => st().deviceName || (native() ? 'Android phone' : /Mac/i.test(navigator.platform) ? 'Mac' : /Win/i.test(navigator.platform) ? 'Windows PC' : 'Linux PC');
  J.deviceName = myName;

  // ── this device serves commands (only devices that can actually control themselves)
  let serving = false;
  async function serve() {
    if (serving || !(native() || desktop()) || !st().cloudToken) return; serving = true;
    const name = myName(), platform = native() ? 'android' : navigator.platform;
    let hello = 0;
    while (st().cloudToken) {
      try {
        if (Date.now() - hello > 60000) { hello = Date.now(); await fetch(CLOUD() + '/relay/hello', { method: 'POST', headers: hdr(), body: JSON.stringify({ device: name, platform }) }); }
        const r = await fetch(`${CLOUD()}/relay/next?device=${encodeURIComponent(name)}&wait=25`, { headers: hdr(), signal: AbortSignal.timeout(40000) });
        if (r.status === 401) { await new Promise(r => setTimeout(r, 300000)); continue; }
        const c = await r.json();
        if (c.id) {
          J.add?.('t', `Remote command: ${c.action} ${String(c.arg).slice(0, 60)}`);
          const out = await JT.runTool('pc_command', { action: c.action, arg: c.arg, content: c.content, _relayed: true }, J);
          await fetch(CLOUD() + '/relay/result', { method: 'POST', headers: hdr(), body: JSON.stringify({ id: c.id, out: String(out) }) });
        }
      } catch { await new Promise(r => setTimeout(r, 5000)); }
    }
    serving = false;
  }
  (J.wakeHooks ||= []).push(serve); setTimeout(serve, 4000); setInterval(serve, 60000);

  // ── tools for any device
  B.device_list = {
    def: fn('device_list', 'List Linko\'s linked devices (computers with the JARVIS desktop app, phones with the JARVIS Android app) and whether they are online.', {}),
    run: async () => {
      if (!st().cloudToken) return 'No cloud server linked yet, so devices cannot be reached remotely. Use cloud_setup first.';
      const r = await fetch(CLOUD() + '/relay/devices', { headers: hdr() }); if (!r.ok) return `Cloud error ${r.status}.`;
      const d = await r.json(); return d.length ? `This device: ${myName()}\n` + d.map(x => `${x.device} (${x.platform || '?'}) — ${x.online ? 'online' : 'offline'}`).join('\n') : 'No devices linked yet. Open the JARVIS desktop app on a computer or the Android app on a phone and they appear here.';
    },
  };
  B.device_command = {
    def: fn('device_command', 'Control ANOTHER of Linko\'s devices remotely (e.g. his Mac from his phone). Same actions as pc_command: run, open, read_file, write_file, delete (to recoverable trash), move, copy, mkdir, search, list_dir, info, clipboard_get, clipboard_set. Check names with device_list. For the device you are on, use pc_command.',
      { device: S_('Device name from device_list'), action: S_('Action'), arg: S_('Command, path or URL'), content: S_('Text, or destination for move/copy') }, ['device', 'action']),
    run: async ({ device, action, arg = '', content = '' }, J) => {
      if (!st().cloudToken) return 'No cloud server linked yet. Use cloud_setup first.';
      if (device === myName()) return JT.runTool('pc_command', { action, arg, content }, J);
      if (['run', 'write_file', 'delete', 'move'].includes(action) && !await J.confirm(`On ${device}: ${action} ${arg}${content && action !== 'write_file' ? ' → ' + content : ''}?`)) return 'User declined.';
      const r = await fetch(CLOUD() + '/relay/cmd', { method: 'POST', headers: hdr(), body: JSON.stringify({ device, action, arg, content }), signal: AbortSignal.timeout(90000) });
      const d = await r.json().catch(() => ({})); return r.ok ? String(d.out).slice(0, 6000) : (d.detail || `Cloud error ${r.status}.`);
    },
  };
})();
