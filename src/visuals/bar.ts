import type { Visual } from './index'
import { svg } from './svg'

export function bar(): Visual {
  const W = 220
  const fill = svg('rect', { x: 10, y: 20, height: 40, rx: 12, class: 'v-fill' })
  const ticks = [0.25, 0.5, 0.75].map((t) =>
    svg('line', { x1: 10 + W * t, x2: 10 + W * t, y1: 66, y2: 74, class: 'v-tick' }),
  )
  const el = svg('svg', { viewBox: '0 0 240 80', class: 'visual visual-bar' }, [
    svg('rect', { x: 10, y: 20, width: W, height: 40, rx: 12, class: 'v-track' }),
    fill,
    ...ticks,
  ])
  return {
    el,
    update(f) {
      fill.setAttribute('width', String(Math.max(0, W * f)))
    },
  }
}
