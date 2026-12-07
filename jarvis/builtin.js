/* K.LINKO JARVIS — built-in AI: an open-source model (Qwen3, Apache-2.0) running inside the browser on the
   device's own graphics chip via WebLLM (Apache-2.0). Free, unlimited, private, works offline after the first download.
   Tool use: JARVIS's tools are described in the prompt and Qwen3's native <tool_call> format is translated
   to and from the OpenAI format the rest of JARVIS speaks. */
'use strict';
(() => {
  const WEBLLM = 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm';
  const st = () => J.S.settings;
  let engine = null, loadedModel = '', loading = null, progress = '';
  const label = () => document.querySelector('#builtinMsg');
  const say = t => { progress = t; if (label()) label().textContent = t; };

  // Only strong-enough graphics chips: Apple M-series, NVIDIA, AMD. Older Intel chips freeze the whole browser.
  let gpuOk = null, gpuName = '';
  const gpuCheck = (async () => {
    try {
      const a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); const i = a?.info || {};
      gpuName = [i.vendor, i.architecture].filter(Boolean).join(' ');
      gpuOk = !!a && !/intel|swiftshader|llvmpipe|microsoft/i.test(i.vendor || '') && (navigator.deviceMemory || 8) >= 4;
    } catch { gpuOk = false; }
    if (!gpuOk && st().builtinModel && st().builtinModel !== 'off') say(`This device's graphics chip (${gpuName || 'unknown'}) is too weak for built-in AI, so JARVIS uses the free online brains instead.`);
    return gpuOk;
  })();
  J.builtinReady = () => gpuOk === true && 'gpu' in navigator && st().builtinModel && st().builtinModel !== 'off';
  J.builtinLoaded = () => !!engine && loadedModel === st().builtinModel;

  async function load() {
    const model = st().builtinModel;
    if (engine && loadedModel === model) return engine;
    if (loading) return loading;
    loading = (async () => {
      if (!(await gpuCheck)) throw new Error('graphics chip too weak for built-in AI');
      if (!('gpu' in navigator)) throw new Error('This browser has no WebGPU. Use Chrome or Edge on a computer.');
      const webllm = await import(WEBLLM);
      if (engine) { try { await engine.unload(); } catch {} engine = null; }
      say('Downloading built-in AI… 0%');
      const e = await webllm.CreateWebWorkerMLCEngine(new Worker(new URL('builtin-worker.js', location.href), { type: 'module' }), model, { initProgressCallback: p => say(p.progress >= 1 ? 'Built-in AI ready' : `Downloading built-in AI… ${Math.round(p.progress * 100)}% (first time only)`) }, { context_window_size: 8192 });
      engine = e; loadedModel = model; say('Built-in AI ready: ' + model.split('-q')[0]);
      try { hud(); } catch {}
      return e;
    })().catch(e => { say('Built-in AI failed: ' + e.message); throw e; }).finally(() => { loading = null; });
    return loading;
  }
  J.loadBuiltin = load;

  const compact = tools => (tools || []).map(t => {
    const f = t.function, props = f.parameters?.properties || {};
    return { name: f.name, description: String(f.description || '').slice(0, 160), arguments: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v.type || 'string'])), required: f.parameters?.required || [] };
  });

  function toQwen(body) {
    const msgs = [], tools = compact(body.tools);
    for (const m of body.messages) {
      if (m.role === 'system') {
        msgs.push({ role: 'system', content: '/no_think\n' + m.content + (tools.length ? `\n\n# Tools\nYou can call these functions:\n<tools>\n${tools.map(t => JSON.stringify(t)).join('\n')}\n</tools>\nTo call a function, reply with ONLY one line per call:\n<tool_call>{"name": "function_name", "arguments": {"arg": "value"}}</tool_call>\nAfter you receive <tool_response>, answer the user in plain words.` : '') });
      } else if (m.role === 'tool') {
        msgs.push({ role: 'user', content: `<tool_response>\n${m.content}\n</tool_response>` });
      } else if (m.role === 'assistant' && m.tool_calls?.length) {
        msgs.push({ role: 'assistant', content: (m.content ? m.content + '\n' : '') + m.tool_calls.map(c => `<tool_call>{"name": "${c.function.name}", "arguments": ${c.function.arguments || '{}'}}</tool_call>`).join('\n') });
      } else msgs.push({ role: m.role, content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) });
    }
    // the model wants alternating turns: merge neighbours with the same role
    return msgs.reduce((a, m) => { const l = a[a.length - 1]; if (l && l.role === m.role && m.role !== 'system') l.content += '\n\n' + m.content; else a.push({ ...m }); return a; }, []);
  }

  function fromQwen(text) {
    text = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    const calls = [];
    text = text.replace(/<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/g, (_, js) => {
      try { const o = JSON.parse(js); calls.push({ index: calls.length, id: 'call_' + Math.random().toString(36).slice(2, 10), type: 'function', function: { name: o.name, arguments: JSON.stringify(o.arguments || o.parameters || {}) } }); } catch {}
      return '';
    }).trim();
    return { content: text, calls };
  }

  J.builtinFetch = async body => {
    if (!J.builtinLoaded()) { load().catch(() => {}); throw new Error('built-in AI still loading'); }
    const res = await engine.chat.completions.create({ messages: toQwen(body), temperature: 0.4, max_tokens: 1200 });
    const { content, calls } = fromQwen(res.choices[0].message.content || '');
    const chunks = [];
    if (content) chunks.push({ choices: [{ delta: { content } }] });
    if (calls.length) chunks.push({ choices: [{ delta: { tool_calls: calls } }] });
    const enc = new TextEncoder();
    const stream = new ReadableStream({ start(c) { for (const ch of chunks) c.enqueue(enc.encode('data: ' + JSON.stringify(ch) + '\n\n')); c.enqueue(enc.encode('data: [DONE]\n\n')); c.close(); } });
    return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };

  // start loading in the background once JARVIS wakes, if this device has it switched on
  document.querySelector('#btnWake')?.addEventListener('click', () => { if (J.builtinReady()) setTimeout(() => load().catch(() => {}), 4000); });
  const sel = document.querySelector('#sBuiltin');
  if (sel) { sel.disabled = !('gpu' in navigator); sel.addEventListener('change', () => { if (J.builtinReady()) load().catch(() => {}); else say('Off'); }); }
  if (!('gpu' in navigator)) say('Not available in this browser (needs WebGPU: Chrome or Edge on a computer).');
  else gpuCheck.then(ok => { if (ok && J.builtinReady()) say('On. It loads when JARVIS wakes.'); });
})();
