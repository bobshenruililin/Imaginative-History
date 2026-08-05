import { useRef, type ReactNode } from 'react'
import { useStageScale } from '@/engine/Keyboard'
import { useDirector } from '@/engine/types'
import { Calibration } from '@/chrome/Calibration'
import { Progress } from '@/chrome/Progress'
import { IntroNudge } from '@/chrome/IntroNudge'

export function Stage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useStageScale(ref)
  const { meta, calibration } = useDirector()

  return (
    <div className="stage-shell">
      <div className="stage" ref={ref}>
        <div className="act-mark">
          Act {String(meta.act).padStart(2, '0')} · {meta.title}
          {meta.subtitle ? (
            <>
              <br />
              <span style={{ letterSpacing: '0.06em', textTransform: 'none', opacity: 0.75 }}>
                {meta.subtitle}
                {meta.zh ? <span className="sc"> · {meta.zh}</span> : null}
              </span>
            </>
          ) : null}
        </div>
        <div className="venue">
          NEWDAY · Nansen Academy
          <br />
          <span className="sc">东西方对话</span>
        </div>
        {children}
        <Progress />
        <div className="hint">
          {meta.holdHint ?? 'Hold Space to unplug · Tap Space / → to advance · F fullscreen · 0 calibrate'}
        </div>
        <IntroNudge />
        {calibration && <Calibration />}
      </div>
    </div>
  )
}
