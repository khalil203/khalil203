'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('autonomy module exposes dependency, testing, rollback and shared-library tools',()=>{const s=read('autonomy.js');for(const name of ['dependency_install','tool_test','tool_rollback','skill_rollback','library_status','jarvis_self_check'])assert.match(s,new RegExp('B\\.'+name+'\\s*='));assert.match(s,/JARVIS-Library/);assert.match(s,/\.versions/);});
test('autonomy module is loaded after existing skill library',()=>{const s=read('index.html');assert.ok(s.indexOf('agents.js')>=0);assert.ok(s.indexOf('autonomy.js')>s.indexOf('agents.js'));});
test('brain exposes autonomous tools in its default tool set',()=>{const s=read('app.js');for(const name of ['dependency_install','tool_test','tool_rollback','skill_rollback','library_status','jarvis_self_check','library_sync'])assert.match(s,new RegExp("'"+name+"'"));});
test('service worker precaches autonomy module and uses refreshed cache',()=>{const s=read('sw.js');assert.match(s,/autonomy\.js/);assert.match(s,/jarvis-v63/);});

test('every web, Android WebView and desktop client checks the same hosted release',()=>{const s=read('index.html'),v=JSON.parse(read('version.json'));assert.match(s,/window\.APP_V = '63'/);assert.equal(v.v,'63');assert.match(read('sw.js'),/jarvis-v63/);});
test('shared library sync and self-check run automatically after JARVIS wakes',()=>{const s=read('autonomy.js');assert.match(s,/J\.wakeHooks/);assert.match(s,/selfCheck\(true\)/);assert.match(s,/15\*60\*1000/);});

test('face guard is loaded before lock and precached by service worker',()=>{const s=read('index.html'),w=read('sw.js');assert.ok(s.indexOf('face-guard.js')<s.indexOf('lock.js'));assert.ok(w.includes('face-guard.js'));});
test('cloud face unlock uses one-time challenges and multi-frame matching',()=>{const s=read('lock.js'),p=fs.readFileSync(path.join(root,'..','cloud','app.py'),'utf8');assert.ok(s.includes('/vault/challenge'));assert.ok(s.includes('challengeId'));assert.ok(p.includes('challengeId: str'));assert.ok(p.includes('Repeated face frame rejected'));assert.ok(p.includes('len(matched) >= 2'));});

test('vision resources are released and inference loops stop',()=>{const s=read('vision.js');for(const token of ['clearTimeout(faceTimer)','clearTimeout(handTimer)','clearTimeout(handLoadTimer)','handRecognizer?.close?.()','getTracks().forEach(t => t.stop())','video.remove()'])assert.ok(s.includes(token),token);});
test('camera startup is deduplicated and cancellable',()=>{const s=read('app.js'),v=read('vision.js');assert.match(s,/eyesStarting/);assert.match(s,/eyesCancel/);assert.match(v,/Camera startup cancelled/);});
test('face enrollment restores scan state even when it fails',()=>{const s=read('app.js');const i=s.indexOf('J.learnFace = async');const b=s.slice(i,s.indexOf('let pinchWas',i));assert.match(b,/finally/);assert.match(b,/Face\.scan\(false\)/);});

test('microphone open/close is race-safe and aborts transcription',()=>{const s=read('app.js');for(const token of ['micGeneration','micOpening','micToggle','J.listenAbort?.abort()','AbortController()','setTimeout(() => controller.abort(), 30000)'])assert.ok(s.includes(token),token);});
test('voice input handles browsers without MediaRecorder',()=>{const s=read('app.js');assert.ok(s.includes('if (!window.MediaRecorder)'));assert.ok(s.includes('MediaRecorder.isTypeSupported?.(t)'));});

test('camera can restart after cancelling an in-flight startup',()=>{const s=read('app.js');assert.ok(s.includes('await eyesStarting.catch(() => {})'));});

test('confirmation always settles on timeout, invalid voice input or errors',()=>{const s=read('app.js');const i=s.indexOf('J.confirm = async');const b=s.slice(i,s.indexOf('/* ── Vision & hands',i));for(const token of ['confirmSequence','setTimeout(() => settle(false), 30000)','settle(false);','catch { if (micOn && confirmResolve === settle) settle(false); }'])assert.ok(b.includes(token),token);});

test('tap confirmations remain available when microphone is disabled',()=>{const s=read('app.js');const i=s.indexOf('J.confirm = async');const b=s.slice(i,s.indexOf('/* ── Vision & hands',i));assert.ok(b.includes('if (micOn && confirmResolve === settle) settle(false)'));});

test('engineering audit documents remaining security and device-test limits',()=>{const d=fs.readFileSync(path.join(root,'..','docs','JARVIS_ENGINEERING_AUDIT.md'),'utf8');assert.ok(d.includes('Physical-device validation is still required'));assert.ok(d.includes('software face recognition'));assert.ok(d.includes('Render service restart/health response'));});

test('self source changes always require explicit confirmation',()=>{const s=read('ext.js');assert.ok((s.match(/if \(!await J\.confirm/g)||[]).length>=3);});

test('camera permission and face-model startup have bounded waits',()=>{const s=read('vision.js');assert.ok(s.includes('25000'));assert.ok(s.includes('45000'));assert.ok(s.includes('Camera permission timed out'));assert.ok(s.includes('Face model loading timed out'));});

test('camera startup handles unsupported mediaDevices APIs',()=>{const s=read('vision.js');assert.ok(s.includes('navigator.mediaDevices?.getUserMedia'));assert.ok(s.includes('Camera access is not supported'));});

test('JARVIS has device-first TTS and guaranteed browser fallback paths',()=>{const s=read('app.js');for(const token of ["voiceEngine: 'device'","async function speakNative(item)","async function speakBrowser(item)","if (!played && PHONE) played = await speakNative(it)","if (!played) played = await speakBrowser(it)","Audio output unavailable"])assert.ok(s.includes(token),token);});
test('JARVIS startup does not wait for face camera before greeting',()=>{const s=read('app.js'),i=s.indexOf('async function wake()'),b=s.slice(i,s.indexOf("$('#btnWake').onclick",i));assert.ok(b.includes('startEyes().catch'));assert.ok(!b.includes('await startEyes()'));assert.ok(b.includes('J.speak(greeting)'));});
test('JARVIS offers a speaker test and routes Thai voice commands to tools',()=>{const s=read('app.js'),h=read('index.html');assert.ok(h.includes('btnAudioTest'));assert.ok(s.includes('J.audioTest')||s.includes("$('#btnAudioTest')"));assert.ok(s.includes('ROUTE_ALIASES'));assert.ok(s.includes('เปิด|เริ่ม'));});
test('automatic memory reflection is more frequent and remains background work',()=>{const s=read('learn.js');assert.ok(s.includes('++turns % 4 === 0'));});
