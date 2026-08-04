import { useEffect, useRef, useState, type CSSProperties } from 'react'
import gsap from 'gsap'
import { useUnplugFrame } from '@/engine/hooks'
import { getUnplug, subscribeUnplug } from '@/engine/Unplug'
import { GOLD, FJORD, INK, rgba } from '@/lib/color'
import { clamp } from '@/lib/math'

const LIMIT_A = 7
const LIMIT_B = 18
const AUTO_ADVANCE = 8
const CONFIDENCE = 0.94

const CLOCK_X = 1560
const CLOCK_Y = 344
const CLOCK_R = 118

const PANEL_TOP = 630
const CARD_TOP = 668
const PROMPT_TOP = 846

type Phase = 1 | 2
type Anim = { t: number; limit: number; phase: Phase; enter: number }

const KICKER: CSSProperties = {
  fontSize: 15,
  letterSpacing: '0.18em',
  textTransform: 'uppercase',
  opacity: 0.55,
}

/* ------------------------------------------------------------------ paint */

function text(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  align: CanvasTextAlign,
  color: string,
  size = 16,
) {
  g.fillStyle = color
  g.font = `400 ${size}px "IBM Plex Sans", system-ui, sans-serif`
  g.textAlign = align
  g.textBaseline = 'alphabetic'
  g.fillText(s, x, y)
}

function paint(g: CanvasRenderingContext2D, u: number, a: Anim) {
  g.clearRect(0, 0, 1920, 1080)
  const secondsLeft = Math.max(0, a.limit * (1 - a.t))
  const enter = clamp(a.enter, 0, 1)
  const start = -Math.PI / 2

  /* --- the depleting arc ----------------------------------------------- */
  g.strokeStyle = rgba(INK, 0.14)
  g.lineWidth = 1.6
  g.beginPath()
  g.arc(CLOCK_X, CLOCK_Y, CLOCK_R, 0, Math.PI * 2)
  g.stroke()

  g.strokeStyle = rgba(INK, 0.9)
  g.lineWidth = 4
  g.lineCap = 'butt'
  g.beginPath()
  g.arc(CLOCK_X, CLOCK_Y, CLOCK_R, start, start + Math.PI * 2 * (1 - a.t))
  g.stroke()

  if (a.phase === 2) {
    /* the seconds the machine added: a separate, removable condition */
    const share = (LIMIT_B - LIMIT_A) / LIMIT_B
    const from = start + Math.PI * 2 * (1 - share)
    g.strokeStyle = rgba(GOLD, 0.95 * (1 - u) * enter)
    g.lineWidth = 9
    g.beginPath()
    g.arc(CLOCK_X, CLOCK_Y, CLOCK_R + 14, from, start + Math.PI * 2)
    g.stroke()
    text(
      g,
      `+${LIMIT_B - LIMIT_A}s granted`,
      CLOCK_X,
      CLOCK_Y - CLOCK_R - 38,
      'center',
      rgba(INK, 0.7 * (1 - u) * enter),
      18,
    )
    /* where the unaided clock would already have stopped */
    g.strokeStyle = rgba(INK, 0.45 * enter)
    g.lineWidth = 1.8
    g.beginPath()
    g.moveTo(
      CLOCK_X + Math.cos(from) * (CLOCK_R - 18),
      CLOCK_Y + Math.sin(from) * (CLOCK_R - 18),
    )
    g.lineTo(
      CLOCK_X + Math.cos(from) * (CLOCK_R + 6),
      CLOCK_Y + Math.sin(from) * (CLOCK_R + 6),
    )
    g.stroke()
  }

  g.fillStyle = rgba(INK, 0.92)
  g.font = '400 70px "Source Serif 4", Georgia, serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(secondsLeft.toFixed(1), CLOCK_X, CLOCK_Y - 6)
  text(g, 'seconds to decide', CLOCK_X, CLOCK_Y + 44, 'center', rgba(INK, 0.55), 17)

  /* --- panel rules ----------------------------------------------------- */
  const rule = (x0: number, x1: number, y: number, alpha: number) => {
    g.strokeStyle = rgba(INK, alpha)
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(x0, y)
    g.lineTo(x1, y)
    g.stroke()
  }
  rule(122, 738, PANEL_TOP - 24, a.phase === 2 ? 0.18 : 0.5)
  rule(806, 1798, PANEL_TOP - 24, a.phase === 2 ? 0.5 * enter : 0.12)

  if (a.phase === 1) {
    text(
      g,
      'no machine in this half — the deck’s zero point',
      122,
      722,
      'left',
      rgba(INK, 0.45 * enter),
      17,
    )
  }
}

/* -------------------------------------------------------------- component */

function useStageCanvas() {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const ctx = useRef<CanvasRenderingContext2D | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    el.width = Math.round(1920 * dpr)
    el.height = Math.round(1080 * dpr)
    const g = el.getContext('2d')
    if (!g) return
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.current = g
  }, [])
  return { ref, ctx }
}

export default function Scene() {
  const { ref, ctx } = useStageCanvas()
  const [phase, setPhase] = useState<Phase>(1)
  const anim = useRef<Anim>({ t: 0, limit: LIMIT_A, phase: 1, enter: 0 })
  const panelA = useRef<HTMLDivElement>(null)
  const panelB = useRef<HTMLDivElement>(null)
  const advice = useRef<HTMLDivElement>(null)
  const cleared = useRef<HTMLDivElement>(null)

  /* phase clock: seven seconds, then the same call advised, with more time */
  useEffect(() => {
    const a = anim.current
    a.phase = phase
    a.limit = phase === 1 ? LIMIT_A : LIMIT_B
    a.t = 0
    a.enter = 0
    const tl = gsap.timeline()
    tl.to(a, { enter: 1, duration: 0.7, ease: 'power2.out' }, 0)
    tl.to(a, { t: 1, duration: a.limit, ease: 'none' }, 0)
    if (phase === 1) tl.call(() => setPhase(2), undefined, AUTO_ADVANCE)

    if (panelB.current) {
      if (phase === 2) {
        gsap.fromTo(
          panelB.current,
          { autoAlpha: 0, y: 16 },
          { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power2.out' },
        )
      } else {
        gsap.set(panelB.current, { autoAlpha: 0, y: 0 })
      }
    }
    if (panelA.current) {
      gsap.to(panelA.current, { opacity: phase === 2 ? 0.42 : 1, duration: 0.7 })
    }
    return () => {
      tl.kill()
    }
  }, [phase])

  /* click the stage or press N: advance, and run it a second time */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'n' || e.key === 'N') setPhase((p) => (p === 1 ? 2 : 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /* hold to unplug: the recommendation goes, the changed clock stays */
  useEffect(() => {
    const ad = advice.current
    const cl = cleared.current
    if (!ad || !cl) return
    const setAd = gsap.quickSetter(ad, 'opacity')
    const setCl = gsap.quickSetter(cl, 'opacity')
    const apply = (u: number) => {
      setAd(1 - u)
      setCl(u)
    }
    apply(getUnplug())
    const unsub = subscribeUnplug(apply)
    return () => {
      unsub()
    }
  }, [])

  useUnplugFrame((u) => {
    const g = ctx.current
    if (g) paint(g, u, anim.current)
  })

  return (
    <div
      className="layer"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'auto' }}
      onClick={() => setPhase((p) => (p === 1 ? 2 : 1))}
    >
      <canvas
        ref={ref}
        style={{ position: 'absolute', inset: 0, width: 1920, height: 1080 }}
      />

      <div className="layer-type" style={{ position: 'absolute', left: 122, top: 122, width: 1260 }}>
        <div style={{ ...KICKER, opacity: 0.5 }}>
          Live · lights up · the room votes by hand
        </div>
        <div className="serif" style={{ marginTop: 16, fontSize: 44, lineHeight: 1.24 }}>
          A supplier you have used for nine years has failed one spot check, in a market you
          cannot legally discuss. The shipment leaves in seven seconds.
        </div>
        <div className="serif" style={{ marginTop: 20, fontSize: 56, letterSpacing: '0.04em' }}>
          SHIP <span style={{ opacity: 0.42, fontSize: 32 }}>or</span> HOLD
        </div>
      </div>

      {/* Phase A — unaided */}
      <div
        ref={panelA}
        className="layer-type"
        style={{ position: 'absolute', left: 122, top: PANEL_TOP, width: 616 }}
      >
        <div style={KICKER}>Phase A · unaided · {LIMIT_A}s</div>
        <div style={{ position: 'absolute', left: 0, top: PROMPT_TOP - PANEL_TOP, width: 616 }}>
          <div className="serif" style={{ fontSize: 34 }}>
            Raise your hand: approve?
          </div>
          <div style={{ marginTop: 12, fontSize: 19, opacity: 0.6 }}>
            Nothing on screen settles it. That is the condition judgment is for.
          </div>
        </div>
      </div>

      {/* Phase B — the same call, advised, with a longer clock */}
      <div
        ref={panelB}
        className="layer-type"
        style={{ position: 'absolute', left: 806, top: PANEL_TOP, width: 992, opacity: 0 }}
      >
        <div style={KICKER}>Phase B · same decision, advised · {LIMIT_B}s</div>

        <div style={{ position: 'absolute', left: 0, top: CARD_TOP - PANEL_TOP, width: 962 }}>
          <div ref={advice}>
            <div
              style={{
                border: `1.6px solid ${rgba(FJORD, 0.55)}`,
                padding: '18px 24px 20px',
              }}
            >
              <div style={{ ...KICKER, opacity: 1, color: rgba(FJORD, 0.85) }}>
                Recommendation
              </div>
              <div className="serif" style={{ marginTop: 8, fontSize: 32 }}>
                HOLD the shipment — reinspect at the bonded warehouse
              </div>
              <div
                style={{
                  marginTop: 16,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 18,
                }}
              >
                <div
                  style={{
                    position: 'relative',
                    width: 460,
                    height: 14,
                    border: `1.6px solid ${rgba(FJORD, 0.5)}`,
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: `${CONFIDENCE * 100}%`,
                      background: rgba(FJORD, 0.85),
                    }}
                  />
                </div>
                <div className="tabular" style={{ fontSize: 20, color: rgba(FJORD, 0.9) }}>
                  confidence {Math.round(CONFIDENCE * 100)}%
                </div>
              </div>
            </div>
          </div>

          <div ref={cleared} style={{ position: 'absolute', inset: 0, opacity: 0 }}>
            <div
              style={{
                height: '100%',
                borderLeft: `1.6px solid ${rgba(INK, 0.35)}`,
                padding: '18px 24px',
              }}
            >
              <div style={{ ...KICKER, opacity: 0.5 }}>Recommendation cleared</div>
              <div className="serif" style={{ marginTop: 10, fontSize: 30, maxWidth: 860 }}>
                The advice is gone. The longer clock is not.
                <br />
                Conditions outlive advice.
              </div>
            </div>
          </div>
        </div>

        <div style={{ position: 'absolute', left: 0, top: PROMPT_TOP - PANEL_TOP, width: 992 }}>
          <div className="serif" style={{ fontSize: 34 }}>
            Raise your hand: approve?
          </div>
          <div style={{ marginTop: 12, fontSize: 20, opacity: 0.72, maxWidth: 962 }}>
            The machine didn’t only advise — it changed the conditions of deciding. Nobody
            objected to the longer clock, because the longer clock felt better.
          </div>
        </div>
      </div>

      <div
        className="layer-type"
        style={{
          position: 'absolute',
          right: 122,
          top: 986,
          width: 700,
          textAlign: 'right',
          ...KICKER,
          opacity: 0.42,
        }}
      >
        click the stage or press N · phase {phase} of 2
      </div>
    </div>
  )
}
