/* K.LINKO JARVIS — Face ID landing and lock.
   This device: your face must match the saved owner face AND pass the live-person checks.
   New device: the cloud server matches your face and releases the key to your encrypted brain. */
'use strict';
(() => {
  const $ = s => document.querySelector(s), st = () => J.S.settings;
  const CLOUD = 'https://jarvis-cloud-ce2b.onrender.com';
  fetch((J.S.settings.cloudUrl || CLOUD) + '/health').catch(() => {});      // wake the cloud now, while the camera starts
  const ring = $('#btnScan'), cam = $('#gateCam'), msg = $('#gateMsg'), gate = $('#boot');
  const steps = ['cam', 'face', 'open'];
  const step = (name, done = []) => document.querySelectorAll('.steps li').forEach(li => { li.classList.toggle('on', li.dataset.step === name || done.includes(li.dataset.step)); li.classList.toggle('done', done.includes(li.dataset.step)); });
  const say = t => { msg.textContent = t; };
  function fx(kind) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = new AC(), now = ctx.currentTime;
      const tones = kind === 'success' ? [[660, 0], [880, .11], [1175, .22]] : kind === 'error' ? [[220, 0], [165, .12]] : [[440, 0], [660, .09]];
      for (const [hz, offset] of tones) {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(hz, now + offset);
        gain.gain.setValueAtTime(.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(.055, now + offset + .018);
        gain.gain.exponentialRampToValueAtTime(.0001, now + offset + .13);
        osc.connect(gain); gain.connect(ctx.destination); osc.start(now + offset); osc.stop(now + offset + .14);
      }
      setTimeout(() => ctx.close().catch(() => {}), 650);
    } catch {}
  }
  const owner = () => st().owner || J.S.faces?.[0]?.name || '';
  const hasFace = () => (J.S.faces || []).length > 0;
  const hasBrain = () => !!(st().key || J.S.memory.length || hasFace() || st().ghToken);
  let busy = false, unlocked = false;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // Device that already knows JARVIS but has no face saved yet: let it start, Face ID can be added later
  if (hasBrain() && !hasFace()) { say('Tap to start'); }
  // once a face is enrolled, the only ways in are your face or the full cloud restore (GitHub token + phrase)
  const more = document.querySelector('#gateMore');
  if (hasFace()) more?.remove();                  // this device is already yours: no other way in here
  else if (more) { more.hidden = true; setTimeout(() => { if (!unlocked && more.isConnected) more.hidden = false; }, 60000); }   // new device: backup only if Face ID hasn't worked after a minute

  // ── live face-scan drawing: mesh dots over your face + a progress ring that fills as it recognises you
  const mesh = $('#gateMesh'), mx = mesh.getContext('2d');
  const progress = p => ring.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(2));
  function draw(V) {
    const S = mesh.clientWidth * (devicePixelRatio > 1 ? 1.5 : 1); if (mesh.width !== S) mesh.width = mesh.height = S;
    mx.clearRect(0, 0, S, S);
    const pts = V.face?.meshRaw, vid = V.video; if (!pts || !vid?.videoWidth) return;
    const a = vid.videoWidth / vid.videoHeight, w = a > 1 ? S * a : S, h = a > 1 ? S : S / a, ox = (S - w) / 2, oy = (S - h) / 2;
    mx.fillStyle = ring.classList.contains('ok') ? '#a0ffdc' : '#7fe9ff';
    for (let i = 0; i < pts.length; i += 4) { const [x, y] = pts[i]; mx.fillRect(S - (ox + x * w) - 1, oy + y * h - 1, 2.2, 2.2); }
  }

  async function camera() {
    step('cam'); ring.classList.add('cam'); J.scanning = true;
    J.onCamStream = v => { cam.srcObject = v.srcObject; cam.play().catch(() => {}); step('face', ['cam']); say('Getting the scanner ready…'); };
    if (J.vision?.video) J.onCamStream(J.vision.video); else say('Starting camera…');
    const V = J.vision?.ready ? J.vision : await startEyes();
    if (!V?.video) throw new Error('Camera not available');
    cam.srcObject = V.video.srcObject; cam.play().catch(() => {});
    const prev = J.onVision; J.onVision = v => { prev?.(v); if (J.scanning) draw(v); };
    return V;
  }

  // One continuous scan — no restarts, no repeated messages. Liveness uses the best of the last frames
  // (a single dark or blurry frame on a phone camera should not fail you).
  const guard = window.JarvisFaceGuard;
  const observe = V => guard.observe(V);
  const liveOk = V => observe(V).live;
  const tip = (V, t) => !V.present ? (t > 12 ? 'Move your face into the circle' : 'Look at the camera')
    : V.identity?.name === 'unknown' ? 'Face not recognised' : !liveOk(V) ? 'Hold still…' : 'Scanning…';

  async function scanLocal(V) {
    let good = 0; const started = Date.now();
    for (let t = 0; !unlocked && Date.now() - started < 20000; t++) {
      await sleep(90); if (document.hidden) { await sleep(350); continue; }
      const sample = observe(V);
      if (sample.fresh) {
        if (guard.matches(V, owner(), sample.live)) good++;
        else good = 0;
      }
      const id = V.identity;
      progress(V.present ? 0.2 + Math.min(1, (id?.score || 0) / 0.7) * 0.55 + Math.min(good, 2) * 0.12 : 0);
      if (good >= 2) return true;
      say(tip(V, t));
    }
    say('Could not verify yet. Improve lighting and try again.');
    return false;
  }

  let lastAsk = 0;
  async function scanRemote(V) {
    const url = st().cloudUrl || CLOUD; const started = Date.now(); let lastFrame = 0;
    for (let t = 0; !unlocked && Date.now() - started < 60000; t++) {
      const embs = [], liveness = [];
      while (embs.length < 2) {
        await sleep(120); if (document.hidden) { await sleep(500); continue; }
        const sample = observe(V);
        if (sample.fresh && V.present && V.embedding && sample.live && V.frameAt !== lastFrame) { embs.push(V.embedding); liveness.push([V.live, V.real]); lastFrame = V.frameAt; }
        progress(V.present ? 0.25 + embs.length * 0.2 : 0); if (embs.length < 2) say(tip(V, t++));
      }
      const wait = 10000 - (Date.now() - lastAsk); if (wait > 0) { say('Scanning…'); await sleep(wait); }   // the cloud allows 6 checks a minute
      lastAsk = Date.now(); say('Checking with your cloud…'); progress(0.75);
      try {
        const challengeResponse = await fetch(url + '/vault/challenge', { method: 'POST', signal: AbortSignal.timeout(10000) });
        if (!challengeResponse.ok) { say('Cloud challenge unavailable…'); await sleep(1200); continue; }
        const challenge = await challengeResponse.json();
        const r = await fetch(url + '/vault/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ challengeId: challenge.challengeId, embeddings: embs, live: Math.min(...liveness.map(x => x[0])), real: Math.min(...liveness.map(x => x[1])) }), signal: AbortSignal.timeout(45000) });
        if (r.ok) { const k = await r.json(); say('Opening your brain…'); progress(0.9); await J.openWithKey(k.gistId, k.brainKey, k.raw); return true; }
        say(r.status === 403 ? 'Face not recognised' : 'Waking your cloud…');
      } catch { say('Waking your cloud…'); }
    }
    say('Cloud verification timed out. Try again when connected.'); return false;
  }

  async function scan() {
    if (busy) return; busy = true; ring.classList.remove('bad', 'ok');
    try {
      if (unlocked || (hasBrain() && !hasFace()) || ring.classList.contains('ok')) return enter();
      guard.reset(); fx('start');
      const V = await camera();
      const r = hasFace() ? await scanLocal(V) : await scanRemote(V);
      if (r) { fx('success'); learn(V); ring.classList.add('ok'); progress(1); step('open', steps); say(`Welcome back${owner() ? ', ' + owner() : ''}`); await sleep(500); return enter(); }
    } catch (e) { fx('error'); ring.classList.add('bad'); say(e.message || 'Scanner unavailable. Check camera permission.'); }
    finally { busy = false; J.scanning = false; mx.clearRect(0, 0, mesh.width, mesh.height); }
  }
  // Each successful unlock teaches JARVIS your face in today's light (kept to the newest 24 samples)
  function learn(V) {
    try {
      const me = J.S.faces.find(f => f.name === owner()); if (!me || !V.embedding) return;
      me.embs = [...me.embs, V.embedding].slice(-24); J.markVaultDirty?.(); J.save();
    } catch {}
  }
  function enter() { unlocked = true; lockedAt = 0; ring.classList.remove('cam'); if (!gate.dataset.woke) { gate.dataset.woke = '1'; wake(); } else gate.classList.add('gone'); }
  ring.onclick = scan;

  // Lock again after 15 minutes in the background
  let lockedAt = 0, hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (unlocked && hasFace() && Date.now() - hiddenAt > 15 * 60e3) {
      unlocked = false; lockedAt = Date.now(); try { J.stopSpeaking(); setMic(false); } catch {}
      ring.classList.remove('ok', 'bad'); progress(0); step(''); gate.classList.remove('gone'); scan();
    }
  });
  step('');
  // Face ID style: start scanning as soon as JARVIS opens
  setTimeout(() => { if (!busy && !unlocked) scan(); }, 0);
})();
