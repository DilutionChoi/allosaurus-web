const STORE = 'runs'
const AUDIO = 'recordings'
const PREFIX = 'allosaurus:run:'
const AUDIO_PREFIX = 'allosaurus:audio:'
type Run = { id: string, createdAt: number, samples: Float32Array }

// IndexedDB preserves typed arrays through structured cloning. Wait for
// commit so storage failures reach the UI even if the request succeeded.
function inDatabase<T>(
  mode: IDBTransactionMode,
  perform: (runs: IDBObjectStore, audio: IDBObjectStore) => T,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('allosaurus-web', 1)
    open.onupgradeneeded = () => {
      open.result.createObjectStore(STORE, { keyPath: 'id' })
      open.result.createObjectStore(AUDIO)
    }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      let tx: IDBTransaction | undefined
      try {
        tx = db.transaction([STORE, AUDIO], mode)
        const result = perform(tx.objectStore(STORE), tx.objectStore(AUDIO))
        tx.oncomplete = () => resolve(result)
        tx.onabort = () => reject(tx?.error)
      } catch (error) {
        tx?.abort()
        reject(error)
      } finally {
        // close() lets pending transactions commit before releasing the DB.
        db.close()
      }
    }
  })
}

function fallback() {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

// Only encode the recording for browsers where IndexedDB is unavailable.
// Plain JSON would expand a Float32Array into thousands of named fields.
function encode(value: Float32Array) {
  const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
  let raw = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(raw)
}

export async function saveRun<T extends Run>(run: T): Promise<void> {
  const { samples, ...metadata } = run
  const key = PREFIX + run.id
  const storage = fallback()
  try {
    await inDatabase('readwrite', (runs, audio) => {
      runs.put(metadata)
      audio.put(samples, run.id)
    })
  } catch (error) {
    if (!storage) throw error
    const previous = storage.getItem(key)
    storage.setItem(key, JSON.stringify(metadata))
    try {
      storage.setItem(AUDIO_PREFIX + run.id, encode(samples))
    } catch (storageError) {
      if (previous === null) storage.removeItem(key)
      else storage.setItem(key, previous)
      throw storageError
    }
    return
  }
  storage?.removeItem(key)
  storage?.removeItem(AUDIO_PREFIX + run.id)
}

export async function readRun<T>(id: string): Promise<T | undefined> {
  const storage = fallback()
  const metadata = storage?.getItem(PREFIX + id)
  if (metadata) {
    const data = storage?.getItem(AUDIO_PREFIX + id)
    if (data == null) return undefined
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
    return { ...JSON.parse(metadata), samples: new Float32Array(bytes.buffer) }
  }
  const [entry, samples] = await inDatabase('readonly', (runs, audio) => [runs.get(id), audio.get(id)])
  if (!entry.result || !samples.result) return undefined
  return { ...entry.result, samples: samples.result }
}

export async function listRuns<T>(): Promise<Omit<T, 'samples'>[]> {
  const storage = fallback()
  const runs = new Map<string, Omit<T, 'samples'> & Pick<Run, 'id' | 'createdAt'>>()
  try {
    const entries = await inDatabase('readonly', store => store.getAll())
    for (const run of entries.result) runs.set(run.id, run)
  } catch (error) {
    if (!storage) throw error
  }
  // Pick up runs saved during earlier sessions with restricted storage.
  if (storage) {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (!key?.startsWith(PREFIX)) continue
      const data = storage.getItem(key)
      if (!data) continue
      try {
        const run = JSON.parse(data)
        runs.set(run.id, run)
      } catch {
        // One corrupt recording shouldn't prevent loading the rest.
      }
    }
  }
  return [...runs.values()].sort((a, b) => b.createdAt - a.createdAt)
}

export async function deleteRun(id: string): Promise<void> {
  const key = PREFIX + id
  const storage = fallback()
  try {
    await inDatabase('readwrite', (runs, audio) => {
      runs.delete(id)
      audio.delete(id)
    })
  } catch (error) {
    if (!storage?.getItem(key)) throw error
  }
  storage?.removeItem(key)
  storage?.removeItem(AUDIO_PREFIX + id)
}
