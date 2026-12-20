import { memo, useEffect, useRef, useState } from 'react'
import { Check, Copy, Download, FileText, Pause, Play, Square, Table2 } from 'lucide-react'
import { createPlayer, type PlaybackState } from './audio'
import { exportRun, transcription } from './export'
import { inventoryName, type Run } from './types'
import type { Phone } from './recognition'

function ExportMenu({ run }: { run: Run | null }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  function download(format: 'txt' | 'csv') {
    if (run) exportRun(run, format)
    setOpen(false)
    toggle.current?.focus()
  }
  return <div className="export" ref={ref} onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
  }} onKeyDown={e => {
    if (e.key === 'Escape') { setOpen(false); toggle.current?.focus() }
  }}>
    <button ref={toggle} className="btn" disabled={!run?.phones.length} onClick={() => setOpen(!open)}
      aria-expanded={open}><Download/> Export</button>
    {open && <div className="popup">
      <button onClick={() => download('txt')}><FileText size={15} /> Plain text (.txt)</button>
      <button onClick={() => download('csv')}><Table2 size={15} /> Timing table (.csv)</button>
    </div>}
  </div>
}

const CandidateTable = memo(function CandidateTable({ run }: { run: Run }) {
  return <div className="candidates">
    <h3>Top-{run.topK} per emitting frame</h3>
    <div className="scroll-table">
      <table>
        <thead><tr><th>Frame</th><th>Candidates (p)</th></tr></thead>
        <tbody>{run.phones.map((p, i) => <tr key={i}>
          <td>{p.start.toFixed(2)}s</td>
          <td><div>{p.candidates.map(c =>
            <span key={c.phone}><span className="ipa">{c.phone}</span> {c.probability.toFixed(3)}</span>
          )}</div></td>
        </tr>)}</tbody>
      </table>
    </div>
  </div>
})

function activeIndex(phones: Phone[], time: number) {
  let low = 0
  let high = phones.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (phones[mid].start <= time) low = mid + 1
    else high = mid
  }
  const p = phones[low - 1]
  return p && time < p.start + p.duration ? low - 1 : -1
}

export function Result({ run, timestamps, blocked, onError }: {
  run: Run | null, timestamps: boolean, blocked: boolean, onError: (message: string) => void
}) {
  const [state, setState] = useState<PlaybackState>('stopped')
  const [active, setActive] = useState(-1)
  const [copied, setCopied] = useState(false)
  const player = useRef<ReturnType<typeof createPlayer> | null>(null)
  const line = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!run) return
    const audio = createPlayer(run.samples, (time, next) => {
      setState(next)
      setActive(next === 'stopped' ? -1 : activeIndex(run.phones, time))
      if (marker.current) marker.current.style.left = (time / run.seconds * 100) + '%'
    })
    player.current = audio
    return () => { audio.dispose(); player.current = null }
  }, [run])
  useEffect(() => {
    if (blocked) player.current?.stop()
  }, [blocked])
  useEffect(() => {
    const el = line.current?.children[active]
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.top < 58 || rect.bottom > window.innerHeight) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [active])
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])
  function play(phone?: Phone) {
    try {
      player.current?.play(phone?.start, phone ? phone.start + phone.duration : undefined)
    } catch {
      onError('Playback failed. Please check the audio output on this device.')
    }
  }
  async function copy() {
    if (!run) return
    try {
      await navigator.clipboard.writeText(transcription(run))
      setCopied(true)
    } catch {
      onError('Clipboard access is unavailable. Use Export to save the text.')
    }
  }
  return <div className="output">
    <section className="card">
      <div className="result-head">
        <h2>Transcription</h2>
        {run && <div className="stats">
          {run.phones.length} phones <span>/</span> {run.seconds.toFixed(2)}s <span>/</span>
          <span className="inventory-name">{inventoryName(run.language)}</span>
        </div>}
        <div className="actions">
          <button className="btn primary" disabled={!run || blocked}
            title={run ? 'Play the audio and follow the phones' : 'Audio for this run is not available'}
            onClick={() => state === 'playing' ? player.current?.pause() : play()}>
            {state === 'playing' ? <><Pause/> Pause</> : <><Play/> {state === 'paused' ? 'Resume' : 'Play'}</>}
          </button>
          {state !== 'stopped' && <button className="btn" onClick={() => player.current?.stop()}><Square/> Stop</button>}
          <button className="btn" disabled={!run?.phones.length} onClick={copy}>
            {copied ? <><Check/> Copied</> : <><Copy/> Copy</>}
          </button>
          <ExportMenu run={run}/>
        </div>
      </div>
      {!run || !run.phones.length ? <div className="empty">
        <p className="ipa">{run ? 'no phones detected' : 'no transcription yet'}</p>
        <p className="helper">{run ? 'Check the audio level or try a different inventory or emit factor.' :
          'Load a wav file, record from the microphone, or open the reference clip. The model runs in this tab and the IPA phones land here.'}</p>
      </div> : <>
        <div className="phone-line" ref={line}>
          {run.phones.map((phone, i) => <button key={i} className={'ipa phone' + (i === active ? ' active' : '')}
            title={phone.start.toFixed(3) + 's · ' + Math.round(phone.probability * 100) + '%'}
            onClick={() => play(phone)} disabled={blocked}>
            {phone.phone}{timestamps && <span>{phone.start.toFixed(2)}</span>}
          </button>)}
        </div>
        <div className="timeline">
          <div className="track">
            {run.phones.map((p, i) => <button key={i}
              title={p.phone + ' · ' + p.start.toFixed(3) + 's · ' + Math.round(p.duration * 1000) + 'ms'}
              className={i === active ? 'active' : ''} onClick={() => play(p)} disabled={blocked}
              style={{ left: p.start / run.seconds * 100 + '%', width: p.duration / run.seconds * 100 + '%' }} />)}
            <div className="marker" ref={marker} hidden={state === 'stopped'} />
          </div>
          <div className="ticks">{[0,1,2,3,4,5].map(n => <span key={n}>{(n * run.seconds / 5).toFixed(2)}s</span>)}</div>
        </div>
        {run.topK > 1 && <CandidateTable run={run}/>}
      </>}
    </section>
    <p className="micro footnote">Client-side only · model uni2005 · GPL-3.0</p>
  </div>
}
