import type { Phone, RecognitionOptions } from './index'

// The exported graph returns raw logits. Unit 0 is the CTC blank.
export function decode(
  scores: Float32Array,
  labels: string[],
  seconds: number,
  { inventory, emit, topK }: RecognitionOptions,
): Phone[] {
  const allowed = inventory && new Set(inventory)
  const units = labels.map((_, i) => i).slice(1)
  const ids = allowed ? units.filter(i => allowed.has(labels[i])) : units
  if (!ids.length) throw new Error('No model phones match this inventory.')

  const width = labels.length
  const frameStep = seconds / (scores.length / width)
  const blankPenalty = Math.log(emit)
  const phones: Phone[] = []
  let previous = 0
  for (let offset = 0; offset < scores.length; offset += width) {
    // Comparing logits directly cancels the shared log-softmax normalizer.
    const blank = scores[offset] - blankPenalty
    let best = ids[0]
    for (const id of ids) {
      if (scores[offset + id] > scores[offset + best]) best = id
    }
    const peak = scores[offset + best]
    // Slight numerical and resampling differences can flip near ties.
    const nearTie = emit >= 1 && blank - peak < 0.15
    if (!Number.isFinite(peak) || (blank > peak && !nearTie)) {
      previous = 0
      continue
    }
    if (previous === best) continue
    previous = best

    // Inventory and emit only affect selection. Report the model's original
    // posteriors, including blank in the denominator but not in the list.
    const frame = scores.subarray(offset, offset + width)
    const max = Math.max(...frame)
    let sum = 0
    for (const score of frame) sum += Math.exp(score - max)
    const candidates = units.slice().sort((a, b) => frame[b] - frame[a])
      .slice(0, topK)
      .map(id => ({ phone: labels[id], probability: Math.exp(frame[id] - max) / sum }))

    phones.push({
      phone: labels[best],
      probability: Math.exp(peak - max) / sum,
      start: (offset / width) * frameStep,
      duration: 0,
      candidates,
    })
  }
  return phones
}
