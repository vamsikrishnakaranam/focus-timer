// Bridge to the Windows desktop shell (Tauri). Every function here is a no-op
// in a normal browser, so the same code runs as the web page and the app.
import { getCurrentWindow, LogicalSize, UserAttentionType } from '@tauri-apps/api/window'
import { TrayIcon } from '@tauri-apps/api/tray'
import { listen } from '@tauri-apps/api/event'
import { invoke } from '@tauri-apps/api/core'
import { enable, disable, isEnabled } from '@tauri-apps/plugin-autostart'

export const isDesktop = '__TAURI_INTERNALS__' in window

const FULL = { w: 1000, h: 820 }
const COMPACT = { w: 260, h: 330 }
let compact = false
let tray: TrayIcon | null = null
let lastTooltip = ''

const win = () => getCurrentWindow()

async function safe(fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn()
  } catch (e) {
    console.warn('Desktop call failed', e)
  }
}

export function isCompact(): boolean {
  return compact
}

/** Small always-on-top window, or back to the full app. */
export async function setCompact(on: boolean): Promise<void> {
  if (!isDesktop) return
  compact = on
  document.body.classList.toggle('compact', on)
  await safe(async () => {
    const w = win()
    const size = on ? COMPACT : FULL
    await w.setAlwaysOnTop(on)
    await w.setSize(new LogicalSize(size.w, size.h))
    await w.show()
  })
}

/** Make an alert impossible to miss: restore, raise, keep on top, flash the taskbar. */
export async function bringToFront(urgent: boolean): Promise<void> {
  if (!isDesktop) return
  await safe(async () => {
    const w = win()
    await w.unminimize()
    await w.show()
    if (urgent) await w.setAlwaysOnTop(true)
    await w.setFocus()
    await w.requestUserAttention(urgent ? UserAttentionType.Critical : UserAttentionType.Informational)
  })
}

/** After an alert: stay on top only in compact mode. */
export async function releaseFront(): Promise<void> {
  if (!isDesktop) return
  await safe(async () => {
    await win().setAlwaysOnTop(compact)
    await win().requestUserAttention(null)
  })
}

export async function setTrayTooltip(text: string): Promise<void> {
  if (!isDesktop || text === lastTooltip) return
  lastTooltip = text
  await safe(async () => {
    tray ??= await TrayIcon.getById('main')
    await tray?.setTooltip(text)
  })
}

export function onTrayAction(handler: (action: string) => void): void {
  if (!isDesktop) return
  void listen<string>('tray-action', (e) => handler(e.payload))
}

/** Seconds since the last keyboard or mouse input anywhere on the PC. */
export async function systemIdleSeconds(): Promise<number> {
  if (!isDesktop) return 0
  try {
    return await invoke<number>('idle_seconds')
  } catch {
    return 0
  }
}

export async function getAutostart(): Promise<boolean> {
  if (!isDesktop) return false
  try {
    return await isEnabled()
  } catch {
    return false
  }
}

export async function setAutostart(on: boolean): Promise<void> {
  if (!isDesktop) return
  await safe(() => (on ? enable() : disable()))
}
