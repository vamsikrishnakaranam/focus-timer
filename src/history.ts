import { load, save } from './storage'

// Completed focus blocks, stored on this device only.
export interface Session {
  start: number
  end: number
  minutes: number
  taskId: string | null
  title: string
  label: string
}

const MAX = 2000

export function loadSessions(): Session[] {
  return load<Session[]>('history', [])
}

export function logSession(s: Session): void {
  const list = loadSessions()
  list.push(s)
  save('history', list.slice(-MAX))
}

export function clearSessions(): void {
  save('history', [])
}

export type Range = 'today' | 'week' | 'all'

export function rangeStart(range: Range, now = new Date()): number {
  if (range === 'all') return 0
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (range === 'week') d.setDate(d.getDate() - 6)
  return d.getTime()
}

export interface Summary {
  minutes: number
  blocks: number
  byLabel: { label: string; minutes: number }[]
  byDay: { day: string; sessions: Session[] }[]
}

export function summarize(sessions: Session[], from: number): Summary {
  const inRange = sessions.filter((s) => s.end >= from).sort((a, b) => b.end - a.end)
  const labels = new Map<string, number>()
  const days = new Map<string, Session[]>()
  let minutes = 0
  for (const s of inRange) {
    minutes += s.minutes
    const key = s.label || 'No label'
    labels.set(key, (labels.get(key) ?? 0) + s.minutes)
    const day = new Date(s.end).toDateString()
    if (!days.has(day)) days.set(day, [])
    days.get(day)!.push(s)
  }
  return {
    minutes,
    blocks: inRange.length,
    byLabel: [...labels].map(([label, m]) => ({ label, minutes: m })).sort((a, b) => b.minutes - a.minutes),
    byDay: [...days].map(([day, list]) => ({ day, sessions: list })),
  }
}
