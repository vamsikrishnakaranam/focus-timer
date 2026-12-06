// Alert sounds and notifications. Sounds are generated with Web Audio, so there
// are no audio files to load.

// 'silent' = visual only: the full-screen alert and a silent notification, no sound.
export type AlertMode = 'gentle' | 'loud' | 'silent'

export interface AlertSettings {
  mode: AlertMode
  escalate: boolean // get louder the longer an alert is ignored
  volume: number // 0..1
}

const ESCALATE_AFTER_MS = 30_000

export class Alerter {
  private ctx: AudioContext | null = null
  private timer: number | null = null
  private running = false
  private startedAt = 0
  private settings: AlertSettings
  private notification: Notification | null = null

  constructor(settings: AlertSettings) {
    this.settings = settings
  }

  update(settings: AlertSettings): void {
    this.settings = settings
  }

  /** Call from a click so the browser allows sound later. */
  unlock(): void {
    if (!this.ctx) this.ctx = new AudioContext()
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission()
    }
  }

  get active(): boolean {
    return this.running
  }

  start(title: string, body: string): void {
    this.stop()
    this.startedAt = Date.now()
    this.running = true
    this.notify(title, body)
    if (this.settings.mode === 'silent') return
    const loop = () => {
      if (this.settings.mode === 'silent') {
        this.timer = window.setTimeout(loop, 1000)
        return
      }
      const { mode, interval } = this.currentLevel()
      this.play(mode)
      this.timer = window.setTimeout(loop, interval)
    }
    loop()
  }

  stop(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    this.running = false
    this.notification?.close()
    this.notification = null
  }

  /** A small, soft "time is passing" ping. Never escalates. */
  nudge(title: string, body: string, notify: boolean): void {
    if (this.settings.mode !== 'silent' && this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      this.tone(784, this.ctx.currentTime, 0.6, this.settings.volume * 0.3, 'sine') // G5
    }
    if (notify && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, tag: 'focus-timer-nudge', silent: true, icon: 'icon-192.png' })
      } catch {
        // Ignore: the on-screen nudge still shows.
      }
    }
  }

  /** Play one sample of a sound, for the settings preview. */
  preview(mode: AlertMode): void {
    this.unlock()
    this.play(mode, 0)
  }

  private currentLevel(): { mode: AlertMode; interval: number; boost: number } {
    const ignoredFor = Date.now() - this.startedAt
    const { mode, escalate } = this.settings
    if (!escalate) return { mode, interval: mode === 'loud' ? 2500 : 8000, boost: 0 }
    if (mode === 'gentle' && ignoredFor < ESCALATE_AFTER_MS) return { mode, interval: 8000, boost: 0 }
    // Ignored long enough (or already loud): loud beeps that keep getting louder.
    const boost = Math.min(1, ignoredFor / (3 * ESCALATE_AFTER_MS))
    return { mode: 'loud', interval: 2500 - 1000 * boost, boost }
  }

  private play(mode: AlertMode, boost = this.active ? this.currentLevel().boost : 0): void {
    const ctx = this.ctx
    if (!ctx || mode === 'silent') return
    if (ctx.state === 'suspended') void ctx.resume()
    const base = this.settings.volume
    const vol = Math.min(1, base + (1 - base) * boost)
    const t = ctx.currentTime
    if (mode === 'gentle') {
      this.tone(659.25, t, 0.9, vol * 0.5, 'sine') // E5
      this.tone(523.25, t + 0.45, 1.2, vol * 0.5, 'sine') // C5
    } else {
      for (let i = 0; i < 3; i++) this.tone(880, t + i * 0.22, 0.15, vol * 0.6, 'square')
    }
  }

  private tone(freq: number, at: number, dur: number, vol: number, type: OscillatorType): void {
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur)
    osc.connect(gain).connect(ctx.destination)
    osc.start(at)
    osc.stop(at + dur + 0.05)
  }

  private notify(title: string, body: string): void {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    try {
      this.notification = new Notification(title, {
        body,
        tag: 'focus-timer',
        requireInteraction: true,
        silent: this.settings.mode === 'silent',
        icon: 'icon-192.png',
      })
      this.notification.onclick = () => window.focus()
    } catch {
      // Some browsers only allow notifications from a service worker. The
      // on-screen alert still shows.
    }
  }
}
