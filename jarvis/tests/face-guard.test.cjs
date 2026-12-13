'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'face-guard.js'), 'utf8');
function makeGuard() { const window = {}; vm.runInNewContext(source, { window, Date, Number, Object }); return window.JarvisFaceGuard; }

test('face guard requires two distinct recent live frames', () => {
  const g = makeGuard();
  assert.deepEqual({ ...g.observe({ frameAt: 1000, frameFace: true, present: true, live: .9, real: .9 }, 1000) }, { fresh: true, live: false, samples: 1 });
  assert.deepEqual({ ...g.observe({ frameAt: 1100, frameFace: true, present: true, live: .9, real: .9 }, 1100) }, { fresh: true, live: true, samples: 2 });
});

test('repeated frame cannot satisfy consecutive-frame liveness', () => {
  const g = makeGuard(), v = { frameAt: 1000, frameFace: true, present: true, live: .9, real: .9 };
  g.observe(v, 1000);
  assert.equal(g.observe(v, 1100).fresh, false);
  assert.equal(g.observe(v, 1100).live, false);
});

test('stale liveness expires and low scores fail closed', () => {
  const g = makeGuard();
  g.observe({ frameAt: 1000, frameFace: true, present: true, live: .9, real: .9 }, 1000);
  g.observe({ frameAt: 1100, frameFace: true, present: true, live: .9, real: .9 }, 1100);
  assert.equal(g.observe({ frameAt: 3000, frameFace: true, present: true, live: .9, real: .9 }, 3000).live, false);
  g.reset();
  g.observe({ frameAt: 4000, frameFace: true, present: true, live: .9, real: .2 }, 4000);
  assert.equal(g.observe({ frameAt: 4100, frameFace: true, present: true, live: .9, real: .2 }, 4100).live, false);
});

test('identity must match owner and confidence threshold', () => {
  const g = makeGuard(), v = { present: true, frameFace: true, identity: { name: 'Linko', score: .7 } };
  assert.equal(g.matches(v, 'Linko', true), true);
  assert.equal(g.matches(v, 'Other', true), false);
  assert.equal(g.matches({ ...v, identity: { name: 'Linko', score: .4 } }, 'Linko', true), false);
  assert.equal(g.matches(v, 'Linko', false), false);
});

test('frames without a face never count as live samples', () => {
  const g = makeGuard();
  g.observe({ frameAt: 5000, frameFace: false, present: true, live: .99, real: .99 }, 5000);
  assert.equal(g.observe({ frameAt: 5100, frameFace: false, present: true, live: .99, real: .99 }, 5100).live, false);
});
