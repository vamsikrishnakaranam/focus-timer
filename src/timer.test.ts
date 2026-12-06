import { describe, it, expect } from 'vitest'
import { Timer, idleState, formatMs, type Plan } from './timer'

const pomodoro: Plan = { name: 'Pomodoro', focusMin: 25, breakMin: 5, rounds: 2 }
const MIN = 60_000

function setup() {
  let t = 1_000_000
  const clock = { advance: (ms: number) => (t += ms) }
  const timer = new Timer(idleState(pomodoro), () => t)
  return { timer, clock }
}

describe('Timer', () => {
  it('counts down and moves to alerting at zero', () => {
    const { timer, clock } = setup()
    timer.start(pomodoro)
    expect(timer.remaining()).toBe(25 * MIN)
    clock.advance(10 * MIN)
    timer.tick()
    expect(timer.state.status).toBe('running')
    expect(timer.fraction()).toBeCloseTo(0.6)
    clock.advance(15 * MIN)
    timer.tick()
    expect(timer.state.status).toBe('alerting')
    expect(timer.remaining()).toBe(0)
  })

  it('pauses and resumes without losing time', () => {
    const { timer, clock } = setup()
    timer.start(pomodoro)
    clock.advance(5 * MIN)
    timer.pause()
    clock.advance(60 * MIN)
    expect(timer.remaining()).toBe(20 * MIN)
    timer.resume()
    clock.advance(1 * MIN)
    expect(timer.remaining()).toBe(19 * MIN)
  })

  it('goes focus -> break -> next focus round', () => {
    const { timer, clock } = setup()
    timer.start(pomodoro, 'task1')
    clock.advance(25 * MIN)
    timer.tick()
    expect(timer.hasMoreRounds()).toBe(true)
    timer.startBreak()
    expect(timer.state.phase).toBe('break')
    expect(timer.remaining()).toBe(5 * MIN)
    clock.advance(5 * MIN)
    timer.tick()
    timer.startNextFocus()
    expect(timer.state.phase).toBe('focus')
    expect(timer.state.round).toBe(2)
    expect(timer.hasMoreRounds()).toBe(false)
    expect(timer.state.taskId).toBe('task1')
  })

  it('adds time while running and snoozes from alerting', () => {
    const { timer, clock } = setup()
    timer.start(pomodoro)
    timer.addMinutes(5)
    expect(timer.remaining()).toBe(30 * MIN)
    clock.advance(30 * MIN)
    timer.tick()
    timer.addMinutes(5)
    expect(timer.state.status).toBe('running')
    expect(timer.remaining()).toBe(5 * MIN)
  })

  it('does not start a break when the plan has none', () => {
    const { timer } = setup()
    timer.start({ name: 'Just start', focusMin: 5, breakMin: 0, rounds: 1 })
    timer.startBreak()
    expect(timer.state.phase).toBe('focus')
  })
})

describe('formatMs', () => {
  it('formats minutes and hours', () => {
    expect(formatMs(25 * MIN)).toBe('25:00')
    expect(formatMs(61_000)).toBe('1:01')
    expect(formatMs(500)).toBe('0:01')
    expect(formatMs(90 * MIN)).toBe('1:30:00')
  })
})
