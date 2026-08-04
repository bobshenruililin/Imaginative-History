import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { subscribeUnplug, getUnplug } from '@/engine/Unplug'

/** Single gsap.ticker fan-out for canvas painters. */
export function useUnplugFrame(paint: (u: number, t: number, dt: number) => void) {
  const paintRef = useRef(paint)
  paintRef.current = paint

  useEffect(() => {
    let t0 = performance.now()
    const tick = () => {
      const now = performance.now()
      const dt = Math.min(0.05, (now - t0) / 1000)
      t0 = now
      paintRef.current(getUnplug(), now / 1000, dt)
    }
    gsap.ticker.add(tick)
    const unsub = subscribeUnplug(() => tick())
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
