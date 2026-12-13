/* K.LINKO JARVIS — eyes & hands. Camera runs hidden (no preview).
   Face: @vladmandic/human (MIT) — detection, face-ID embedding, emotion, age/gender, head pose.
   Hands: Google MediaPipe GestureRecognizer (Apache-2.0) — gestures + air cursor + pinch-click. */
const HUMAN = 'https://cdn.jsdelivr.net/npm/@vladmandic/human@3.3.6/dist/human.esm.js';
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
const GESTURE_MODEL = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
const MATCH = 0.55;

export async function startVision(J, { hands = true } = {}) {
  const V = J.vision = { ready: false, face: null, identity: null, emotion: 'neutral', emotionScore: 0, age: null, gender: null, gesture: null, present: false, error: null, stopped: false };
  let faceTimer = null, handTimer = null, handLoadTimer = null, handRecognizer = null;
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true });
  video.className = 'hidden-cam';
  document.body.appendChild(video);
  let stream = null;
  V.stop = () => {
    if (V.stopped) return;
    V.stopped = true; V.ready = false; V.present = false; V.identity = null;
    clearTimeout(faceTimer); clearTimeout(handTimer); clearTimeout(handLoadTimer);
    try { handRecognizer?.close?.(); } catch {}
    (stream || video.srcObject)?.getTracks().forEach(t => t.stop());
    video.srcObject = null; video.remove();
    J.onHand?.(null); J.onPresence?.(false);
  };
  // Start model download AND GPU initialization while the camera permission prompt is open.
  const humanP = import(HUMAN).then(async ({ default: Human }) => {
    const human = new Human({
      modelBasePath: 'https://cdn.jsdelivr.net/npm/@vladmandic/human@3.3.6/models/',
      backend: 'webgl', cacheSensitivity: 0, filter: { enabled: true, equalization: true },
      face: { enabled: true, detector: { rotation: false, maxDetected: 1, return: false }, mesh: { enabled: true }, iris: { enabled: false },
              description: { enabled: true }, emotion: { enabled: true }, antispoof: { enabled: true }, liveness: { enabled: true } },
      body: { enabled: false }, hand: { enabled: false }, object: { enabled: false }, gesture: { enabled: false }, segmentation: { enabled: false },
    });
    await human.load();
    return human;
  });
  humanP.catch(() => {}); // camera permission may fail before the model promise is awaited
  const cameraP = new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => { settled = true; reject(new Error('Camera permission timed out. Allow camera access and try again.')); }, 25000);
    if (!navigator.mediaDevices?.getUserMedia) { settled = true; clearTimeout(timer); reject(new Error('Camera access is not supported in this browser.')); return; }
    let request;
    try { request = navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } }, audio: false }); }
    catch (error) { settled = true; clearTimeout(timer); reject(error); return; }
    request.then(media => {
      if (settled || V.stopped) {
        media.getTracks().forEach(t => t.stop());
        if (!settled) { settled = true; clearTimeout(timer); reject(new Error('Camera startup cancelled.')); }
        return;
      }
      settled = true; clearTimeout(timer); resolve(media);
    }).catch(error => { if (!settled) { settled = true; clearTimeout(timer); reject(error); } });
  });
  stream = await cameraP;
  if (V.stopped) { stream.getTracks().forEach(t => t.stop()); throw new Error('Camera startup cancelled.'); }
  video.srcObject = stream;
  await video.play();
  V.video = video; J.onCamStream?.(video);
  const human = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Face model loading timed out. Check your connection and retry.')), 45000);
    humanP.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
  if (V.stopped) throw new Error('Camera startup cancelled.');
  // Warm the inference graph on a real frame so the first authentication frame is not the slow one.
  await human.detect(video);
  if (V.stopped) throw new Error('Camera startup cancelled.');
  V.human = human;

  // ── face loop ~6 fps
  let lastSeen = 0, wasPresent = false, emoN = 0;
  const faceLoop = async () => {
    if (V.stopped) return;
    try {
      human.config.face.emotion.enabled = !J.scanning && (++emoN % 3 === 0);   // emotion every 3rd look is plenty   // skip emotion while unlocking: fewer models per frame = faster Face ID
      const r = await human.detect(video);
      if (V.stopped) return;
      const f = r.face?.[0];
      if (f && f.faceScore > .5) {
        lastSeen = Date.now(); V.frameAt = lastSeen; V.frameFace = true; V.present = true; V.face = f;
        const em = (f.emotion || []).sort((a, b) => b.score - a.score)[0];
        if (em) { V.emotion = em.emotion; V.emotionScore = +em.score.toFixed(2); }
        V.age = f.age ? Math.round(f.age) : null; V.gender = f.gender ? `${f.gender} (${Math.round(f.genderScore * 100)}%)` : null;
        V.pose = f.rotation?.angle ? { yaw: +(f.rotation.angle.yaw * 57.3).toFixed(0), pitch: +(f.rotation.angle.pitch * 57.3).toFixed(0) } : null;
        V.real = +(f.real ?? 0).toFixed(2); V.live = +(f.live ?? 0).toFixed(2); V.embedding = f.embedding ? Array.from(f.embedding) : null;
        if (f.embedding?.length) V.identity = identify(J, f.embedding);
        const [x, y, w, h] = f.boxRaw; // 0..1, mirrored for the robot's point of view
        Face.look(-((x + w / 2) * 2 - 1) * 1.3, ((y + h / 2) * 2 - 1) * 1.2);
      } else { V.frameAt = Date.now(); V.frameFace = false; if (Date.now() - lastSeen > 2500) { V.present = false; V.face = null; Face.untrack(); } }
      if (V.present !== wasPresent) { wasPresent = V.present; J.onPresence?.(V.present); }
      J.onVision?.(V);
    } catch (e) { if (!V.stopped) V.error = e.message; }
    if (!V.stopped) faceTimer = setTimeout(faceLoop, J.scanning ? 90 : document.hidden ? 2000 : J.PHONE ? 1500 : 600);   // light on phones once unlocked
  };

  // ── hands: loaded in the background after face is ready; tracking slows down when no hand is seen
  const loadHands = async () => {
    try {
      const { GestureRecognizer, FilesetResolver } = await import(MP + '/vision_bundle.mjs');
      if (V.stopped) return;
      const files = await FilesetResolver.forVisionTasks(MP + '/wasm');
      if (V.stopped) return;
      const rec = await GestureRecognizer.createFromOptions(files, { baseOptions: { modelAssetPath: GESTURE_MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 1 });
      if (V.stopped) { rec.close?.(); return; }
      handRecognizer = rec; V.handsReady = true;
      const handLoop = () => {
        if (V.stopped) return;
        try {
          if (J.S.settings.hands !== false && video.readyState >= 2) {
            const r = rec.recognizeForVideo(video, performance.now());
            const lm = r.landmarks?.[0], g = r.gestures?.[0]?.[0];
            if (lm) {
              const tip = lm[8], thumb = lm[4];
              const pinch = Math.hypot(tip.x - thumb.x, tip.y - thumb.y) < .045;
              J.onHand?.({ x: 1 - tip.x, y: tip.y, pinch, gesture: g && g.score > .6 ? g.categoryName : 'None' });
              lastHand = Date.now();
            } else J.onHand?.(null);
          }
        } catch {}
        const idle = J.S.settings.hands === false || document.hidden || J.scanning;
        if (!V.stopped) handTimer = setTimeout(handLoop, idle ? 1000 : Date.now() - lastHand < 3000 ? 66 : 250);
      };
      let lastHand = 0;
      handLoop();
    } catch (e) { if (!V.stopped) V.error = 'hands: ' + e.message; }
  };

  V.ready = true;
  faceLoop();
  if (hands) handLoadTimer = setTimeout(loadHands, 1500);

  // ── helpers exposed to tools
  V.enroll = async (name, onStep) => {
    const embs = [];
    for (let i = 0; i < 25 && embs.length < 6; i++) {
      if (V.stopped) return 'Camera has been stopped.';
      const r = await human.detect(video); const f = r.face?.[0];
      if (f?.embedding?.length && f.faceScore > .7) { embs.push(Array.from(f.embedding)); onStep?.(embs.length); }
      await new Promise(s => setTimeout(s, 250));
    }
    if (embs.length < 3) return 'I could not see your face clearly. Face the screen in good light and try again.';
    J.S.faces = J.S.faces.filter(p => p.name !== name).concat({ name, embs, ts: new Date().toISOString() }); J.save();
    return `Face learned for ${name} (${embs.length} samples).`;
  };
  V.snapshot = (q = .8) => {
    if (V.stopped || !video.videoWidth || !video.videoHeight) return null;
    const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0); return c.toDataURL('image/jpeg', q);
  };

  function identify(J, emb) {
    let best = null;
    for (const p of J.S.faces) for (const e of p.embs) {
      const s = human.match.similarity(emb, e);
      if (!best || s > best.score) best = { name: p.name, score: s };
    }
    return best && best.score >= MATCH ? { name: best.name, score: +best.score.toFixed(2) } : (J.S.faces.length ? { name: 'unknown', score: best ? +best.score.toFixed(2) : 0 } : null);
  }
  return V;
}
