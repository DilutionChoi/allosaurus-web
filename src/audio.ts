const RATE = 16_000

export async function decodeAudio(blob: Blob): Promise<Float32Array> {
  // Match the original workspace’s two stages. Decoding directly at 16 kHz
  // can change scores on frames where two phones are almost tied.
  const bytes = await blob.arrayBuffer()
  const decoder = new AudioContext()
  let audio: AudioBuffer
  try {
    audio = await decoder.decodeAudioData(bytes)
  } finally {
    await decoder.close()
  }
  const renderer = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * RATE)), RATE)
  const source = renderer.createBufferSource()
  source.buffer = audio
  source.connect(renderer.destination)
  source.start()
  return (await renderer.startRendering()).getChannelData(0)
}

// The worklet runs on the audio thread. It never passes incoming audio to
// the output. The UI receives level readings and complete 1.5 second windows.
const micProcessor = `
class Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buffer = new Float32Array(Math.round(sampleRate * 1.5))
    this.offset = 0
    this.lastMeter = 0
    this.port.onmessage = () => {
      this.done = true
      if (this.offset) this.port.postMessage(this.buffer.slice(0, this.offset))
      this.port.postMessage('done')
    }
  }
  process(inputs) {
    if (this.done) return false
    const input = inputs[0][0]
    if (!input) return true
    for (let i = 0; i < input.length; i++) {
      this.buffer[this.offset++] = input[i]
      if (this.offset === this.buffer.length) {
        this.port.postMessage(this.buffer)
        this.offset = 0
      }
    }
    if (currentTime - this.lastMeter >= 0.04) {
      let energy = 0
      for (const value of input) energy += value * value
      this.port.postMessage(Math.min(1, Math.sqrt(energy / input.length) * 5))
      this.lastMeter = currentTime
    }
    return true
  }
}
registerProcessor('capture', Capture)
`

async function resample(samples: Float32Array, from: number): Promise<Float32Array> {
  if (from === RATE || !samples.length) return samples
  const renderer = new OfflineAudioContext(1, Math.max(1, Math.round(samples.length * RATE / from)), RATE)
  const source = renderer.createBufferSource()
  source.buffer = renderer.createBuffer(1, samples.length, from)
  source.buffer.getChannelData(0).set(samples)
  source.connect(renderer.destination)
  source.start()
  return (await renderer.startRendering()).getChannelData(0)
}

export async function startMic(
  onChunk?: (samples: Float32Array) => void,
  onLevel?: (level: number) => void,
) {
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
    throw new Error('Microphone input requires a modern browser on localhost or HTTPS.')
  }
  // Keep the microphone at its native rate. Firefox requires the input
  // stream and its context to match. Resample off the audio thread.
  const context = new AudioContext()
  let stream: MediaStream | undefined
  let node: AudioWorkletNode | undefined
  let cancelled = false
  let finish: (() => void) | undefined
  function release() {
    stream?.getTracks().forEach(track => track.stop())
    node?.disconnect()
    node?.port.close()
    if (context.state !== 'closed') void context.close()
    onLevel?.(0)
  }
  try {
    await context.resume()
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, autoGainControl: false, echoCancellation: false, noiseSuppression: false },
    })
    const url = URL.createObjectURL(new Blob([micProcessor], { type: 'text/javascript' }))
    try {
      await context.audioWorklet.addModule(url)
    } finally {
      URL.revokeObjectURL(url)
    }
    node = new AudioWorkletNode(context, 'capture', { channelCount: 1, channelCountMode: 'explicit' })
    const chunks: Float32Array[] = []
    let pending = Promise.resolve()
    let failure: unknown
    node.port.onmessage = ({ data }: MessageEvent<Float32Array | number | 'done'>) => {
      if (cancelled) return
      if (data === 'done') return finish?.()
      if (typeof data === 'number') return onLevel?.(data)
      pending = pending.then(async () => {
        const chunk = await resample(data, context.sampleRate)
        if (cancelled) return
        chunks.push(chunk)
        // The recognition worker can take ownership of the transferred buffer.
        onChunk?.(chunk.slice())
      }).catch(error => { failure = error })
    }
    context.createMediaStreamSource(stream).connect(node).connect(context.destination)

    async function stop() {
      if (cancelled) return new Float32Array()
      await new Promise<void>(resolve => {
        // The audio thread may already be suspended if a device disappeared.
        const timeout = window.setTimeout(resolve, 500)
        finish = () => { clearTimeout(timeout); resolve() }
        node!.port.postMessage('stop')
      })
      release()
      await pending
      if (failure) throw failure
      const samples = new Float32Array(chunks.reduce((n, chunk) => n + chunk.length, 0))
      let offset = 0
      for (const chunk of chunks) {
        samples.set(chunk, offset)
        offset += chunk.length
      }
      return samples
    }
    let result: Promise<Float32Array> | undefined
    return {
      stop: () => result ??= stop(),
      cancel() {
        cancelled = true
        finish?.()
        release()
      },
    }
  } catch (error) {
    release()
    throw error
  }
}

export type PlaybackState = 'playing' | 'paused' | 'stopped'

export function createPlayer(
  samples: Float32Array,
  onUpdate: (time: number, state: PlaybackState) => void,
) {
  let context: AudioContext | undefined
  let buffer: AudioBuffer | undefined
  let source: AudioBufferSourceNode | undefined
  let frame = 0
  let startedAt = 0
  let offset = 0
  const duration = samples.length / RATE
  let until = duration
  let disposed = false
  function position() {
    return Math.min(until, offset + context!.currentTime - startedAt)
  }
  function detach() {
    cancelAnimationFrame(frame)
    if (source) {
      source.onended = null
      source.stop()
      source.disconnect()
      source = undefined
    }
  }
  function stop() {
    detach()
    offset = 0
    until = duration
    if (!disposed) onUpdate(0, 'stopped')
  }
  function tick() {
    if (!source) return
    onUpdate(position(), 'playing')
    frame = requestAnimationFrame(tick)
  }
  function play(start?: number, end?: number) {
    if (disposed) return
    if (start === undefined && source) return
    detach()
    if (start !== undefined) {
      offset = Math.max(0, start)
      until = duration
    }
    if (end !== undefined) until = Math.min(duration, end)
    if (offset >= until) return stop()
    context ??= new AudioContext()
    if (context.state !== 'running') void context.resume()
    if (!buffer) {
      buffer = context.createBuffer(1, samples.length, RATE)
      buffer.getChannelData(0).set(samples)
    }
    source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    source.onended = stop
    startedAt = context.currentTime
    source.start(startedAt, offset, until - offset)
    tick()
  }
  return {
    play,
    stop,
    pause() {
      if (!source) return
      offset = position()
      detach()
      onUpdate(offset, 'paused')
    },
    dispose() {
      disposed = true
      detach()
      if (context) void context.close()
      context = undefined
      buffer = undefined
    },
  }
}
