import { load, save } from './storage'

// Completed focus blocks. Step 3 adds a screen to browse these.
export interface Session {
  start: number
  end: number
  minutes: number
  taskId: string | null
  title: string
  label: string
}

const MAX = 2000

export function logSession(s: Session): void {
  const list = load<Session[]>('history', [])
  list.push(s)
  save('history', list.slice(-MAX))
}
