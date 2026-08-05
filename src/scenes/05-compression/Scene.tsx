import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { useUnplugFrame } from '@/engine/hooks'
import { getUnplug, subscribeUnplug } from '@/engine/Unplug'
import { mulberry32 } from '@/lib/rng'
import { FJORD, GOLD, INK, rgba } from '@/lib/color'
import { clamp, lerp, smoothstep } from '@/lib/math'
import { evidence } from '@/data/evidence'
import { MathTex } from '@/chrome/MathTex'

/* ------------------------------------------------------------------ model */

const Y0 = 1950
const Y1 = 2026
const AI_FROM = 2013

/**
 * Annual change rate, 1950 = 1. Two factors, both labelled on screen:
 * a secular doubling every 22 years (electrification → computerisation → network),
 * times a frontier-model pace that phases in across 2010–2024.
 * The horizontal axis is 1/rate — the adaptation interval a year provides.
 */
function changeRate(y: number) {
  const secular = 2 ** ((y - Y0) / 22)
  const machine = 1 + 1.6 * smoothstep(2010, 2024, y)
  return secular * machine
}

const YEARS = Array.from({ length: Y1 - Y0 + 1 }, (_, i) => Y0 + i)
const RATE = YEARS.map(changeRate)

const PX0 = 122
const PX1 = 1798
const PW = PX1 - PX0

const interval: number[] = [0]
for (let i = 1; i < YEARS.length; i++) interval.push(interval[i - 1] + 1 / RATE[i])
const intervalTotal = interval[interval.length - 1]
const X_TIGHT = interval.map((c) => PX0 + (c / intervalTotal) * PW)
const X_EVEN = YEARS.map((_, i) => PX0 + (i / (YEARS.length - 1)) * PW)

/** x for a fractional year, blended between even spacing and change spacing. */
function xAt(year: number, compress: number) {
  const t = clamp(year - Y0, 0, YEARS.length - 1)
  const i = Math.floor(t)
  const j = Math.min(YEARS.length - 1, i + 1)
  const f = t - i
  return lerp(
    lerp(X_EVEN[i], X_EVEN[j], f),
    lerp(X_TIGHT[i], X_TIGHT[j], f),
    compress,
  )
}

const CUM_CHANGE: number[] = [0]
for (let i = 1; i < YEARS.length; i++) CUM_CHANGE.push(CUM_CHANGE[i - 1] + RATE[i])
const changeBetween = (a: number, b: number) => CUM_CHANGE[b - Y0] - CUM_CHANGE[a - Y0]

/** One era = the change a 1955–1995 career absorbed, end to end. */
const ERA = changeBetween(1955, 1995)
const ERAS_PER_CAREER_NOW = changeBetween(1986, Y1) / ERA

/** How few recent years now contain that same era of change. */
const ERA_YEARS_NOW = (() => {
  let acc = 0
  for (let y = Y1, k = 0; y > Y0; y--, k++) {
    const r = changeRate(y)
    if (acc + r >= ERA) return k + (ERA - acc) / r
    acc += r
  }
  return Y1 - Y0
})()
const ERA_YEARS_HUMAN = ERA / changeRate(2009)

const CAREER_PAST = [1955, 1995] as const
const CAREER_NOW = [Y1 - 40, Y1] as const

/* ----------------------------------------------------------------- layout */

/** Profile sits below the title + KaTeX methodology block (~y 122–320). */
const PROF_TOP = 348
const PROF_BOT = 470
const BAR_TOP = 452
const BAR_BOT = 686
const LABEL_A = BAR_BOT + 36
const LABEL_B = BAR_BOT + 62
const BR_PAST = 800
const BR_NOW = 856
/** the two "one era of change" measures share a row above the wall */
const BR_ERA = BAR_TOP - 22

const jitter = mulberry32(0x5c07)
const TICK_WOBBLE = YEARS.map(() => (jitter() - 0.5) * 1.6)

/* ------------------------------------------------------------------ paint */

function hairline(g: CanvasRenderingContext2D, w = 1.6) {
  g.lineWidth = w
  g.lineCap = 'butt'
}

function bracket(
  g: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number,
  tick: number,
  color: string,
) {
  g.strokeStyle = color
  hairline(g, 1.7)
  g.beginPath()
  g.moveTo(x0, y)
  g.lineTo(x1, y)
  g.moveTo(x0, y - tick)
  g.lineTo(x0, y + tick)
  g.moveTo(x1, y - tick)
  g.lineTo(x1, y + tick)
  g.stroke()
}

function hatch(
  g: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  color: string,
  step = 11,
) {
  if (x1 - x0 < 0.6) return
  g.save()
  g.beginPath()
  g.rect(x0, y0, x1 - x0, y1 - y0)
  g.clip()
  g.strokeStyle = color
  hairline(g, 1.5)
  g.beginPath()
  for (let x = x0 - (y1 - y0); x < x1 + (y1 - y0); x += step) {
    g.moveTo(x, y1)
    g.lineTo(x + (y1 - y0), y0)
  }
  g.stroke()
  g.restore()
}

function label(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: CanvasTextAlign,
  color: string,
  size = 15,
) {
  g.fillStyle = color
  g.font = `400 ${size}px "IBM Plex Sans", system-ui, sans-serif`
  g.textAlign = align
  g.textBaseline = 'alphabetic'
  g.fillText(text, x, y)
}

type Anim = { compress: number; reveal: number }

function paint(g: CanvasRenderingContext2D, u: number, a: Anim) {
  g.clearRect(0, 0, 1920, 1080)
  const c = a.compress
  const rev = a.reveal
  const fade = 1 - 0.94 * u

  /* --- machine-pace band behind the wall ------------------------------- */
  const aiX0 = xAt(AI_FROM, c)
  g.fillStyle = rgba(FJORD, 0.08 * rev * fade)
  g.fillRect(aiX0, BAR_TOP - 8, xAt(Y1, c) - aiX0, BAR_BOT - BAR_TOP + 20)

  /* --- adaptation interval profile (log) ------------------------------- */
  const yProf = (v: number) =>
    lerp(PROF_BOT, PROF_TOP, clamp((Math.log10(v) + 1.7) / 1.85, 0, 1))
  g.strokeStyle = rgba(INK, 0.2)
  hairline(g, 1.5)
  g.beginPath()
  g.moveTo(PX0, PROF_BOT)
  g.lineTo(PX1, PROF_BOT)
  g.stroke()
  g.strokeStyle = rgba(FJORD, 0.85 * rev)
  hairline(g, 1.9)
  g.beginPath()
  YEARS.forEach((y, i) => {
    const px = xAt(y, c)
    const py = yProf(1 / RATE[i])
    if (i === 0) g.moveTo(px, py)
    else g.lineTo(px, py)
  })
  g.stroke()
  label(
    g,
    'adaptation interval per unit of change · log scale',
    PX0,
    PROF_BOT + 22,
    'left',
    rgba(INK, 0.5),
  )

  /* --- the years ------------------------------------------------------- */
  const shown = Math.round(lerp(1, YEARS.length, clamp(rev * 1.15, 0, 1)))
  for (let i = 0; i < shown; i++) {
    const y = YEARS[i]
    const px = xAt(y, c)
    const decade = y % 10 === 0 || y === Y1
    const alpha = (decade ? 0.92 : 0.8) * (y >= AI_FROM ? fade : 1)
    g.strokeStyle = rgba(INK, alpha)
    hairline(g, decade ? 2 : 1.6)
    g.beginPath()
    g.moveTo(px, BAR_TOP + (decade ? -10 : 0))
    g.lineTo(px, BAR_BOT + (decade ? 12 : 0) + TICK_WOBBLE[i])
    g.stroke()
  }

  /* --- decade labels, two rows so nothing collides --------------------- */
  let lastX = -999
  let row = 0
  for (const y of YEARS) {
    if (y % 10 !== 0 && y !== Y1) continue
    const px = xAt(y, c)
    const tight = px - lastX < 52
    row = tight ? (row + 1) % 2 : 0
    lastX = px
    const ly = row === 0 ? LABEL_A : LABEL_B
    const alpha = (y >= AI_FROM ? fade : 1) * rev
    if (row === 1) {
      g.strokeStyle = rgba(INK, 0.3 * alpha)
      hairline(g, 1.5)
      g.beginPath()
      g.moveTo(px, LABEL_A - 4)
      g.lineTo(px, ly - 12)
      g.stroke()
    }
    label(g, String(y), px, ly, 'center', rgba(INK, 0.68 * alpha), 16)
  }

  /* --- career brackets ------------------------------------------------- */
  const past = [xAt(CAREER_PAST[0], c), xAt(CAREER_PAST[1], c)] as const
  bracket(g, past[0], past[1], BR_PAST, 9, rgba(FJORD, 0.9 * rev))
  hatch(g, past[0], past[1], BR_PAST - 9, BR_PAST + 9, rgba(FJORD, 0.16 * rev), 14)
  label(
    g,
    `one career · ${CAREER_PAST[0]}–${CAREER_PAST[1]} · 40 years · 1.0 era of change`,
    past[0] + 14,
    BR_PAST - 18,
    'left',
    rgba(INK, 0.8 * rev),
    18,
  )

  const now = [xAt(CAREER_NOW[0], c), xAt(CAREER_NOW[1], c)] as const
  bracket(g, now[0], now[1], BR_NOW, 9, rgba(FJORD, 0.9 * rev))
  label(
    g,
    `the same 40 years, now · ${CAREER_NOW[0]}–${CAREER_NOW[1]} · ${ERAS_PER_CAREER_NOW.toFixed(1)} eras of change`,
    now[0] - 18,
    BR_NOW + 6,
    'right',
    rgba(INK, 0.8 * rev),
    18,
  )

  /* --- one era of change, measured at each pace ------------------------ */
  const eraX1 = xAt(Y1, c)
  const eraX0 = xAt(Y1 - ERA_YEARS_NOW, c)
  const eraMid = (eraX0 + eraX1) / 2
  bracket(g, eraX0 - 1, eraX1 + 1, BR_ERA, 11, rgba(GOLD, 0.95 * rev * fade))
  g.strokeStyle = rgba(GOLD, 0.75 * rev * fade)
  hairline(g, 1.6)
  g.beginPath()
  g.moveTo(eraMid, BR_ERA - 11)
  g.lineTo(eraMid, BR_ERA - 30)
  g.lineTo(eraMid - 46, BR_ERA - 30)
  g.stroke()
  label(
    g,
    `1.0 era of change = ${ERA_YEARS_NOW.toFixed(1)} years · at machine pace`,
    eraMid - 54,
    BR_ERA - 25,
    'right',
    rgba(INK, 0.85 * rev * fade),
    18,
  )

  if (u > 0.02) {
    const humX0 = xAt(Y1 - ERA_YEARS_HUMAN, c)
    hatch(g, humX0, eraX1, BAR_TOP, BAR_BOT, rgba(FJORD, 0.34 * u), 10)
    bracket(g, humX0, eraX1, BR_ERA, 11, rgba(FJORD, 0.95 * u))
    label(
      g,
      `1.0 era of change = ${ERA_YEARS_HUMAN.toFixed(1)} years · at the 2009 pace`,
      humX0 - 16,
      BR_ERA + 6,
      'right',
      rgba(INK, 0.85 * u),
      18,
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

const compute = evidence.find((e) => e.id === 'compute')
const cost = evidence.find((e) => e.id === 'cost')

export default function Scene() {
  const { ref, ctx } = useStageCanvas()
  const anim = useRef<Anim>({ compress: 0, reveal: 0 })
  const pluggedRef = useRef<HTMLDivElement>(null)
  const unpluggedRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const a = anim.current
    const tl = gsap.timeline()
    tl.to(a, { reveal: 1, duration: 1.2, ease: 'power2.out' }).to(
      a,
      { compress: 1, duration: 3.4, ease: 'power4.in' },
      0.5,
    )
    return () => {
      tl.kill()
    }
  }, [])

  useEffect(() => {
    const on = pluggedRef.current
    const off = unpluggedRef.current
    if (!on || !off) return
    const setOn = gsap.quickSetter(on, 'opacity')
    const setOff = gsap.quickSetter(off, 'opacity')
    const apply = (u: number) => {
      setOn(1 - u)
      setOff(u)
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
    <div className="layer" style={{ position: 'absolute', inset: 0 }}>
      <canvas
        ref={ref}
        style={{ position: 'absolute', inset: 0, width: 1920, height: 1080 }}
      />

      <div
        className="layer-type"
        style={{ position: 'absolute', left: 122, top: 122, width: 900 }}
      >
        <div className="serif" style={{ fontSize: 46, lineHeight: 1.06 }}>
          Time, drawn as the space it leaves you
        </div>
        <div style={{ marginTop: 10, fontSize: 21, opacity: 0.62, maxWidth: 720 }}>
          One hairline per year, {Y0}–{Y1}. Horizontal distance is not time — it is the
          adaptation interval each year left behind.
        </div>
        <div style={{ marginTop: 12, fontSize: 14, letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.45 }}>
          Methodology (illustrative rate)
        </div>
        <div style={{ marginTop: 6 }}>
          <MathTex
            display
            tex={String.raw`r(y)=2^{(y-1950)/22}\,(1+1.6\,\sigma_{2010\to2024}(y))\qquad \Delta(y)=\dfrac{1}{r(y)}`}
            style={{ fontSize: 18, color: rgba(INK, 0.62) }}
          />
        </div>
      </div>

      <div
        className="layer-type"
        style={{ position: 'absolute', right: 122, top: 126, width: 620, height: 116 }}
      >
        <div ref={pluggedRef} style={{ position: 'absolute', inset: 0, textAlign: 'right' }}>
          <div className="serif tabular" style={{ fontSize: 74, lineHeight: 1 }}>
            {ERA_YEARS_NOW.toFixed(1)} years
          </div>
          <div style={{ fontSize: 20, opacity: 0.66, marginTop: 8 }}>
            now hold the change a whole 40-year career used to absorb
          </div>
        </div>
        <div
          ref={unpluggedRef}
          style={{ position: 'absolute', inset: 0, textAlign: 'right', opacity: 0 }}
        >
          <div className="serif tabular" style={{ fontSize: 74, lineHeight: 1 }}>
            {ERA_YEARS_HUMAN.toFixed(1)} years
          </div>
          <div style={{ fontSize: 20, opacity: 0.66, marginTop: 8 }}>
            without the machine pace — still thinner than the career that must fit inside it
          </div>
        </div>
      </div>

      <div
        className="layer-type"
        style={{
          position: 'absolute',
          left: 122,
          top: 926,
          width: 1676,
          fontSize: 16,
          lineHeight: 1.5,
          opacity: 0.55,
        }}
      >
        <div>
          {compute?.claim} {cost?.claim}
        </div>
        <div style={{ marginTop: 6 }}>
          Spacing model: secular doubling ≈ 22 years × frontier-model pace phased in
          2010–2024; the vertical scale is labelled and no “human-level” line is drawn.
          Sources: {compute?.source}; {cost?.source}.
        </div>
      </div>
    </div>
  )
}
