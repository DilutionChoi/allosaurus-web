import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronsUpDown, Loader2, Mic, Play, Radio, Search, Square, Upload } from 'lucide-react'
import { inventoryName, type Clip, type Inventory, type Settings } from './types'

type AudioProps = {
  clip: Clip | null
  busy: boolean
  recording: boolean
  level: number
  onFile: (file?: File) => void
  onRecord: () => void
  onLive: () => void
}

export function AudioCard({ clip, busy, recording, level, onFile, onRecord, onLive }: AudioProps) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!recording) return
    const start = performance.now()
    const timer = window.setInterval(() => setElapsed((performance.now() - start) / 1000), 100)
    return () => { clearInterval(timer); setElapsed(0) }
  }, [recording])
  return <section className="card control">
    <div className="control-title">
      <h2>Audio</h2>
      {recording ? <small>{elapsed.toFixed(1)}s</small> : clip && <small>{(clip.samples.length / 16000).toFixed(2)}s</small>}
    </div>
    <input type="file" ref={input} hidden accept="audio/*,.wav,.ogg,.m4a,.mp3,.flac,.webm"
      onChange={e => {
        const file = e.currentTarget.files?.[0]
        if (file) onFile(file)
        e.currentTarget.value = ''
      }} />
    <button className={'drop' + (dragging ? ' dragging' : '')} disabled={busy || recording}
      onClick={() => input.current?.click()}
      onDragOver={e => { e.preventDefault(); if (!busy && !recording) setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => {
        e.preventDefault()
        setDragging(false)
        const file = e.dataTransfer.files[0]
        if (file && !busy && !recording) onFile(file)
      }}>
      {recording ? <>
        <Mic size={16} className="red" />
        <span>Recording…</span>
        <Level value={level} />
      </> : <>
        <Upload size={16} />
        <span className={clip ? 'file-name' : ''}>{clip?.name ?? 'Drop a wav file or click to browse'}</span>
        <span className="micro">Decoded locally · never uploaded</span>
      </>}
    </button>
    <div className="sources">
      <button className={'outline' + (recording ? ' red' : '')} disabled={busy} onClick={onRecord}>
        {recording ? <><Square size={14} /> Stop</> : <><Mic size={14} /> Record</>}
      </button>
      <button className="outline" disabled={busy || recording} onClick={onLive}><Radio size={14} /> Live</button>
    </div>
    <button className="reference" disabled={busy || recording} onClick={() => onFile()}>Try the project's reference clip</button>
  </section>
}

export function Level({ value }: { value: number }) {
  return <span className="meter" aria-label="Microphone level"><span style={{ width: value * 100 + '%' }} /></span>
}

const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function LanguageCard({ language, onChange }: {
  language: Inventory | null, onChange: (choice: Inventory | null) => void
}) {
  const [languages, setLanguages] = useState<Inventory[]>([])
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)
  const [above, setAbove] = useState(false)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    fetch(import.meta.env.BASE_URL + 'inventories.json')
      .then(response => {
        if (!response.ok) throw new Error()
        return response.json()
      })
      .then(setLanguages).catch(() => setError(true))
  }, [])
  useEffect(() => {
    if (!open) return
    function away(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])
  const matches = useMemo(() => {
    const term = normalize(query.trim())
    const rows: (Inventory | null)[] = languages.filter(item =>
      normalize([item.name, item.iso, item.glottocode, item.code].join(' ')).includes(term))
    if ('universal (ipa)'.includes(term)) rows.unshift(null)
    return rows
  }, [query, languages])
  const select = (option: Inventory | null) => {
    onChange(option)
    setOpen(false)
    toggle.current?.focus()
  }
  useEffect(() => {
    if (open) ref.current?.querySelector('#inventory-' + index)?.scrollIntoView({ block: 'nearest' })
  }, [index, open, matches])
  return <section className="card control">
    <div className="control-title">
      <h2>Phone inventory</h2>
      <small>{languages.length || '…'} languages</small>
    </div>
    <div className="picker" ref={ref} onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
    }}>
      <button className="picker-toggle" aria-haspopup="listbox" aria-expanded={open} ref={toggle}
        onClick={e => {
          const rect = e.currentTarget.getBoundingClientRect()
          setAbove(innerHeight - rect.bottom < 336 && rect.top > innerHeight - rect.bottom)
          setQuery('')
          setIndex(0)
          setOpen(!open)
        }}>
        <span>{inventoryName(language)}</span><ChevronsUpDown size={14}/>
      </button>
      {open && <div className={'choices' + (above ? ' above' : '')}>
        <label><Search size={14} />
          <input autoFocus value={query} autoComplete="off" spellCheck={false}
            role="combobox" aria-label="Search languages" aria-controls="inventory" aria-expanded
            aria-activedescendant={matches.length ? 'inventory-' + index : undefined}
            placeholder="Language, ISO 639-3 or glottocode"
            onChange={e => { setIndex(0); setQuery(e.target.value) }}
            onKeyDown={e => {
              if (e.key === 'Escape') { setOpen(false); toggle.current?.focus() }
              if (e.key === 'Enter' && matches.length) select(matches[index])
              if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
                e.preventDefault()
                setIndex(Math.max(0, Math.min(matches.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1))))
              }
            }} />
        </label>
        <div role="listbox" id="inventory" aria-label="Phone inventory">
          {matches.map((item, n) => {
            const current = item?.code === language?.code
            return <button key={item?.code ?? 'universal'} id={'inventory-' + n}
              className={index === n ? 'focused' : ''} role="option" aria-selected={current} tabIndex={-1}
              onMouseDown={event => event.preventDefault()} onClick={() => select(item)}
              title={item ? [item.name, item.iso, item.glottocode].filter(Boolean).join(' · ') : 'Universal (IPA)'}>
              <span>{inventoryName(item)}</span><small>{item ? item.iso ?? 'NA' : 'IPA'}</small>
              {current && <Check size={12} />}
            </button>
          })}
          {!matches.length && <p className="helper">No languages found.</p>}
        </div>
      </div>}
    </div>
    {error ? <p className="helper red">Language data unavailable. Reload to try again.</p> :
      <p className="helper">Restricts the decoder to that language’s attested phone set. {language ?
        language.name + ' uses ' + language.phones.length + ' phones.' : 'Universal keeps all 229 phones.'}</p>}
  </section>
}

type DecoderProps = {
  settings: Settings
  change: (next: Settings) => void
  timestamps: boolean
  onTimestamps: () => void
  disabled: boolean
  progress: string
  onRun: () => void
}

export function DecoderCard({ settings, change, timestamps, onTimestamps, disabled, progress, onRun }: DecoderProps) {
  const { emit, topK } = settings
  const percent = (emit - 0.5) / 1.5 * 100 + '%'
  return <section className="card control decoder">
    <h2 className="control-title">Decoder</h2>
    <div className="setting">
      <div className="line"><label htmlFor="emit">Emit factor</label><small>{emit.toFixed(2)}</small></div>
      <input type="range" id="emit" min="0.5" max="2" step="0.05" value={emit}
        style={{ background: 'linear-gradient(to right, var(--primary) ' + percent + ', #d2dbda ' + percent + ')' }}
        onChange={e => change({ ...settings, emit: Number(e.target.value) })} />
      <p className="helper">Below 1.00 merges phones, above 1.00 emits more.</p>
    </div>
    <div className="setting">
      <div>Top-K candidates</div>
      <div className="topk" role="group" aria-label="Top-K candidates">
        {[1, 3, 5, 10].map(k => <button key={k} aria-pressed={topK === k}
          onClick={() => change({ ...settings, topK: k })}>{k}</button>)}
      </div>
    </div>
    <div className="setting line">
      <label htmlFor="timestamps">Timestamps</label>
      <button className="switch" id="timestamps" role="switch" aria-checked={timestamps} onClick={onTimestamps}><span /></button>
    </div>
    <button className="btn primary run" disabled={disabled} onClick={onRun}>
      {progress ? <Loader2 className="spin"/> : <Play/>}{progress || 'Run recognition'}
    </button>
  </section>
}
