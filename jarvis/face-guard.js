/* JARVIS Face Guard — fresh-frame, consecutive liveness gate. No stale-frame reuse. */
'use strict';
(() => {
  const WINDOW_MS = 1400, MIN_LIVE = 0.55, MIN_REAL = 0.55;
  let frames = [], lastFrameAt = 0;
  function reset() { frames = []; lastFrameAt = 0; }
  function observe(V, now = Date.now()) {
    const frameAt = Number(V && V.frameAt) || now;
    const fresh = frameAt > lastFrameAt;
    if (fresh) {
      lastFrameAt = frameAt;
      frames.push({ at: now, live: V.frameFace === true && V.present ? Number(V.live) || 0 : 0, real: V.frameFace === true && V.present ? Number(V.real) || 0 : 0 });
      frames = frames.filter(x => now - x.at <= WINDOW_MS).slice(-6);
    }
    const recent = frames.filter(x => now - x.at <= WINDOW_MS);
    const live = recent.length >= 2 && recent.slice(-2).every(x => x.live >= MIN_LIVE && x.real >= MIN_REAL);
    return { fresh, live, samples: recent.length };
  }
  function matches(V, owner, live) {
    return !!(V && V.present && V.frameFace === true && V.identity && V.identity.name === owner &&
      Number(V.identity.score) >= 0.55 && live === true);
  }
  window.JarvisFaceGuard = Object.freeze({ reset, observe, matches, WINDOW_MS, MIN_LIVE, MIN_REAL });
})();