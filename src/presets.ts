import type { Plan } from './timer'
import { load, save } from './storage'

export const BUILTIN_PRESETS: Plan[] = [
  { name: 'Just start', focusMin: 5, breakMin: 0, rounds: 1 },
  { name: 'Quick 15', focusMin: 15, breakMin: 0, rounds: 1 },
  { name: 'Pomodoro', focusMin: 25, breakMin: 5, rounds: 4 },
  { name: 'Deep work', focusMin: 50, breakMin: 10, rounds: 2 },
]

export function loadCustomPresets(): Plan[] {
  return load<Plan[]>('presets', [])
}

export function saveCustomPresets(list: Plan[]): void {
  save('presets', list)
}

export function describePlan(p: Plan): string {
  const parts = [`${p.focusMin} min`]
  if (p.breakMin > 0) parts.push(`${p.breakMin} min break`)
  if (p.rounds > 1) parts.push(`× ${p.rounds}`)
  return parts.join(' · ')
}
