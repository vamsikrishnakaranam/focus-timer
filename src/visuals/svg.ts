const NS = 'http://www.w3.org/2000/svg'
let counter = 0

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  children: SVGElement[] = [],
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
  for (const c of children) el.appendChild(c)
  return el
}

/** Unique id so several copies of a visual can live on one page. */
export function uniqueId(prefix: string): string {
  return `${prefix}-${++counter}`
}
