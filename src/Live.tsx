import { useEffect, useRef, useState } from 'react'
import { Loader2, Mic, Square } from 'lucide-react'
import { startMic } from './audio'
import { Modal } from './Dialogs'
import { Level } from './Controls'
import { recognize, type Phone, type RecognitionStatus } from './recognition'
import { errorMessage, inventoryName, recognitionOptions, type Clip, type Settings } from './types'

type Props = {
  settings: Settings
  close: () => void
  onComplete: (clip: Clip, phones: Phone[]) => void
  onStatus: (state: RecognitionStatus | 'error') => void
}

export function LivePanel({ settings, close, onComplete, onStatus }: Props) {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'listening' | 'finishing'>('idle')
  const [level, setLevel] = useState(0)
  const [error, setError] = useState('')
  const [phones, setPhones] = useState<Phone[]>([])
  const [elapsed, setElapsed] = useState(0)
  const mic = useRef<Awaited<ReturnType<typeof startMic>> | null>(null)
  const display = useRef<HTMLDivElement>(null)
  const mounted = useRef(true)
  const pending = useRef(Promise.resolve())
  const result = useRef<Phone[]>([])
  const failed = useRef(false)
  useEffect(() => () => {
    mounted.current = false
    mic.current?.cancel()
  }, [])
  useEffect(() => {
    if (display.current) display.current.scrollTop = display.current.scrollHeight
  }, [phones])

  async function start() {
    setError('')
    setPhase('starting')
    setElapsed(0)
    setPhones([])
    result.current = []
    failed.current = false
    let offset = 0
    try {
      mic.current = await startMic(chunk => {
        const startTime = offset
        offset += chunk.length / 16000
        setElapsed(offset)
        pending.current = pending.current.then(async () => {
          if (!mounted.current || failed.current || chunk.length < 560) return
          const part = await recognize(chunk, recognitionOptions(settings), onStatus)
          if (!mounted.current) return
          result.current = result.current.concat(part.map(p => ({ ...p, start: p.start + startTime })))
          setPhones(result.current)
        }).catch(e => {
          failed.current = true
          mic.current?.cancel()
          mic.current = null
          onStatus('error')
          setError(errorMessage(e))
          setPhase('idle')
        })
      }, setLevel)
      if (!mounted.current) { mic.current.cancel(); return }
      setPhase('listening')
    } catch (e) {
      setError(errorMessage(e))
      setPhase('idle')
    }
  }

  async function finish() {
    if (!mic.current) return
    setPhase('finishing')
    try {
      const samples = await mic.current.stop()
      mic.current = null
      await pending.current
      if (failed.current) return
      if (samples.length >= 560) onComplete({ name: 'Live recording.wav', samples }, result.current)
      else { setError('No audio captured. Please try again.'); setPhase('idle') }
    } catch (e) {
      setError(errorMessage(e))
      setPhase('idle')
    }
  }

  return <Modal className="live" label="Live transcription" close={() => {
    if (phase === 'listening') void finish()
    else if (phase !== 'finishing') close()
  }}>
    <div className="modal-title">
      <h2>Live transcription</h2>
      <p>{inventoryName(settings.language)} · 1.5 second windows · emit {settings.emit.toFixed(2)}</p>
    </div>
    <div className="live-body">
      <div className="live-result" aria-live="polite" ref={display}>
        {phones.length ? phones.map((p,i) => <span className="ipa" key={i}>{p.phone}</span>) :
          <p className="ipa">{phase === 'listening' ? 'listening…' : 'phones appear here as you speak'}</p>}
      </div>
      {error && <p role="alert" className="red">{error}</p>}
      <div className="live-actions">
        {phase === 'listening' ? <>
          <button className="btn danger" onClick={finish}><Square/> Stop</button><Level value={level}/>
        </> : <button className="btn primary" onClick={start} disabled={phase !== 'idle'}>
          {phase === 'idle' ? <><Mic/> Start listening</> :
            <><Loader2 className="spin"/>{phase === 'starting' ? 'Opening microphone…' : 'Finishing…'}</>}
        </button>}
        <small>{phones.length} phones · {elapsed.toFixed(1)}s</small>
      </div>
    </div>
  </Modal>
}
