import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Trash2, X } from 'lucide-react'
import { deleteRun, listRuns, readRun } from './history'
import { inventoryName, type Run } from './types'
import { transcription } from './export'

export function Modal({ className, children, close, label }: {
  className: string, children: ReactNode, close: () => void, label: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = previous
    }
  }, [])
  return <dialog ref={ref} className={className} aria-label={label}
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.currentTarget === e.target) close() }}>
    <div className="modal-content">
      <button className="close" aria-label="Close" onClick={close}><X size={16}/></button>
      {children}
    </div>
  </dialog>
}

export function Guide({ close }: { close: () => void }) {
  return <Modal className="guide" label="What is Allosaurus & how to use it" close={close}>
    <div className="modal-title">
      <h2>What is Allosaurus &amp; how to use it</h2>
      <p>A universal phone recognizer that runs entirely in this tab.</p>
    </div>
    <div className="guide-body">
      <section>
        <h3>What Allosaurus is</h3>
        <p>Allosaurus is a pretrained universal phone recognizer. It listens to speech and writes the sounds it hears in the International Phonetic Alphabet (IPA). The model comes from the ICASSP 2020 paper <i>Universal Phone Recognition with a Multilingual Allophone System</i> (Li et al.).</p>
        <p>One acoustic model covers more than 2,000 languages. It uses a shared set of 229 phones. A transcription describes how the speech sounds. It does not give you spelling, words or a translation.</p>
      </section>
      <section>
        <h3>What runs here</h3>
        <p>This workspace runs the uni2005 acoustic model in your browser with ONNX Runtime and WebAssembly. The model converts 16 kHz mono audio to 8 kHz, extracts MFCC features, normalizes them and stacks three frames at a time. A greedy CTC decoder selects phones using your inventory and emit factor.</p>
        <p>The 45 MB model, runtime and language data are included in the local app. You can run it offline.</p>
      </section>
      <section>
        <h3>How to use it</h3>
        <ol>
          <li><b>Load audio.</b> Choose a wav, mp3, m4a or ogg file your browser can decode. Record captures a clip. Live transcribes speech in 1.5 second windows. The reference clip is Allosaurus’s own sample.wav.</li>
          <li><b>Pick the inventory.</b> Universal keeps all 229 phones. Choose a language by name, ISO 639-3 code or Glottocode to restrict the decoder to phones in its inventory.</li>
          <li><b>Set the decoder.</b> An emit factor below 1.00 favors fewer phones. Values above 1.00 let more through. Top-K shows the strongest candidates for each emitted frame. Timestamps show the start time in seconds beside each phone.</li>
          <li><b>Run recognition.</b> A new file is transcribed automatically. Use Run recognition to apply a different inventory, emit factor or Top-K to the same recording.</li>
          <li><b>Read the result.</b> Click a phone or its timeline segment to hear it. Hover for timing details. Play follows the transcription. Pause keeps your place and Stop returns to the start. Copy the IPA text or export a text or CSV file.</li>
        </ol>
      </section>
      <section>
        <h3>Reading the output</h3>
        <p>Each phone has a start time and a model probability. The time in the table identifies the frame where the decoder emitted that phone. The candidates show the original model probabilities across languages, so the first candidate may differ from the phone chosen for a specific language.</p>
      </section>
      <section>
        <h3>Limits worth knowing</h3>
        <ul>
          <li>Allosaurus does not identify the language automatically.</li>
          <li>Similar phones such as <span className="ipa">l</span> and <span className="ipa">l̪</span> can be confused.</li>
          <li>CTC boundaries are approximate. The timeline estimates durations from neighboring phones.</li>
          <li>Live mode uses shorter windows and has less context than a full recording. Results may differ.</li>
        </ul>
      </section>
      <section>
        <h3>Privacy</h3>
        <p>Audio and transcriptions stay in this browser. There is no account or remote processing. Reopen recordings or remove them from History. Clearing browser storage also removes them.</p>
      </section>
      <section>
        <h3>Reference</h3>
        <p><a href="https://arxiv.org/abs/2002.11800" target="_blank" rel="noreferrer">Universal Phone Recognition with a Multilingual Allophone System</a> · <a href="https://github.com/xinjli/allosaurus" target="_blank" rel="noreferrer">xinjli/allosaurus</a> · <a href="https://huggingface.co/allan-valin/allosaurus-onnx" target="_blank" rel="noreferrer">ONNX model</a> · GPL-3.0</p>
      </section>
    </div>
  </Modal>
}

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
})

export function HistoryPanel({ close, restore }: { close: () => void, restore: (run: Run) => void }) {
  const [entries, setEntries] = useState<Omit<Run, 'samples'>[] | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<string | 'all' | null>(null)
  useEffect(() => {
    listRuns<Run>().then(setEntries).catch(() => setError('History is unavailable in this browser.'))
  }, [])

  async function remove() {
    if (!pending || !entries) return
    const ids = pending === 'all' ? entries.map(r => r.id) : [pending]
    setPending(null)
    try {
      await Promise.all(ids.map(deleteRun))
      setEntries(entries.filter(e => !ids.includes(e.id)))
    } catch {
      setError('Could not delete all selected entries. Reopen History to refresh.')
    }
  }
  async function load(id: string) {
    try {
      const entry = await readRun<Run>(id)
      if (!entry) throw new Error()
      restore(entry)
    } catch {
      setError('This recording is no longer available.')
    }
  }
  return <Modal className="history" label="History" close={close}>
    <div className="modal-title">
      <div className="line">
        <h2>History</h2>
        {!!entries?.length && <button onClick={() => setPending('all')}><Trash2 size={15} /> Clear all</button>}
      </div>
      <p>Stored in this browser only.</p>
    </div>
    {error && <p className="alert" role="alert">{error}</p>}
    {pending && <div className="confirm">
      <p>{pending === 'all' ? 'Delete all recordings and transcriptions?' : 'Delete this recording and transcription?'}</p>
      <button className="btn" onClick={() => setPending(null)}>Cancel</button>
      <button className="btn danger" onClick={remove}>Delete</button>
    </div>}
    <div className="entries">
      {!entries && !error && <p>Loading history…</p>}
      {entries?.length === 0 && <p>No transcriptions yet.</p>}
      {entries?.map(entry => <div className="entry" key={entry.id}>
        <button onClick={() => load(entry.id)}>
          <span className="line"><strong>{entry.name}</strong><time>{dateFormat.format(entry.createdAt)}</time></span>
          <span className="ipa">{transcription(entry) || 'no phones detected'}</span>
          <span className="stats">{entry.phones.length} phones <span>/</span>{entry.seconds.toFixed(2)}s <span>/</span>{inventoryName(entry.language)}</span>
        </button>
        <button className="delete" aria-label={'Delete ' + entry.name} onClick={() => setPending(entry.id)}><Trash2 size={14} /></button>
      </div>)}
    </div>
  </Modal>
}
