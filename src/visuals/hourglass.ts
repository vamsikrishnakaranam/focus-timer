import type { Visual } from './index'
import { svg, uniqueId } from './svg'

// Sand clock: sand drains from the top bulb into a growing pile below.
const GLASS =
  'M40 30 L160 30 C160 80 108 100 103 120 C108 140 160 160 160 210 L40 210 ' +
  'C40 160 92 140 97 120 C92 100 40 80 40 30 Z'

export function hourglass(): Visual {
  const clip = uniqueId('glass')
  const top = svg('rect', { x: 30, width: 140, class: 'v-fill v-sand' })
  const pile = svg('path', { class: 'v-fill v-sand' })
  const stream = svg('line', { x1: 100, x2: 100, y1: 118, class: 'v-stream' })
  const el = svg('svg', { viewBox: '0 0 200 240', class: 'visual visual-hourglass' }, [
    svg('defs', {}, [svg('clipPath', { id: clip }, [svg('path', { d: GLASS })])]),
    svg('path', { d: GLASS, class: 'v-track' }),
    svg('g', { 'clip-path': `url(#${clip})` }, [top, pile, stream]),
    svg('path', { d: GLASS, class: 'v-outline' }),
    svg('rect', { x: 28, y: 18, width: 144, height: 12, rx: 4, class: 'v-frame' }),
    svg('rect', { x: 28, y: 210, width: 144, height: 12, rx: 4, class: 'v-frame' }),
  ])

  return {
    el,
    update(f, running) {
      // The top bulb is widest at the top, so the level falls slowly at first.
      const h = 88 * Math.pow(f, 0.7)
      top.setAttribute('y', String(120 - h))
      top.setAttribute('height', String(h))
      const p = 80 * Math.pow(1 - f, 0.7)
      pile.setAttribute(
        'd',
        `M30 210 L30 ${210 - p * 0.45} Q70 ${210 - p * 0.7} 100 ${210 - p} Q130 ${210 - p * 0.7} 170 ${210 - p * 0.45} L170 210 Z`,
      )
      stream.setAttribute('y2', String(210 - p))
      stream.style.display = running && f > 0 ? '' : 'none'
    },
  }
}
