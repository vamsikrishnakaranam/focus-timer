type Child = Node | string | null | undefined | false

/** Small helper to build elements without innerHTML (keeps task text safe). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on') && typeof v === 'function') {
      el.addEventListener(k.slice(2).toLowerCase(), v as EventListener)
    } else if (k === 'class') {
      el.className = String(v)
    } else if (k === 'style' && typeof v === 'object') {
      // setProperty also handles CSS custom properties like --c.
      for (const [prop, val] of Object.entries(v as Record<string, string>)) el.style.setProperty(prop, val)
    } else if (v === true) {
      el.setAttribute(k, '')
    } else {
      el.setAttribute(k, String(v))
    }
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c)
  return el
}
