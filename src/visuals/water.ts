import type { Visual } from './index'
import { svg, uniqueId } from './svg'

// Water clock: the upper tank drains drop by drop into the basin below.
const WAVE = 'M0 0 Q10 -5 20 0 T40 0 T60 0 T80 0 T100 0 T120 0 T140 0 T160 0 T180 0 T200 0 T220 0 T240 0 V200 H0 Z'

export function waterClock(): Visual {
  const tankClip = uniqueId('tank')
  const basinClip = uniqueId('basin')
  const tankWater = svg('g', {}, [svg('path', { d: WAVE, class: 'v-fill v-water v-wave' })])
  const basinWater = svg('rect', { x: 50, width: 100, class: 'v-fill v-water' })
  const drop = svg('circle', { cx: 100, cy: 140, r: 4, class: 'v-fill v-water v-drop' })
  const marks = [0.25, 0.5, 0.75].map((t) => {
    const y = 125 - 100 * t
    return svg('line', { x1: 42, x2: 54, y1: y, y2: y, class: 'v-tick' })
  })
  const el = svg('svg', { viewBox: '0 0 200 240', class: 'visual visual-water' }, [
    svg('defs', {}, [
      svg('clipPath', { id: tankClip }, [svg('rect', { x: 40, y: 20, width: 120, height: 105, rx: 10 })]),
      svg('clipPath', { id: basinClip }, [svg('rect', { x: 50, y: 160, width: 100, height: 64, rx: 10 })]),
    ]),
    svg('rect', { x: 40, y: 20, width: 120, height: 105, rx: 10, class: 'v-track' }),
    svg('g', { 'clip-path': `url(#${tankClip})` }, [tankWater]),
    svg('rect', { x: 40, y: 20, width: 120, height: 105, rx: 10, class: 'v-outline' }),
    ...marks,
    svg('path', { d: 'M94 125 L94 133 L106 133 L106 125', class: 'v-frame' }),
    drop,
    svg('rect', { x: 50, y: 160, width: 100, height: 64, rx: 10, class: 'v-track' }),
    svg('g', { 'clip-path': `url(#${basinClip})` }, [basinWater]),
    svg('rect', { x: 50, y: 160, width: 100, height: 64, rx: 10, class: 'v-outline' }),
  ])

  return {
    el,
    update(f, running) {
      const level = 125 - 100 * f
      tankWater.setAttribute('transform', `translate(0 ${level})`)
      const b = 60 * (1 - f)
      basinWater.setAttribute('y', String(224 - b))
      basinWater.setAttribute('height', String(b))
      drop.style.display = running && f > 0 ? '' : 'none'
    },
  }
}
