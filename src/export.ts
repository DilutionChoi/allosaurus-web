import type { Run } from './types'

export function transcription({ phones }: Pick<Run, 'phones'>) {
  return phones.map(p => p.phone).join(' ')
}

function timingTable(run: Run) {
  const rows = [
    ['start', 'duration', 'phone', 'probability'],
    ...run.phones.map(p => [
      p.start.toFixed(3), p.duration.toFixed(3), p.phone, p.probability.toFixed(4),
    ]),
  ]
  return rows.map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(',')).join('\n')
}

export function exportRun(run: Run, format: 'txt' | 'csv') {
  const stem = run.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '_') || 'allosaurus'
  const csv = format === 'csv'
  const text = csv ? timingTable(run) : transcription(run)
  const blob = new Blob([text], { type: csv ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = stem + '.' + format
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
