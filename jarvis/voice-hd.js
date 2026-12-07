/* K.LINKO JARVIS — natural neural voice: Kokoro-82M (Apache-2.0) running in the browser.
   English only; Thai falls back to the device voice. Model (~90 MB) downloads once, then cached. */
let tts = null, loading = null;

export function loadHD(onProgress) {
  if (tts) return Promise.resolve(tts);
  return loading ||= (async () => {
    const { KokoroTTS } = await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm');
    const device = 'gpu' in navigator ? 'webgpu' : 'wasm';
    tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
      dtype: device === 'webgpu' ? 'fp32' : 'q8', device,
      progress_callback: p => p.status === 'progress' && onProgress?.(Math.round(p.progress || 0)),
    });
    return tts;
  })().catch(e => { loading = null; throw e; });
}

export const HD_VOICES = { bm_george: 'George (British man)', bm_fable: 'Fable (British man)', am_michael: 'Michael (American man)', af_heart: 'Heart (warm woman)', bf_emma: 'Emma (British woman)' };

/* Returns { buffer: AudioBuffer } for the given AudioContext */
export async function synth(text, voice, ctx) {
  const t = await loadHD();
  const a = await t.generate(text, { voice: voice || 'bm_george' });
  const buf = ctx.createBuffer(1, a.audio.length, a.sampling_rate);
  buf.copyToChannel(a.audio, 0);
  return buf;
}
