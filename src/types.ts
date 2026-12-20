import type { Phone } from './recognition'

export interface Inventory {
  code: string
  name: string
  iso?: string
  glottocode?: string
  phones: string[]
}

export interface Settings {
  emit: number
  topK: number
  language: Inventory | null
}

export interface Clip {
  name: string
  samples: Float32Array
}

export interface Run extends Clip, Settings {
  id: string
  createdAt: number
  seconds: number
  phones: Phone[]
}

export const inventoryName = (language: Inventory | null) => language?.name ?? 'Universal (IPA)'
export const recognitionOptions = ({ emit, topK, language }: Settings) => ({
  emit, topK, inventory: language?.phones ?? null,
})

export function errorMessage(error: unknown) {
  if (error instanceof DOMException && error.name === 'NotAllowedError') {
    return 'Microphone access is blocked. Allow it in your browser and try again.'
  }
  if (error instanceof DOMException && error.name === 'NotFoundError') {
    return 'No microphone was found. Check your input device and try again.'
  }
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}
