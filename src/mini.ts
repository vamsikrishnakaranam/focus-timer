// Always-on-top mini timer, using the Document Picture-in-Picture API
// (Edge and Chrome 116+). The desktop app in step 4 replaces this with a real
// always-on-top window.

interface DocumentPiP {
  requestWindow(opts?: { width?: number; height?: number }): Promise<Window>
  window: Window | null
}

function api(): DocumentPiP | undefined {
  return (window as unknown as { documentPictureInPicture?: DocumentPiP }).documentPictureInPicture
}

export const miniSupported = (): boolean => api() !== undefined

export interface MiniParts {
  win: Window
  root: HTMLElement
  visualWrap: HTMLElement
  time: HTMLElement
  task: HTMLElement
  controls: HTMLElement
  prompt: HTMLElement
}

export async function openMini(onClose: () => void): Promise<MiniParts | null> {
  const pip = api()
  if (!pip) return null
  if (pip.window) pip.window.close()
  const win = await pip.requestWindow({ width: 240, height: 300 })
  const doc = win.document

  // Copy the app's styles into the mini window.
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const style = doc.createElement('style')
      style.textContent = Array.from(sheet.cssRules, (r) => r.cssText).join('\n')
      doc.head.append(style)
    } catch {
      if (sheet.href) {
        const link = doc.createElement('link')
        link.rel = 'stylesheet'
        link.href = sheet.href
        doc.head.append(link)
      }
    }
  }
  doc.title = 'Focus Timer'
  doc.body.classList.add('mini')

  const el = (cls: string) => {
    const e = doc.createElement('div')
    e.className = cls
    return e
  }
  const root = el('mini-root')
  const visualWrap = el('mini-visual')
  const time = el('mini-time')
  const task = el('mini-task')
  const controls = el('mini-controls')
  const prompt = el('mini-prompt')
  root.append(visualWrap, time, task, controls, prompt)
  doc.body.append(root)

  win.addEventListener('pagehide', onClose, { once: true })
  return { win, root, visualWrap, time, task, controls, prompt }
}
