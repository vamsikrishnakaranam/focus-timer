import type { Visual } from './index'
import { svg } from './svg'

export function pie(): Visual {
  const R = 90
  const wedge = svg('path', { class: 'v-fill' })
  const full = svg('circle', { cx: 100, cy: 100, r: R, class: 'v-fill' })
  const el = svg('svg', { viewBox: '0 0 200 200', class: 'visual visual-pie' }, [
    svg('circle', { cx: 100, cy: 100, r: R, class: 'v-track' }),
    full,
    wedge,
    svg('circle', { cx: 100, cy: 100, r: 4, class: 'v-hub' }),
  ])

  return {
    el,
    update(f) {
      const showFull = f >= 0.9999
      full.style.display = showFull ? '' : 'none'
      wedge.style.display = showFull || f <= 0 ? 'none' : ''
      if (showFull || f <= 0) return
      const a = 2 * Math.PI * f
      const x = 100 + R * Math.sin(a)
      const y = 100 - R * Math.cos(a)
      const large = f > 0.5 ? 1 : 0
      wedge.setAttribute('d', `M100 100 L100 ${100 - R} A${R} ${R} 0 ${large} 1 ${x} ${y} Z`)
    },
  }
}
