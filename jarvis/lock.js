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
  const owner = () => st().owner || J.S.faces?.[0]?.name || '';
  const hasFace = () => (J.S.faces || []).length > 0;
  const hasBrain = () => !!(st().key || J.S.memory.length || hasFace() || st().ghToken);
  let busy = false, unlocked = false, retry = 0;

  // Device that already knows JARVIS but has no face saved yet: let it start, Face ID can be added later
  if (hasBrain() && !hasFace()) { say('Tap to start'); }
  // once a face is enrolled, the only ways in are your face or the full cloud restore (GitHub token + phrase)
  const more = document.querySelector('#gateMore'); let fails = 0;
  if (hasFace()) more?.remove();                  // this device is already yours: no other way in here
  else if (more) more.hidden = true;              // new device: other ways in only appear if Face ID keeps failing
  if (sessionStorage.getItem('jarvis.justUnlocked')) { sessionStorage.removeItem('jarvis.justUnlocked'); ring.classList.add('ok'); step('open', steps); say(`Welcome back${owner() ? ', ' + owner() : ''}. Tap to enter`); }

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function camera() {
    step('cam'); say('Starting camera…'); ring.classList.add('cam');
    J.scanning = true;
    J.onCamStream = v => { cam.srcObject = v.srcObject; cam.play().catch(() => {}); say('Look at the camera'); step('face', ['cam']); };
    if (J.vision?.video) J.onCamStream(J.vision.video);
    const V = J.vision?.ready ? J.vision : await startEyes();
    if (!V?.video) throw new Error('Camera not available');
    cam.srcObject = V.video.srcObject; cam.play().catch(() => {});
    return V;
  }

  async function scanLocal(V) {
    step('face', ['cam']); say('Look at the camera');
    let good = 0;
    for (let t = 0; t < 70; t++) {                    // about 20 seconds
      await sleep(300);
      if (!V.present) { if (t > 10) say('Move into the light'); good = 0; continue; }
      const id = V.identity, liveOk = V.live >= 0.5 && V.real >= 0.5;
      if (id?.name === owner() && id.score >= 0.55 && liveOk) { if (++good >= 2) return true; }
      else if (id && id.name === 'unknown' && t > 8) { good = 0; say('Face not recognised'); }
      else if (!liveOk && t > 8) say('Hold still, checking it is really you');
    }
    return false;
  }

  async function scanRemote(V) {
    step('face', ['cam']); say('Look at the camera');
    const embs = [];
    for (let t = 0; t < 70 && embs.length < 3; t++) {
      await sleep(300);
      if (V.present && V.embedding && V.live >= 0.5 && V.real >= 0.5) embs.push(V.embedding);
    }
    if (!embs.length) return false;
    say('Checking with your cloud…');
    const url = st().cloudUrl || CLOUD;
    for (let tries = 0; tries < 12; tries++) {     // the free server may need up to a minute to wake up
      try {
        const r = await fetch(url + '/vault/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ embeddings: embs, live: V.live, real: V.real }), signal: AbortSignal.timeout(30000) });
        if (r.status === 403 || r.status === 429) { say((await r.json().catch(() => ({}))).detail || 'Face not recognised'); return false; }
        if (r.ok) { const k = await r.json(); say('Opening your brain…'); await J.openWithKey(k.gistId, k.brainKey, k.raw); return 'reload'; }
      } catch {}
      say('Waking your cloud…'); await sleep(7000);
    }
    say('Your cloud is not answering. Try again in a minute.'); return false;
  }

  async function scan() {
    if (busy) return; busy = true; ring.classList.remove('bad', 'ok');
    try {
      if (unlocked || (hasBrain() && !hasFace()) || ring.classList.contains('ok')) return enter();
      const V = await camera();
      const r = hasFace() ? await scanLocal(V) : await scanRemote(V);
      if (r === 'reload') { sessionStorage.setItem('jarvis.justUnlocked', '1'); return location.reload(); }
      if (r) { learn(V); ring.classList.add('ok'); step('open', steps); say(`Welcome back${owner() ? ', ' + owner() : ''}`); await sleep(600); return enter(); }
      ring.classList.add('bad'); step('face', ['cam']); if (++fails >= 3 && more?.isConnected) more.hidden = false; if (!/not|light|cloud/i.test(msg.textContent)) say('No match yet. Trying again…');
      retry = setTimeout(() => { if (!unlocked && !document.hidden) scan(); }, 2500);          // keep trying by itself
    } catch (e) { ring.classList.add('bad'); say(e.message); }
    finally { busy = false; J.scanning = false; }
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
      ring.classList.remove('ok', 'bad'); step(''); gate.classList.remove('gone'); scan();
    }
  });
  step('');
  // Face ID style: start scanning as soon as JARVIS opens
  if (!sessionStorage.getItem('jarvis.justUnlocked')) setTimeout(() => { if (!busy && !unlocked) scan(); }, 300);
  else setTimeout(() => { if (!unlocked) enter(); }, 400);          // just restored from the cloud: go straight in
})();
