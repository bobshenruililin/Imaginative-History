import { useEffect, useRef, type RefObject } from 'react'
import gsap from 'gsap'
import { setUnplugHeld } from '@/engine/Unplug'
import type { DirectorApi } from '@/engine/types'

const HOLD_MS = 220

export function useKeyboard(api: DirectorApi) {
  const spaceDown = useRef(false)
  const holdTimer = useRef<number | null>(null)
  const holding = useRef(false)
  const lastMove = useRef(Date.now())

  useEffect(() => {
    const showCursor = () => {
      lastMove.current = Date.now()
      document.body.classList.add('cursor-visible')
    }
    const hideTick = window.setInterval(() => {
      if (Date.now() - lastMove.current > 2000) {
        document.body.classList.remove('cursor-visible')
      }
    }, 400)

    const onMove = () => showCursor()

    const clearHold = () => {
      if (holdTimer.current) {
        window.clearTimeout(holdTimer.current)
        holdTimer.current = null
      }
      if (holding.current) {
        holding.current = false
        setUnplugHeld(false)
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      showCursor()
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key === '0') {
        e.preventDefault()
        api.toggleCalibration()
        return
      }
      if (api.calibration) {
        if (e.key === 'Escape' || e.key === '0') api.toggleCalibration()
        return
      }

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault()
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.()
        } else {
          document.exitFullscreen?.()
        }
        return
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault()
        api.next()
        return
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'Backspace') {
        e.preventDefault()
        api.prev()
        return
      }

      if (e.key === ' ' || e.key === '.') {
        e.preventDefault()
        if (spaceDown.current) return
        spaceDown.current = true
        holdTimer.current = window.setTimeout(() => {
          holding.current = true
          setUnplugHeld(true)
        }, HOLD_MS)
        return
      }

      // number jump 1-9
      if (e.key >= '1' && e.key <= '9') {
        const i = Number(e.key) - 1
        if (i < api.total) api.goTo(i)
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === '.') {
        e.preventDefault()
        spaceDown.current = false
        if (!holding.current && holdTimer.current) {
          window.clearTimeout(holdTimer.current)
          holdTimer.current = null
          api.next()
        } else {
          clearHold()
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('blur', clearHold)

    // Touch: swipe + long-press unplug
    let touchX = 0
    let touchY = 0
    let touchT = 0
    let longPress: number | null = null

    const onTouchStart = (e: TouchEvent) => {
      const t = e.changedTouches[0]
      if (!t) return
      touchX = t.clientX
      touchY = t.clientY
      touchT = Date.now()
      longPress = window.setTimeout(() => {
        holding.current = true
        setUnplugHeld(true)
      }, 380)
    }
    const onTouchEnd = (e: TouchEvent) => {
      if (longPress) {
        window.clearTimeout(longPress)
        longPress = null
      }
      if (holding.current) {
        holding.current = false
        setUnplugHeld(false)
        return
      }
      const t = e.changedTouches[0]
      if (!t) return
      const dx = t.clientX - touchX
      const dy = t.clientY - touchY
      const dt = Date.now() - touchT
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) && dt < 600) {
        if (dx < 0) api.next()
        else api.prev()
      } else if (Math.abs(dx) < 18 && Math.abs(dy) < 18 && dt < 350) {
        api.next()
      }
    }
    const onTouchCancel = () => {
      if (longPress) {
        window.clearTimeout(longPress)
        longPress = null
      }
      if (holding.current) {
        holding.current = false
        setUnplugHeld(false)
      }
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', onTouchCancel)

    return () => {
      window.clearInterval(hideTick)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('blur', clearHold)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchCancel)
      clearHold()
    }
  }, [api])
}

/** Scale 1920×1080 stage to fit viewport */
export function useStageScale(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      const sx = window.innerWidth / 1920
      const sy = window.innerHeight / 1080
      const s = Math.min(sx, sy)
      gsap.set(el, { scale: s })
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [ref])
}
