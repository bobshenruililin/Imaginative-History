import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { subscribeUnplug, getUnplug } from '@/engine/Unplug'

type Paint = (u: number, t: number, dt: number) => void

/**
 * Single gsap.ticker fan-out for canvas painters.
 * Skips work when unplug scalar and optional anim fingerprint are unchanged.
 */
export function useUnplugFrame(
  paint: Paint,
  /** Optional: return a number that changes when the scene anim advances */
  animFingerprint?: () => number,
) {
  const paintRef = useRef(paint)
  paintRef.current = paint
  const fpRef = useRef(animFingerprint)
  fpRef.current = animFingerprint

  useEffect(() => {
    let t0 = performance.now()
    let lastU = Number.NaN
    let lastFp = Number.NaN
    const tick = () => {
      const now = performance.now()
      const dt = Math.min(0.05, (now - t0) / 1000)
      t0 = now
      const u = getUnplug()
      const fp = fpRef.current?.() ?? 0
      if (u === lastU && fp === lastFp && dt < 0.049) return
      lastU = u
      lastFp = fp
      paintRef.current(u, now / 1000, dt)
    }
    gsap.ticker.add(tick)
    const unsub = subscribeUnplug(() => {
      lastU = Number.NaN
      tick()
    })
    tick()
    return () => {
      gsap.ticker.remove(tick)
      unsub()
    }
  }, [])
}

export function useSceneEnter<T extends HTMLElement>(deps: unknown[] = []) {
  const ref = useRef<T | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    gsap.fromTo(
      el,
      { autoAlpha: 0, y: 18 },
      { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power2.out' },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return ref
}
