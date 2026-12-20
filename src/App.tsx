import { useEffect, useRef, useState } from 'react'
import { BookOpen, Github, History, PanelRightOpen, X } from 'lucide-react'
import { AudioCard, LanguageCard, DecoderCard } from './Controls'
import { Guide, HistoryPanel } from './Dialogs'
import { LivePanel } from './Live'
import { Result } from './Result'
import { decodeAudio, startMic } from './audio'
import { saveRun } from './history'
import { recognize, type Phone, type RecognitionStatus } from './recognition'
import { errorMessage, recognitionOptions, type Settings, type Clip, type Run } from './types'

type ModelState = RecognitionStatus | 'idle' | 'error'
const labels: Record<ModelState, string> = {
  idle: 'uni2005', loading: 'model loading', ready: 'uni2005 ready', running: 'uni2005 ready', error: 'model error',
}
const defaults = { emit: 1, topK: 1, language: null }

export function App() {
  const [settings, setSettings] = useState<Settings>(defaults)
  const [timestamps, setTimestamps] = useState(true)
  const [model, setModel] = useState<ModelState>('idle')
  const [progress, setProgress] = useState('')
  const [clip, setClip] = useState<Clip | null>(null)
  const [run, setRun] = useState<Run | null>(null)
  const [panel, setPanel] = useState<'guide' | 'history' | 'live' | null>(null)
  const [error, setError] = useState('')
  const [recording, setRecording] = useState(false)
  const [level, setLevel] = useState(0)
  const mic = useRef<Awaited<ReturnType<typeof startMic>> | null>(null)
  const busy = !!progress
  const locked = busy || recording

  useEffect(() => {
    const release = () => {
      mic.current?.cancel()
      mic.current = null
      setRecording(false)
    }
    window.addEventListener('pagehide', release)
    return () => { window.removeEventListener('pagehide', release); release() }
  }, [])

  function complete(audio: Clip, phones: Phone[]) {
    const next: Run = {
      ...audio, ...settings, phones, seconds: audio.samples.length / 16000,
      id: crypto.randomUUID(), createdAt: Date.now(),
    }
    setClip(audio)
    setRun(next)
    setPanel(null)
    setError('')
    saveRun(next).catch(() => {
      setError('This result could not be saved in History. Export it before closing the tab.')
    })
  }

  async function analyze(audio: Clip) {
    setClip(audio)
    setRun(null)
    setError('')
    setProgress('Preparing model…')
    try {
      const phones = await recognize(audio.samples, recognitionOptions(settings), status => {
        setModel(status)
        if (status === 'running') setProgress('Recognizing…')
        if (status === 'loading') setProgress('Loading graph…')
      })
      complete(audio, phones)
    } catch (e) {
      setModel('error')
      setError('Recognition failed. ' + errorMessage(e))
    } finally {
      setProgress('')
    }
  }

  async function load(file?: File) {
    if (locked) return
    setProgress('Decoding audio…')
    setError('')
    try {
      let blob: Blob
      if (file) blob = file
      else {
        const response = await fetch(import.meta.env.BASE_URL + 'sample.wav')
        if (!response.ok) throw new Error('Reference clip unavailable.')
        blob = await response.blob()
      }
      const samples = await decodeAudio(blob)
      if (samples.length < 560) throw new Error('The audio is too short to transcribe.')
      await analyze({ samples, name: file?.name ?? 'sample.wav' })
    } catch (e) {
      setError(e instanceof DOMException ? 'Unable to decode this file. Try a WAV file your browser can play.' : errorMessage(e))
      setProgress('')
    }
  }

  async function record() {
    setError('')
    try {
      if (mic.current) {
        setProgress('Finishing recording…')
        const capture = mic.current
        mic.current = null
        setRecording(false)
        const samples = await capture.stop()
        if (samples.length < 560) throw new Error('No audio captured. Please record a longer clip.')
        await analyze({ name: 'Recording.wav', samples })
      } else {
        setProgress('Opening microphone…')
        mic.current = await startMic(undefined, setLevel)
        setRecording(true)
      }
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setProgress('')
    }
  }

  function restore(entry: Run) {
    setSettings({ language: entry.language, topK: entry.topK, emit: entry.emit })
    setClip({ name: entry.name, samples: entry.samples })
    setRun(entry)
    setError('')
    setPanel(null)
  }
  const close = () => setPanel(null)
  return <>
    <header className="header">
      <div className="wrap">
        <div className="brand">Allosaurus <span>web</span></div>
        <span className="tagline">universal phone recognizer · 2000+ languages</span>
        <div className="header-actions">
          <button className="btn guide-btn" aria-label="What is Allosaurus and how to use it" onClick={() => setPanel('guide')}>
            <BookOpen/><span>What is Allosaurus &amp; how to use</span><span>Guide</span>
          </button>
          <div className={'badge ' + model} role="status" title={labels[model]}>
            <span/>{labels[model]}
          </div>
          <button className="btn history-btn" aria-label="History" onClick={() => setPanel('history')} disabled={locked}>
            <PanelRightOpen/><History/><span>History</span>
          </button>
          <a className="btn repo" aria-label="Source repository" href="https://github.com/DilutionChoi/allosaurus-web" target="_blank" rel="noreferrer"><Github/></a>
        </div>
      </div>
    </header>
    <main className="wrap">
      <aside>
        <AudioCard clip={clip} busy={busy} recording={recording} level={level}
          onFile={load} onRecord={record} onLive={() => setPanel('live')}/>
        <LanguageCard language={settings.language} onChange={language => setSettings({ ...settings, language })}/>
        <DecoderCard settings={settings} change={setSettings} timestamps={timestamps} onTimestamps={() => setTimestamps(!timestamps)}
          disabled={locked || !clip} progress={progress} onRun={() => clip && analyze(clip)}/>
      </aside>
      <div>
        {error && <div role="alert" className="alert"><span>{error}</span>
          <button onClick={() => setError('')} aria-label="Dismiss"><X size={15}/></button></div>}
        <Result key={run?.id ?? 'empty'} run={run} blocked={locked || !!panel} timestamps={timestamps} onError={setError}/>
      </div>
    </main>
    {panel === 'guide' && <Guide close={close}/>}
    {panel === 'history' && <HistoryPanel close={close} restore={restore}/>}
    {panel === 'live' && <LivePanel close={close} settings={settings} onComplete={complete} onStatus={setModel}/>}
  </>
}
