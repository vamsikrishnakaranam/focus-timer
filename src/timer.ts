// Timer engine. Pure logic with an injectable clock so it can be unit tested.
// It stores the end time rather than counting ticks, so it stays accurate even
// when the browser throttles a hidden window.

export type Phase = 'focus' | 'break'
export type Status = 'idle' | 'running' | 'paused' | 'alerting'

export interface Plan {
  name: string
  focusMin: number
  breakMin: number // 0 = no break
  rounds: number // number of focus blocks in the cycle
}

export interface TimerState {
  status: Status
  phase: Phase
  round: number // 1-based focus round
  plan: Plan
  durationMs: number // length of the current phase, including any added time
  endsAt: number // valid while running
  remainingMs: number // valid while paused; 0 while alerting
  startedAt: number // when the current phase started
  taskId: string | null
}

export type Clock = () => number

const MIN = 60_000

export function idleState(plan: Plan): TimerState {
  return {
    status: 'idle',
    phase: 'focus',
    round: 1,
    plan,
    durationMs: plan.focusMin * MIN,
    endsAt: 0,
    remainingMs: plan.focusMin * MIN,
    startedAt: 0,
    taskId: null,
  }
}

export class Timer {
  state: TimerState
  private listeners = new Set<(s: TimerState, prev: TimerState) => void>()
  private now: Clock

  constructor(initial: TimerState, now: Clock = Date.now) {
    this.state = initial
    this.now = now
  }

  onChange(fn: (s: TimerState, prev: TimerState) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private set(patch: Partial<TimerState>): void {
    const prev = this.state
    this.state = { ...prev, ...patch }
    for (const fn of this.listeners) fn(this.state, prev)
  }

  remaining(): number {
    const s = this.state
    if (s.status === 'running') return Math.max(0, s.endsAt - this.now())
    if (s.status === 'alerting') return 0
    return s.remainingMs
  }

  /** Fraction of the current phase still left, from 1 down to 0. */
  fraction(): number {
    const d = this.state.durationMs
    return d > 0 ? Math.min(1, this.remaining() / d) : 0
  }

  /** Call often (every frame or second). Moves a finished phase into alerting. */
  tick(): void {
    if (this.state.status === 'running' && this.remaining() <= 0) {
      this.set({ status: 'alerting', remainingMs: 0 })
    }
  }

  start(plan: Plan, taskId: string | null = this.state.taskId): void {
    this.beginPhase('focus', 1, plan.focusMin, { plan, taskId })
  }

  pause(): void {
    if (this.state.status !== 'running') return
    this.set({ status: 'paused', remainingMs: this.remaining() })
  }

  resume(): void {
    if (this.state.status !== 'paused') return
    this.set({ status: 'running', endsAt: this.now() + this.state.remainingMs })
  }

  stop(): void {
    this.set({ ...idleState(this.state.plan), taskId: this.state.taskId })
  }

  /** Add minutes to the current phase. From alerting it resumes running. */
  addMinutes(min: number): void {
    const s = this.state
    const extra = min * MIN
    if (s.status === 'running') {
      this.set({ endsAt: s.endsAt + extra, durationMs: s.durationMs + extra })
    } else if (s.status === 'paused') {
      this.set({ remainingMs: s.remainingMs + extra, durationMs: s.durationMs + extra })
    } else if (s.status === 'alerting') {
      this.set({ status: 'running', endsAt: this.now() + extra, durationMs: extra })
    }
  }

  /** True when the cycle has another focus round after the current one. */
  hasMoreRounds(): boolean {
    return this.state.round < this.state.plan.rounds
  }

  startBreak(): void {
    if (this.state.plan.breakMin <= 0) return
    this.beginPhase('break', this.state.round, this.state.plan.breakMin)
  }

  /** Start the next focus block: the next round after a break, or one more block. */
  startNextFocus(): void {
    const s = this.state
    const round = s.phase === 'break' ? Math.min(s.round + 1, s.plan.rounds) : s.round
    this.beginPhase('focus', round, s.plan.focusMin)
  }

  setTask(taskId: string | null): void {
    this.set({ taskId })
  }

  private beginPhase(phase: Phase, round: number, minutes: number, extra: Partial<TimerState> = {}): void {
    const now = this.now()
    const durationMs = minutes * MIN
    this.set({
      ...extra,
      status: 'running',
      phase,
      round,
      durationMs,
      startedAt: now,
      endsAt: now + durationMs,
      remainingMs: durationMs,
    })
  }
}

export function formatMs(ms: number): string {
  const total = Math.ceil(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(h ? 2 : 1, '0')
  const ss = String(s).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}
