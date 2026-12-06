import { describe, it, expect } from 'vitest'
import { summarize, rangeStart, type Session } from './history'

const at = (d: string, minutes: number, label = ''): Session => ({
  start: new Date(d).getTime() - minutes * 60_000,
  end: new Date(d).getTime(),
  minutes,
  taskId: null,
  title: '',
  label,
})

describe('history summary', () => {
  const now = new Date('2026-12-06T15:00:00')
  const sessions = [
    at('2026-12-06T09:00:00', 25, 'Writing'),
    at('2026-12-06T10:00:00', 25, 'Admin'),
    at('2026-12-06T11:00:00', 50, 'Writing'),
    at('2026-12-03T11:00:00', 25, 'Writing'),
    at('2026-11-20T11:00:00', 25),
  ]

  it('totals today', () => {
    const s = summarize(sessions, rangeStart('today', now))
    expect(s.blocks).toBe(3)
    expect(s.minutes).toBe(100)
    expect(s.byLabel[0]).toEqual({ label: 'Writing', minutes: 75 })
  })

  it('groups the last 7 days by day, newest first', () => {
    const s = summarize(sessions, rangeStart('week', now))
    expect(s.blocks).toBe(4)
    expect(s.byDay.map((d) => d.sessions.length)).toEqual([3, 1])
  })

  it('counts everything for all time, with unlabeled blocks grouped', () => {
    const s = summarize(sessions, rangeStart('all', now))
    expect(s.blocks).toBe(5)
    expect(s.byLabel.find((l) => l.label === 'No label')?.minutes).toBe(25)
  })
})
