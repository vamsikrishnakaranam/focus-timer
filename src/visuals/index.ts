// Countdown visuals. Each one draws "time left" as a fraction from 1 to 0.
import { pie } from './pie'
import { bar } from './bar'
import { hourglass } from './hourglass'
import { waterClock } from './water'

export interface Visual {
  el: SVGSVGElement
  update(fraction: number, running: boolean): void
}

export const VISUALS = {
  pie: { label: 'Pie', create: pie },
  bar: { label: 'Bar', create: bar },
  hourglass: { label: 'Sand clock', create: hourglass },
  water: { label: 'Water clock', create: waterClock },
} as const

export type VisualId = keyof typeof VISUALS
