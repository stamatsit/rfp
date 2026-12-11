/**
 * Eraser worker
 *
 * Runs LaMa (big-lama, fixed 512x512 input) off the main thread with ONNX Runtime Web.
 * The runtime is served from this site (public/ort) because the page's content security
 * policy does not allow scripts from a CDN, which is what silently broke the previous eraser.
 *
 * Engine order: WebGPU (well under a second per fill), then WebAssembly (several seconds).
 * Every result is checked against the pixels the model was told to keep. A GPU that
 * returns garbage is dropped for WebAssembly and the fill is run again.
 *
 * In:  image float32 [1,3,512,512] RGB 0..1, mask float32 [1,1,512,512] 1 = fill
 * Out: uint8 [3*512*512] RGB, planar
 */

const ORT_VERSION = '1.31.1';
const ORT_BASE = `${self.location.origin}/ort/${ORT_VERSION}/`;
const MODEL_URL = 'https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx';
const MODEL_CACHE = 'toolkit-eraser-v1';
const SIZE = 512;

type Engine = 'webgpu' | 'wasm';

type InMessage =
  | { type: 'loadModel' }
  | { type: 'infer'; id: number; image: Float32Array; mask: Float32Array }
  | { type: 'dispose' };

type OutMessage =
  | { type: 'modelProgress'; progress: number; status: string }
  | { type: 'modelReady'; provider: Engine }
  | { type: 'modelError'; error: string }
  | { type: 'inferResult'; id: number; output: Uint8Array; engine: Engine }
  | { type: 'inferError'; id: number; error: string };

/* eslint-disable @typescript-eslint/no-explicit-any */
let ort: any = null;
let session: any = null;
let engine: Engine = 'wasm';
let modelBytes: Uint8Array | null = null;

function post(msg: OutMessage, transfer: Transferable[] = []) {
  (self as unknown as Worker).postMessage(msg, transfer);
}

async function readWithProgress(response: Response): Promise<Uint8Array> {
  const total = parseInt(response.headers.get('content-length') || '0', 10);
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array(await response.arrayBuffer());
  let out = total > 0 ? new Uint8Array(total) : new Uint8Array(0);
  const loose: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total > 0 && got + value.byteLength <= total) out.set(value, got);
    else loose.push(value);
    got += value.byteLength;
    if (total > 0) {
      post({
        type: 'modelProgress',
        progress: Math.min(85, Math.round((got / total) * 85)),
        status: `Downloading the eraser, ${Math.round(got / 1048576)} of ${Math.round(total / 1048576)} MB`,
      });
    }
  }
  if (loose.length) {
    // No length header, or more data than it promised: stitch what arrived.
    const head = total > 0 ? Math.min(got, total) - loose.reduce((n, c) => n + c.byteLength, 0) : 0;
    const all = new Uint8Array(got);
    if (head > 0) all.set(out.subarray(0, head), 0);
    let at = Math.max(0, head);
    for (const c of loose) { all.set(c, at); at += c.byteLength; }
    out = all;
  }
  return out;
}

async function getModel(): Promise<Uint8Array> {
  let cache: Cache | null = null;
  try { cache = await caches.open(MODEL_CACHE); } catch { /* no cache storage here: download each visit */ }
  if (cache) {
    const hit = await cache.match(MODEL_URL);
    if (hit) {
      post({ type: 'modelProgress', progress: 60, status: 'Opening the eraser' });
      const bytes = new Uint8Array(await hit.arrayBuffer());
      if (bytes.byteLength > 50_000_000) return bytes;
      await cache.delete(MODEL_URL);
    }
  }
  post({ type: 'modelProgress', progress: 1, status: 'Downloading the eraser' });
  const response = await fetch(MODEL_URL, { mode: 'cors' });
  if (!response.ok) throw new Error(`Could not download the eraser (${response.status})`);
  const bytes = await readWithProgress(response);
  if (bytes.byteLength < 50_000_000) throw new Error('The eraser download was cut short');
  if (cache) {
    try {
      await cache.put(MODEL_URL, new Response(bytes.slice().buffer, { headers: { 'content-type': 'application/octet-stream' } }));
    } catch { /* storage full or blocked: it still works, it just downloads again next time */ }
  }
  return bytes;
}

async function createSession(ep: Engine) {
  if (!modelBytes) throw new Error('Model not loaded');
  return ort.InferenceSession.create(modelBytes, { executionProviders: [ep], graphOptimizationLevel: 'all' });
}

async function run(image: Float32Array, mask: Float32Array): Promise<Uint8Array> {
  const feeds: Record<string, unknown> = {};
  for (const name of session.inputNames as string[]) {
    feeds[name] = /mask/i.test(name)
      ? new ort.Tensor('float32', mask, [1, 1, SIZE, SIZE])
      : new ort.Tensor('float32', image, [1, 3, SIZE, SIZE]);
  }
  const results = await session.run(feeds);
  const data = results[session.outputNames[0]].data as Float32Array | Uint8Array;
  // Exports differ on range: some return 0..1, some 0..255.
  let peak = 0;
  for (let i = 0; i < data.length; i += 97) { const v = data[i] as number; if (v > peak) peak = v; }
  const scale = peak <= 2 ? 255 : 1;
  const out = new Uint8Array(3 * SIZE * SIZE);
  for (let i = 0; i < out.length; i++) {
    const v = (data[i] as number) * scale;
    out[i] = v < 0 ? 0 : v > 255 ? 255 : v; // NaN lands on 0
  }
  return out;
}

/** The model repaints kept pixels almost unchanged. If it did not, the engine is broken. */
function looksRight(image: Float32Array, mask: Float32Array, out: Uint8Array): boolean {
  const n = SIZE * SIZE;
  let sum = 0, count = 0;
  for (let i = 0; i < n; i += 7) {
    if (mask[i] !== 0) continue;
    sum += Math.abs(out[i]! - image[i]! * 255) + Math.abs(out[i + n]! - image[i + n]! * 255) + Math.abs(out[i + 2 * n]! - image[i + 2 * n]! * 255);
    count += 3;
  }
  return count < 300 || sum / count < 14;
}

async function loadModel(): Promise<void> {
  try {
    post({ type: 'modelProgress', progress: 0, status: 'Starting the eraser' });
    ort = await import(/* @vite-ignore */ `${ORT_BASE}ort.webgpu.min.mjs`);
    ort.env.wasm.wasmPaths = ORT_BASE;
    ort.env.wasm.proxy = false;
    // Threads need a cross-origin isolated page. Without one, WebAssembly runs on one core.
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, navigator.hardwareConcurrency || 4) : 1;
    ort.env.logLevel = 'error';

    modelBytes = await getModel();
    post({ type: 'modelProgress', progress: 88, status: 'Getting the eraser ready' });

    const order: Engine[] = (navigator as unknown as { gpu?: unknown }).gpu ? ['webgpu', 'wasm'] : ['wasm'];
    const errors: string[] = [];
    for (const ep of order) {
      try {
        session = await createSession(ep);
        engine = ep;
        post({ type: 'modelProgress', progress: 100, status: 'Ready' });
        post({ type: 'modelReady', provider: ep });
        return;
      } catch (err) {
        errors.push(`${ep}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    throw new Error(`No engine could start. ${errors.join('; ')}`);
  } catch (err) {
    post({ type: 'modelError', error: err instanceof Error ? err.message : 'Could not start the eraser' });
  }
}

async function infer(id: number, image: Float32Array, mask: Float32Array): Promise<void> {
  if (!session) { post({ type: 'inferError', id, error: 'Model not loaded' }); return; }
  try {
    let out: Uint8Array | null = null;
    try {
      out = await run(image, mask);
      if (!looksRight(image, mask, out)) out = null;
    } catch (err) {
      if (engine === 'wasm') throw err;
    }
    if (!out) {
      if (engine === 'wasm') throw new Error('The eraser returned a bad result');
      // This GPU cannot run the model faithfully: move to WebAssembly for the rest of the visit.
      try { await session.release(); } catch { /* already gone */ }
      session = await createSession('wasm');
      engine = 'wasm';
      out = await run(image, mask);
      if (!looksRight(image, mask, out)) throw new Error('The eraser returned a bad result');
    }
    post({ type: 'inferResult', id, output: out, engine }, [out.buffer]);
  } catch (err) {
    post({ type: 'inferError', id, error: err instanceof Error ? err.message : 'Erase failed' });
  }
}

self.onmessage = async (e: MessageEvent<InMessage>) => {
  switch (e.data.type) {
    case 'loadModel':
      await loadModel();
      break;
    case 'infer':
      await infer(e.data.id, e.data.image, e.data.mask);
      break;
    case 'dispose':
      if (session) { try { await session.release(); } catch { /* already gone */ } session = null; }
      break;
  }
};
