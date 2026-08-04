import { useEffect, useState } from 'react'
import { useDirector } from '@/engine/types'

export function IntroNudge() {
  const { index } = useDirector()
  const [gone, setGone] = useState(false)
  const [mounted, setMounted] = useState(true)

  useEffect(() => {
    if (index > 0) {
      setGone(true)
      return
    }
    const t = window.setTimeout(() => setGone(true), 3200)
    return () => window.clearTimeout(t)
  }, [index])

  useEffect(() => {
    if (!gone) return
    const t = window.setTimeout(() => setMounted(false), 1200)
    return () => window.clearTimeout(t)
  }, [gone])

  if (!mounted) return null

  return (
    <div className={`intro-nudge${gone ? ' gone' : ''}`} aria-hidden={gone}>
      <div className="card">
        <h1>Keep the Seam</h1>
        <p>
          Nansen East-West Dialogue Academy · a cinematic argument you can
          unplug.
        </p>
        <p>
          Press <kbd>F</kbd> fullscreen · <kbd>→</kbd> advance · hold{' '}
          <kbd>Space</kbd> to unplug
        </p>
      </div>
    </div>
  )
}
