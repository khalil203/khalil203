/* K.LINKO JARVIS — animated robot face (canvas, no assets).
   API: Face.mood(name) · Face.look(x,y in -1..1) · Face.talk(level 0..1) · Face.scan(on) · Face.recognized(bool) · Face.sleep(bool) */
'use strict';
(() => {
  const cv = document.getElementById('face'), g = cv.getContext('2d');
  const MOODS = {
    neutral:   { open: 1,    tilt: 0,     smile: .18, happy: 0,  glow: 1 },
    happy:     { open: .8,   tilt: 0,     smile: .85, happy: .9, glow: 1.15 },
    sad:       { open: .7,   tilt: -.35,  smile: -.5, happy: 0,  glow: .75 },
    angry:     { open: .62,  tilt: .42,   smile: -.35, happy: 0, glow: 1.1 },
    surprised: { open: 1.3,  tilt: 0,     smile: 0,   happy: 0,  glow: 1.25 },
    thinking:  { open: .82,  tilt: -.1,   smile: .05, happy: 0,  glow: .95 },
    listening: { open: 1.12, tilt: 0,     smile: .25, happy: .1, glow: 1.2 },
    sleeping:  { open: .06,  tilt: 0,     smile: .1,  happy: 0,  glow: .35 },
  };
  const C = { plate1: '#d9dce6', plate2: '#8d92a6', seam: '#5b6076', visor: '#141629', amber: '#ffb547', amberHot: '#fff1d6', mint: '#5ef2c2', coral: '#ff6b5a' };
  const cur = { ...MOODS.sleeping, lx: 0, ly: 0, talk: 0 }, tgt = { ...MOODS.sleeping, lx: 0, ly: 0 };
  let moodName = 'sleeping', talkTarget = 0, scanning = false, recog = false, blinkT = 0, nextBlink = 2, t = 0, dial = 0, autoLookT = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function size() { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; }
  addEventListener('resize', size); size();

  const lerp = (a, b, k) => a + (b - a) * k;

  function plate(W, H) {
    // faceplate: rounded shield with seams
    const w = W * .78, h = H * .86, x = (W - w) / 2, y = (H - h) / 2, r = w * .26;
    g.save();
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h * .62); g.quadraticCurveTo(x + w * .98, y + h, x + w * .5, y + h);
    g.quadraticCurveTo(x + w * .02, y + h, x, y + h * .62); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    const gr = g.createLinearGradient(x, y, x + w * .3, y + h);
    gr.addColorStop(0, C.plate1); gr.addColorStop(.55, '#b4b8c8'); gr.addColorStop(1, C.plate2);
    g.fillStyle = gr; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = W * .06; g.shadowOffsetY = H * .02; g.fill();
    g.shadowColor = 'transparent'; g.clip();
    // brushed sheen
    g.globalAlpha = .18; g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(x + w * .3, y + h * .12, w * .45, h * .08, -.25, 0, 7); g.fill(); g.globalAlpha = 1;
    // seams
    g.strokeStyle = C.seam; g.lineWidth = W * .004;
    g.beginPath(); g.moveTo(x + w * .5, y); g.lineTo(x + w * .5, y + h * .14); g.stroke();
    g.beginPath(); g.moveTo(x, y + h * .66); g.quadraticCurveTo(x + w * .5, y + h * .58, x + w, y + h * .66); g.stroke();
    g.restore();
    return { x, y, w, h };
  }

  function visor(P) {
    const vx = P.x + P.w * .1, vy = P.y + P.h * .22, vw = P.w * .8, vh = P.h * .32, r = vh * .45;
    g.beginPath(); g.roundRect(vx, vy, vw, vh, r);
    const gr = g.createLinearGradient(0, vy, 0, vy + vh); gr.addColorStop(0, '#05060f'); gr.addColorStop(1, C.visor);
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = P.w * .006; g.stroke();
    return { vx, vy, vw, vh };
  }

  function eye(cx, cy, ew, eh, side, V) {
    const open = Math.max(.04, cur.open * (1 - blinkT));
    const h = eh * open, top = cy - h / 2, bot = cy + h / 2;
    const tl = cur.tilt * eh * .5 * (side < 0 ? 1 : -1);          // inner corner down for angry, outer down for sad
    const yIn = top + tl, yOut = top - tl;
    const L = cx - ew / 2, R = cx + ew / 2;
    const leftY = side < 0 ? yOut : yIn, rightY = side < 0 ? yIn : yOut;
    const ctrl = bot - cur.happy * h * 1.25;
    g.save();
    g.beginPath(); g.moveTo(L, leftY + h * .2); g.quadraticCurveTo(L, leftY, L + ew * .2, leftY);
    g.lineTo(R - ew * .2, rightY); g.quadraticCurveTo(R, rightY, R, rightY + h * .2);
    g.lineTo(R, bot - h * .25); g.quadraticCurveTo(cx, ctrl + h * .25, L, bot - h * .25); g.closePath();
    const col = recog && moodName !== 'sleeping' ? C.amber : C.amber;
    g.shadowColor = col; g.shadowBlur = ew * .45 * cur.glow; g.fillStyle = col; g.globalAlpha = .55 + .45 * Math.min(1, cur.glow); g.fill();
    g.clip(); g.shadowBlur = 0; g.globalAlpha = 1;
    // pupil
    const px = cx + cur.lx * ew * .28, py = cy + cur.ly * eh * .25;
    const pg = g.createRadialGradient(px, py, 0, px, py, ew * .32);
    pg.addColorStop(0, C.amberHot); pg.addColorStop(1, 'rgba(255,181,71,0)');
    g.fillStyle = pg; g.fillRect(L, top - eh, ew, eh * 3);
    // scanlines
    g.globalAlpha = .18; g.fillStyle = '#000';
    for (let y = top - eh; y < bot + eh; y += eh * .09) g.fillRect(L, y + (t * 12 % (eh * .09)), ew, eh * .025);
    g.restore();
  }

  function mouth(P) {
    const n = 11, mw = P.w * .42, mx = P.x + (P.w - mw) / 2, my = P.y + P.h * .76, seg = mw / n;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1) - .5;
      const curve = -cur.smile * (1 - (u * 2) ** 2) * P.h * .05;
      const wave = cur.talk * P.h * .07 * (.45 + .55 * Math.abs(Math.sin(t * 17 + i * 1.7) * Math.cos(t * 9 - i)));
      const h = P.h * .012 + wave * (1 - Math.abs(u) * 1.1);
      g.fillStyle = cur.talk > .05 ? C.amber : C.seam;
      g.shadowColor = C.amber; g.shadowBlur = cur.talk > .05 ? P.w * .02 : 0;
      g.beginPath(); g.roundRect(mx + i * seg + seg * .18, my + curve - h / 2, seg * .64, h, seg * .3); g.fill();
    }
    g.shadowBlur = 0;
  }

  function ears(P) {
    for (const s of [-1, 1]) {
      const cx = s < 0 ? P.x - P.w * .02 : P.x + P.w * 1.02, cy = P.y + P.h * .42, r = P.w * .07;
      g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = '#3a3e55'; g.fill();
      g.strokeStyle = recog ? C.mint : '#6d7290'; g.lineWidth = r * .22;
      g.beginPath(); g.arc(cx, cy, r * .62, dial * s, dial * s + 4.2); g.stroke();
      g.beginPath(); g.arc(cx, cy, r * .18, 0, 7); g.fillStyle = recog ? C.mint : C.amber; g.shadowColor = g.fillStyle; g.shadowBlur = r; g.fill(); g.shadowBlur = 0;
    }
  }

  function scanBeam(P, V) {
    const y = V.vy - P.h * .15 + ((Math.sin(t * 2.4) + 1) / 2) * (P.h * .9);
    const gr = g.createLinearGradient(0, y - 30, 0, y + 30);
    gr.addColorStop(0, 'rgba(94,242,194,0)'); gr.addColorStop(.5, 'rgba(94,242,194,.55)'); gr.addColorStop(1, 'rgba(94,242,194,0)');
    g.fillStyle = gr; g.fillRect(P.x - P.w * .1, y - 30, P.w * 1.2, 60);
  }

  function frame(ms) {
    const dt = Math.min(.05, (ms / 1000 - t) || .016); t = ms / 1000;
    // blink
    nextBlink -= dt; if (nextBlink < 0 && moodName !== 'sleeping') { blinkT = 1; nextBlink = 2.5 + Math.random() * 4; }
    blinkT = Math.max(0, blinkT - dt * 7);
    // idle eye wander when no face is tracked
    autoLookT -= dt; if (autoLookT < 0 && !Face._tracked) { tgt.lx = (Math.random() - .5) * 1.2; tgt.ly = (Math.random() - .5) * .6; autoLookT = 1.5 + Math.random() * 3; }
    if (moodName === 'thinking') { tgt.lx = .6 + Math.sin(t * 1.3) * .2; tgt.ly = -.6; }
    const k = reduce ? 1 : Math.min(1, dt * 9);
    for (const p of ['open', 'tilt', 'smile', 'happy', 'glow', 'lx', 'ly']) cur[p] = lerp(cur[p], tgt[p], k);
    cur.talk = lerp(cur.talk, talkTarget, Math.min(1, dt * 18));
    dial += dt * (moodName === 'thinking' ? 6 : moodName === 'listening' ? 2.5 : .6);

    const W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
    g.save();
    const bob = reduce ? 0 : Math.sin(t * 1.6) * H * .008;
    g.translate(W / 2, H / 2 + bob); g.rotate(cur.lx * .04); g.translate(-W / 2, -H / 2);
    const S = Math.min(W, H * 1.05), ox = (W - S) / 2, oy = (H - S / 1.05) / 2;
    g.translate(ox, oy);
    const P = plate(S, S / 1.05); ears(P); const V = visor(P);
    const ew = V.vw * .27, eh = V.vh * .62, cy = V.vy + V.vh / 2;
    eye(V.vx + V.vw * .27, cy, ew, eh, -1, V); eye(V.vx + V.vw * .73, cy, ew, eh, 1, V);
    mouth(P);
    if (scanning) scanBeam(P, V);
    g.restore();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.Face = {
    _tracked: false,
    mood(m) { if (!MOODS[m]) m = 'neutral'; moodName = m; Object.assign(tgt, MOODS[m]); },
    get current() { return moodName; },
    look(x, y) { this._tracked = true; tgt.lx = Math.max(-1, Math.min(1, x)); tgt.ly = Math.max(-1, Math.min(1, y)); },
    untrack() { this._tracked = false; },
    talk(v) { talkTarget = v; },
    scan(on) { scanning = on; },
    recognized(on) { recog = on; },
  };
})();
