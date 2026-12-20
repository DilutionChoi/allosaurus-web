export type RecognitionOptions = {
  emit: number
  topK: number
  inventory: string[] | null
}

export type Candidate = { phone: string, probability: number }
export type Phone = Candidate & { start: number, duration: number, candidates: Candidate[] }
export type RecognitionStatus = 'loading' | 'ready' | 'running'
export type RecognitionRequest = {
  samples: Float32Array
  options: RecognitionOptions
  modelBase: string
}
export type RecognitionResponse =
  | { status: RecognitionStatus }
  | { phones: Phone[] }
  | { error: string }

let worker: Worker | undefined
let queue = Promise.resolve()

// Reuse a single copy of the model. Live windows can arrive during startup,
// so send each one only after the previous result has been delivered.
export function recognize(
  samples: Float32Array,
  options: RecognitionOptions,
  onStatus?: (status: RecognitionStatus) => void,
): Promise<Phone[]> {
  const result = queue.then(() => new Promise<Phone[]>((resolve, reject) => {
    worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    const active = worker
    active.onerror = event => {
      active.terminate()
      worker = undefined
      reject(new Error(event.message || 'The recognition worker could not start.'))
    }
    active.onmessage = ({ data }: MessageEvent<RecognitionResponse>) => {
      if ('status' in data) {
        onStatus?.(data.status)
        return
      }
      active.onmessage = active.onerror = null
      if ('error' in data) reject(new Error(data.error))
      else resolve(data.phones)
    }
    const base = new URL(import.meta.env.BASE_URL, document.baseURI)
    const modelBase = new URL('model/', base).href
    // Keep the original buffer for playback and history.
    const copy = samples.slice()
    active.postMessage({ samples: copy, options, modelBase } satisfies RecognitionRequest, [copy.buffer])
  }))
  queue = result.then(() => {}, () => {})
  return result
}
