import { colors } from '@/design/tokens'
import { lerp } from '@/lib/math'

export type RGB = [number, number, number]

export function parseHex(hex: string): RGB {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ]
}

export function rgba(rgb: RGB, a = 1) {
  return `rgba(${rgb[0]|0},${rgb[1]|0},${rgb[2]|0},${a})`
}

export function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
}

export const INK = parseHex(colors.ink)
export const BONE = parseHex(colors.bone)
export const CINNABAR = parseHex(colors.cinnabar)
export const FJORD = parseHex(colors.fjord)
export const MIST = parseHex(colors.mist)
export const GOLD = parseHex(colors.goldThread)
