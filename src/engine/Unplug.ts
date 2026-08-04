import gsap from 'gsap'
import { motion } from '@/design/tokens'

/** Global unplug scalar u ∈ [0,1]. Never drives React re-renders. */
export const unplug = { u: 0 }

const root = typeof document !== 'undefined' ? document.documentElement : null
const setU = root ? gsap.quickSetter(root, '--u') : (_v: number) => {}

let tween: gsap.core.Tween | null = null
const listeners = new Set<(u: number) => void>()

function publish(u: number) {
  unplug.u = u
  setU(u)
  listeners.forEach((fn) => fn(u))
}

export function subscribeUnplug(fn: (u: number) => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function setUnplugHeld(held: boolean) {
  tween?.kill()
  tween = gsap.to(unplug, {
    u: held ? 1 : 0,
    duration: held ? motion.unplugIn : motion.unplugOut,
    ease: held ? 'power3.in' : 'power2.out',
    onUpdate: () => publish(unplug.u),
  })
}

export function getUnplug() {
  return unplug.u
}
