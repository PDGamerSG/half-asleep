/// <reference lib="webworker" />
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';

export type ToWorker = { type: 'load' } | { type: 'embed'; id: number; texts: string[] };
export type FromWorker =
  | { type: 'ready'; device: 'webgpu' | 'wasm' }
  | { type: 'failed'; error: string }
  | { type: 'vectors'; id: number; vectors: number[][] }
  | { type: 'error'; id: number };

const MODEL = 'Xenova/all-MiniLM-L6-v2';
const post = (m: FromWorker) => (self as DedicatedWorkerGlobalScope).postMessage(m);
let extractor: FeatureExtractionPipeline | null = null;

env.allowLocalModels = false;
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1;

const embed = async (texts: string[]) => (await extractor!(texts, { pooling: 'mean', normalize: true })).tolist() as number[][];

async function hasGpu(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu;
    return !!(await gpu?.requestAdapter())?.features.has('shader-f16');
  } catch { return false; }
}

/** Some drivers return garbage at half precision. Trust the GPU only if it can tell a star from a tax. */
async function sane(): Promise<boolean> {
  const [a, b, c] = await embed(['a neutron star', 'neutron stars', 'he raised taxes']) as [number[], number[], number[]];
  const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i]!, 0);
  return dot(a, b) > 0.8 && dot(a, c) < 0.4;
}

async function load() {
  if (await hasGpu()) {
    try {
      extractor = await pipeline('feature-extraction', MODEL, { device: 'webgpu', dtype: 'q4f16' });
      if (await sane()) return post({ type: 'ready', device: 'webgpu' });
      await extractor.dispose();
    } catch { /* fall through to WASM */ }
  }
  extractor = await pipeline('feature-extraction', MODEL, { device: 'wasm', dtype: 'q8' });
  await sane();
  post({ type: 'ready', device: 'wasm' });
}

let queue = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  queue = queue.then(async () => {
    if (data.type === 'load') return load().catch((e: unknown) => post({ type: 'failed', error: String(e) }));
    try { post({ type: 'vectors', id: data.id, vectors: await embed(data.texts) }); } catch { post({ type: 'error', id: data.id }); }
  });
};
