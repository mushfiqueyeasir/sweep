const UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

export function splitBytes(n: number): { value: string; unit: string } {
  let v = Math.max(0, Number.isFinite(n) ? n : 0)
  let i = 0
  while (v >= 1024 && i < UNITS.length - 1) { v /= 1024; i++ }
  const value = i === 0 ? String(Math.round(v)) : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)
  return { value, unit: UNITS[i] }
}

export function formatBytes(n: number): string {
  const s = splitBytes(n)
  return `${s.value} ${s.unit}`
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.round(seconds % 60)
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}
