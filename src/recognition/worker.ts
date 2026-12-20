import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { decode } from './decode'
import type { Phone, RecognitionRequest, RecognitionResponse } from './index'

// Single-threaded WASM works on localhost without cross-origin isolation.
env.wasm.numThreads = 1
env.wasm.wasmPaths = { wasm: new URL(wasmUrl, import.meta.url).href }

function send(message: RecognitionResponse) {
  self.postMessage(message)
}

async function loadModel(base: string) {
  send({ status: 'loading' })
  const [model, vocab] = await Promise.all(['model.onnx', 'vocab.json'].map(async file => {
    const response = await fetch(new URL(file, base))
    if (!response.ok) throw new Error(`Could not load ${file} (HTTP ${response.status}).`)
    return response
  }))
  const { vocab: ids } = await vocab.json() as { vocab: Record<string, number> }
  const labels = Object.keys(ids).sort((a, b) => ids[a] - ids[b])
  const session = await InferenceSession.create(await model.arrayBuffer(), {
    executionProviders: ['wasm'],
  })
  return { session, labels }
}

let model: Awaited<ReturnType<typeof loadModel>> | undefined
const RATE = 16_000
const BLOCK = 30 * RATE
const CONTEXT = 0.6 * RATE

async function transcribe({ samples, options, modelBase }: RecognitionRequest) {
  model ??= await loadModel(modelBase)
  send({ status: 'running' })
  const { session, labels } = model
  const phones: Phone[] = []

  // Limit peak WASM memory for long recordings. Feed overlapping context to
  // the bidirectional network and only keep predictions inside each block.
  for (let i = 0; i < samples.length; i += BLOCK) {
    const from = Math.max(0, i - CONTEXT)
    const to = Math.min(samples.length, i + BLOCK + CONTEXT)
    const chunk = samples.subarray(from, to)
    // A single feature frame or a constant signal has zero variance, so
    // utterance normalization in the graph would produce NaNs.
    if (chunk.length < 560 || !chunk.some(value => value !== chunk[0])) continue
    const wav = new Tensor('float32', chunk, [1, chunk.length])
    const { logits } = await session.run({ wav })
    try {
      if (logits.dims[2] !== labels.length || logits.type !== 'float32') {
        throw new Error('The model and phone vocabulary do not match.')
      }
      const decoded = decode(logits.data as Float32Array, labels, chunk.length / RATE, options)
      for (const phone of decoded) {
        phone.start += from / RATE
        if (phone.start >= i / RATE && phone.start < (i + BLOCK) / RATE) phones.push(phone)
      }
    } finally {
      wav.dispose()
      logits.dispose()
    }
  }

  for (let i = 0; i < phones.length; i++) {
    const end = phones[i + 1]?.start ?? samples.length / RATE
    phones[i].duration = Math.min(0.6, Math.max(0.03, end - phones[i].start))
  }
  return phones
}

self.onmessage = async ({ data }: MessageEvent<RecognitionRequest>) => {
  try {
    const phones = await transcribe(data)
    send({ status: 'ready' })
    send({ phones })
  } catch (error) {
    send({ error: error instanceof Error ? error.message : 'Recognition failed.' })
  }
}
