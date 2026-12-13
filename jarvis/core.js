/* K.LINKO JARVIS — holographic voice core (canvas, original design).
   A rotating particle sphere that breathes, listens, thinks and speaks.
   API (kept from the old face): Face.mood(m) · look(x,y) · untrack() · talk(level) · scan(on) · recognized(on) */
'use strict';
(() => {
  const cv = document.getElementById('core'), g = cv.getContext('2d');
  const weak = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4 || /Android|iPhone|iPad/.test(navigator.userAgent);
  const N = weak ? 450 : 900, pts = [];          // lighter animation on phones and older computers
  const GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) { const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), a = i * GA; pts.push([Math.cos(a) * r, y, Math.sin(a) * r, Math.random()]); }
  const MOOD = {        // speed, spread, hue shift, brightness
    sleeping:  { spd: .1,  amp: .02, warm: 0,  lum: .6 },
    idle:      { spd: .25, amp: .04, warm: 0,  lum: .9 },
    neutral:   { spd: .25, amp: .04, warm: 0,  lum: .9 },
    listening: { spd: .35, amp: .07, warm: 0,  lum: 1 },
    thinking:  { spd: 1.6, amp: .1,  warm: 0,  lum: .95 },
    speaking:  { spd: .4,  amp: .05, warm: 0,  lum: 1 },
    happy:     { spd: .35, amp: .06, warm: .35, lum: 1 },
    sad:       { spd: .15, amp: .03, warm: -.2, lum: .6 },
    angry:     { spd: .5,  amp: .08, warm: .8, lum: .9 },
    surprised: { spd: .6,  amp: .14, warm: .2, lum: 1.1 },
  };
  const cur = { ...MOOD.sleeping, tx: 0, ty: 0, talk: 0 }, tgt = { ...MOOD.sleeping, tx: 0, ty: 0 };
  let moodName = 'sleeping', talkT = 0, scanning = false, recog = false, rot = 0, t = 0, tracked = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const size = () => { const r = cv.getBoundingClientRect(), d = Math.min(weak ? 1 : 1.5, devicePixelRatio || 1); cv.width = r.width * d; cv.height = r.height * d; };
  new ResizeObserver(size).observe(cv); size();

  const col = (a, warm) => warm > 0 ? `rgba(${127 + warm * 128 | 0},${233 - warm * 60 | 0},${255 - warm * 160 | 0},${a})` : `rgba(${127 + warm * 60 | 0},${233 + warm * 40 | 0},255,${a})`;

  function frame(ms) {
    const dt = Math.min(.05, ms / 1000 - t || .016); t = ms / 1000;
    const k = reduce ? 1 : Math.min(1, dt * 4);
    for (const p of ['spd', 'amp', 'warm', 'lum', 'tx', 'ty']) cur[p] += (tgt[p] - cur[p]) * k;
    cur.talk += (talkT - cur.talk) * Math.min(1, dt * 16);
    rot += dt * cur.spd * (reduce ? .2 : 1);
    const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, R = Math.min(W * .31, H * .3);
    g.clearRect(0, 0, W, H);

    // soft glow behind
    const gl = g.createRadialGradient(cx, cy, R * .2, cx, cy, R * 1.6);
    gl.addColorStop(0, col(.16 * cur.lum, cur.warm)); gl.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gl; g.fillRect(0, 0, W, H);

    // sphere
    const ry = rot + cur.tx * .6, rx = .35 + cur.ty * .4 + Math.sin(t * .3) * .05;
    const cyr = Math.cos(ry), syr = Math.sin(ry), cxr = Math.cos(rx), sxr = Math.sin(rx);
    const scanY = scanning ? Math.sin(t * 2.2) : 9;
    for (const [x0, y0, z0, n] of pts) {
      const wob = 1 + cur.amp * Math.sin(t * 2 + n * 12 + y0 * 4) + cur.talk * .22 * Math.sin(t * 14 + y0 * 9 + n * 6) ** 2;
      let x = x0 * wob, y = y0 * wob, z = z0 * wob;
      const x1 = x * cyr - z * syr, z1 = x * syr + z * cyr;
      const y2 = y * cxr - z1 * sxr, z2 = y * sxr + z1 * cxr;
      const depth = (z2 + 1.3) / 2.3;
      const near = Math.abs(y0 - scanY) < .06;
      const a = Math.min(1, (near ? 1 : .25 + .85 * depth) * cur.lum);
      const s = (near ? 2.4 : .9 + depth * 1.9) * Math.max(1, W / 700);
      g.fillStyle = near ? `rgba(220,255,255,${a})` : col(a, cur.warm);
      g.fillRect(cx + x1 * R - s / 2, cy + y2 * R - s / 2, s, s);
    }

    // rings: clock seconds (outer), voice level (inner)
    const now = new Date(), sec = now.getSeconds() + now.getMilliseconds() / 1000;
    g.lineWidth = W / 600; g.strokeStyle = col(.35, cur.warm);
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * Math.PI * 2 - Math.PI / 2, long = i % 5 === 0, on = i <= sec;
      const r1 = R * 1.42, r2 = r1 + (long ? R * .07 : R * .035);
      g.strokeStyle = col(on ? .7 : .15, cur.warm);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
    }
    const lvl = Math.max(cur.talk, Face._mic || 0);
    g.lineWidth = W / 260; g.strokeStyle = col(.85, cur.warm);
    g.beginPath(); g.arc(cx, cy, R * 1.3, -Math.PI / 2 - lvl * Math.PI, -Math.PI / 2 + lvl * Math.PI); g.stroke();
    g.lineWidth = W / 900; g.strokeStyle = col(.25, cur.warm);
    g.beginPath(); g.arc(cx, cy, R * 1.3, 0, 7); g.stroke();
    // orbiting arc while thinking
    if (moodName === 'thinking') { g.lineWidth = W / 350; g.strokeStyle = col(.9, cur.warm); g.beginPath(); g.arc(cx, cy, R * 1.2, t * 3, t * 3 + 1.1); g.stroke(); g.beginPath(); g.arc(cx, cy, R * 1.2, t * 3 + Math.PI, t * 3 + Math.PI + 1.1); g.stroke(); }
    // recognized: small lock marks at four points
    if (recog) { g.fillStyle = 'rgba(160,255,220,.9)'; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.fillRect(cx + Math.cos(a) * R * 1.3 - 3, cy + Math.sin(a) * R * 1.3 - 3, 6, 6); } }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.Face = {
    _mic: 0,
    get _tracked() { return tracked; },
    mood(m) { moodName = MOOD[m] ? m : 'idle'; Object.assign(tgt, MOOD[moodName]); },
    get current() { return moodName; },
    look(x, y) { tracked = true; tgt.tx = Math.max(-1, Math.min(1, x)); tgt.ty = Math.max(-1, Math.min(1, y)); },
    untrack() { tracked = false; tgt.tx = 0; tgt.ty = 0; },
    talk(v) { talkT = v; },
    scan(on) { scanning = on; },
    recognized(on) { recog = on; },
  };
})();
