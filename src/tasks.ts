import { load, save, uid } from './storage'

export interface Task {
  id: string
  title: string
  label: string
  done: boolean
  createdAt: number
  doneAt?: number
}

export class TaskStore {
  tasks: Task[] = load<Task[]>('tasks', [])
  private listeners = new Set<() => void>()

  onChange(fn: () => void): void {
    this.listeners.add(fn)
  }

  private commit(): void {
    save('tasks', this.tasks)
    for (const fn of this.listeners) fn()
  }

  get(id: string | null): Task | undefined {
    return id ? this.tasks.find((t) => t.id === id) : undefined
  }

  add(title: string, label: string): Task {
    const task: Task = { id: uid(), title: title.trim(), label: label.trim(), done: false, createdAt: Date.now() }
    this.tasks.push(task)
    this.commit()
    return task
  }

  setDone(id: string, done: boolean): void {
    const t = this.get(id)
    if (!t) return
    t.done = done
    t.doneAt = done ? Date.now() : undefined
    this.commit()
  }

  remove(id: string): void {
    this.tasks = this.tasks.filter((t) => t.id !== id)
    this.commit()
  }

  labels(): string[] {
    return [...new Set(this.tasks.map((t) => t.label).filter(Boolean))].sort()
  }
}

/** A stable colour for each label, so the same label always looks the same. */
export function labelColor(label: string): string {
  let h = 0
  for (const ch of label.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return `hsl(${h % 360} 65% 62%)`
}
