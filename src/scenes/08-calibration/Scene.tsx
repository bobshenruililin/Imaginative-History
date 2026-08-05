import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { useUnplugFrame } from '@/engine/hooks'
import { getUnplug, subscribeUnplug } from '@/engine/Unplug'
import { mulberry32 } from '@/lib/rng'
import { FJORD, INK, rgba } from '@/lib/color'
import { clamp, lerp } from '@/lib/math'
import { evidence } from '@/data/evidence'
import { MathTex } from '@/chrome/MathTex'

/* ------------------------------------------------------------------ model */

const N_PER_COHORT = 300
/** centre of both cohorts' unassisted ability */
const ABILITY = 0.6
/** aided confidence lift, by construction */
const LIFT = 0.18
/** share of aided work that falls outside the model's competence */
const OFF_FRONTIER = 0.22
/** accuracy cost of being outside it (BCG: −19pp) */
const PENALTY = 0.19
/** accuracy gain inside it */
const ASSIST = 0.085

type Pt = {
  a: number
  c: number
  /** where the same person lands with the machine removed */
  a2: number
  c2: number
  aided: boolean
}

const POINTS: Pt[] = (() => {
  const rnd = mulberry32(80808)
  let spare: number | null = null
  const gauss = () => {
    if (spare !== null) {
      const v = spare
      spare = null
      return v
    }
    const r = Math.sqrt(-2 * Math.log(1 - rnd()))
    const th = 2 * Math.PI * rnd()
    spare = r * Math.sin(th)
    return r * Math.cos(th)
  }
  const out: Pt[] = []
  for (let i = 0; i < N_PER_COHORT; i++) {
    const a = clamp(ABILITY + gauss() * 0.095, 0.33, 0.96)
    const c = clamp(a + gauss() * 0.055, 0.33, 0.98)
    out.push({ a, c, a2: a, c2: c, aided: false })
  }
  for (let i = 0; i < N_PER_COHORT; i++) {
    const base = clamp(ABILITY + gauss() * 0.09, 0.33, 0.95)
    const off = rnd() < OFF_FRONTIER
    out.push({
      a: clamp(off ? base - PENALTY : base + ASSIST, 0.31, 0.98),
      c: clamp(base + LIFT + gauss() * 0.045, 0.34, 0.985),
      a2: base,
      c2: clamp(base + gauss() * 0.05, 0.33, 0.98),
      aided: true,
    })
  }
  return out
})()

const AIDED = POINTS.filter((p) => p.aided)
const UNAIDED = POINTS.filter((p) => !p.aided)
const mean = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length

const M = {
  unaidedA: mean(UNAIDED.map((p) => p.a)),
  unaidedC: mean(UNAIDED.map((p) => p.c)),
  aidedA: mean(AIDED.map((p) => p.a)),
  aidedC: mean(AIDED.map((p) => p.c)),
  aidedA2: mean(AIDED.map((p) => p.a2)),
  aidedC2: mean(AIDED.map((p) => p.c2)),
}

/* ----------------------------------------------------------------- layout */

const V0 = 0.3
const V1 = 1
const AX0 = 210
const AX1 = 920
const AY0 = 900
const AY1 = 190
const px = (v: number) => lerp(AX0, AX1, (v - V0) / (V1 - V0))
const py = (v: number) => lerp(AY0, AY1, (v - V0) / (V1 - V0))

const RX = 1010
const BAR_SCALE = 340 / 0.25

/** mean aided confidence per accuracy bin — residual above the diagonal */
const BINS = (() => {
  const edges: { v: number; a: number; c: number; count: number; w: number }[] = []
  const lo0 = 0.45
  const hi0 = 0.85
  const n = 10
  for (let i = 0; i < n; i++) {
    const lo = lo0 + (i * (hi0 - lo0)) / n
    const hi = lo + (hi0 - lo0) / n
    const inBin = AIDED.filter((p) => p.a >= lo && p.a < hi)
    if (inBin.length >= 10) {
      const a = mean(inBin.map((p) => p.a))
      const c = mean(inBin.map((p) => p.c))
      edges.push({ v: (lo + hi) / 2, a, c, count: inBin.length, w: inBin.length })
    }
  }
  const wSum = edges.reduce((s, b) => s + b.w, 0) || 1
  return edges.map((b) => ({ ...b, w: b.w / wSum }))
})()

/** Positive-part calibration debt — overconfidence only; underconfidence does not cancel. */
function debtD(u: number) {
  let d = 0
  for (const b of BINS) {
    // as u→1, confidence collapses toward accuracy (a2≈a base); residual shrinks
    const cNow = lerp(b.c, b.a, u)
    d += b.w * Math.max(0, cNow - b.a)
  }
  return d
}

const D0 = debtD(0)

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

function debtPath(g: CanvasRenderingContext2D) {
  g.beginPath()
  BINS.forEach((b, i) => {
    if (i === 0) g.moveTo(px(b.a), py(b.c))
    else g.lineTo(px(b.a), py(b.c))
  })
  for (let i = BINS.length - 1; i >= 0; i--) {
    g.lineTo(px(BINS[i].a), py(BINS[i].a))
  }
  g.closePath()
}

type Anim = { reveal: number; settle: number }

function paint(g: CanvasRenderingContext2D, u: number, a: Anim) {
  g.clearRect(0, 0, 1920, 1080)
  const rev = a.reveal
  const settle = a.settle

  /* --- axes ------------------------------------------------------------- */
  g.strokeStyle = rgba(INK, 0.45)
  g.lineWidth = 1.6
  g.beginPath()
  g.moveTo(AX0, AY1 - 18)
  g.lineTo(AX0, AY0)
  g.lineTo(AX1 + 18, AY0)
  g.stroke()

  for (const v of [0.4, 0.6, 0.8, 1]) {
    g.strokeStyle = rgba(INK, 0.28)
    g.lineWidth = 1.5
    g.beginPath()
    g.moveTo(px(v), AY0)
    g.lineTo(px(v), AY0 + 9)
    g.moveTo(AX0 - 9, py(v))
    g.lineTo(AX0, py(v))
    g.stroke()
    text(g, v.toFixed(1), px(v), AY0 + 30, 'center', rgba(INK, 0.5), 15)
    text(g, v.toFixed(1), AX0 - 16, py(v) + 5, 'right', rgba(INK, 0.5), 15)
  }
  text(g, 'confidence ↑', AX0 - 4, AY1 - 32, 'left', rgba(INK, 0.6), 18)
  text(g, 'accuracy →', AX1 + 18, AY0 + 62, 'right', rgba(INK, 0.6), 18)

  /* --- perfect calibration --------------------------------------------- */
  g.strokeStyle = rgba(INK, 0.55)
  g.lineWidth = 1.8
  g.setLineDash([9, 7])
  g.beginPath()
  g.moveTo(px(V0), py(V0))
  g.lineTo(px(V1), py(V1))
  g.stroke()
  g.setLineDash([])
  text(
    g,
    'y = x · perfect calibration',
    px(0.335),
    py(0.335) - 14,
    'left',
    rgba(INK, 0.55),
    17,
  )

  /* --- calibration debt region + positive-part residuals --------------- */
  const debtAlpha = (1 - u * 0.15) * rev
  if (BINS.length > 1 && debtAlpha > 0.02) {
    g.save()
    debtPath(g)
    g.clip()
    g.strokeStyle = rgba(FJORD, 0.28 * debtAlpha * (1 - u))
    g.lineWidth = 1.5
    g.beginPath()
    for (let x = AX0 - 760; x < AX1 + 40; x += 12) {
      g.moveTo(x, AY0)
      g.lineTo(x + 760, AY0 - 760)
    }
    g.stroke()
    g.restore()
    debtPath(g)
    g.strokeStyle = rgba(FJORD, 0.7 * debtAlpha * (1 - u))
    g.lineWidth = 1.7
    g.stroke()

    // residuals [C̄ − Ā]₊ as vertical stems — the equation made visible
    for (const b of BINS) {
      const cNow = lerp(b.c, b.a, u)
      const excess = Math.max(0, cNow - b.a)
      if (excess < 0.004) continue
      const x = px(b.a)
      g.strokeStyle = rgba(FJORD, 0.85 * debtAlpha)
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(x, py(b.a))
      g.lineTo(x, py(cNow))
      g.stroke()
      g.fillStyle = rgba(FJORD, 0.9 * debtAlpha)
      g.beginPath()
      g.arc(x, py(cNow), 3.2, 0, Math.PI * 2)
      g.fill()
    }
  }

  /* --- the cohorts ------------------------------------------------------ */
  g.fillStyle = rgba(INK, 0.8 * rev)
  g.beginPath()
  for (const p of UNAIDED) {
    const x = px(lerp(0.66, p.a, settle))
    const y = py(lerp(0.66, p.c, settle))
    g.rect(x - 1.7, y - 1.7, 3.4, 3.4)
  }
  g.fill()

  const aidedAlpha = lerp(0.9, 0.22, u) * rev
  g.strokeStyle = rgba(FJORD, aidedAlpha)
  g.lineWidth = 1.6
  g.beginPath()
  for (const p of AIDED) {
    const av = lerp(lerp(0.66, p.a, settle), p.a2, u)
    const cv = lerp(lerp(0.86, p.c, settle), p.c2, u)
    const x = px(av)
    const y = py(cv)
    g.moveTo(x - 2.6, y + 2.6)
    g.lineTo(x + 2.6, y - 2.6)
  }
  g.stroke()

  /* --- the label inside the debt ---------------------------------------- */
  if (BINS.length > 1 && debtAlpha * (1 - u) > 0.05) {
    const mid = BINS[Math.floor(BINS.length * 0.62)]
    const anchorX = px(mid.a)
    const anchorY = (py(mid.c) + py(mid.a)) / 2
    const elbowY = py(0.47)
    g.strokeStyle = rgba(INK, 0.4 * debtAlpha * (1 - u))
    g.lineWidth = 1.5
    g.beginPath()
    g.moveTo(anchorX, anchorY)
    g.lineTo(px(0.9), elbowY)
    g.lineTo(px(0.99), elbowY)
    g.stroke()
    text(
      g,
      'calibration debt',
      px(0.99),
      elbowY - 14,
      'right',
      rgba(INK, 0.85 * debtAlpha * (1 - u)),
      22,
    )
    text(
      g,
      'residuals = [C̄ − Ā]₊ per bin',
      px(0.99),
      elbowY + 26,
      'right',
      rgba(INK, 0.6 * debtAlpha * (1 - u)),
      17,
    )
  }

  /* --- legend ----------------------------------------------------------- */
  g.fillStyle = rgba(INK, 0.8 * rev)
  g.fillRect(RX, 404, 3.4, 3.4)
  g.fillRect(RX + 9, 399, 3.4, 3.4)
  g.fillRect(RX + 4, 411, 3.4, 3.4)
  text(g, 'unaided · 300 calls', RX + 34, 411, 'left', rgba(INK, 0.75 * rev), 19)
  g.strokeStyle = rgba(FJORD, 0.9 * rev)
  g.lineWidth = 1.6
  g.beginPath()
  for (const d of [
    [0, 6],
    [9, 0],
    [4, 12],
  ]) {
    g.moveTo(RX + d[0] - 2.6, 452 + d[1] + 2.6)
    g.lineTo(RX + d[0] + 2.6, 452 + d[1] - 2.6)
  }
  g.stroke()
  text(g, 'aided · 300 calls', RX + 34, 459, 'left', rgba(INK, 0.75 * rev), 19)

  /* --- means, and what the unplug costs -------------------------------- */
  const accNow = lerp(M.aidedA, M.aidedA2, u)
  const confNow = lerp(M.aidedC, M.aidedC2, u)
  const dAcc = accNow - M.aidedA
  const dConf = confNow - M.aidedC

  text(g, 'aided cohort, mean', RX, 546, 'left', rgba(INK, 0.5 * rev), 17)
  text(
    g,
    `accuracy ${accNow.toFixed(3)}   ·   confidence ${confNow.toFixed(3)}`,
    RX,
    578,
    'left',
    rgba(INK, 0.85 * rev),
    22,
  )
  text(
    g,
    `unaided cohort, mean   accuracy ${M.unaidedA.toFixed(3)}   ·   confidence ${M.unaidedC.toFixed(3)}`,
    RX,
    610,
    'left',
    rgba(INK, 0.5 * rev),
    17,
  )

  text(
    g,
    'what the machine was holding up · hold Space to remove it',
    RX,
    660,
    'left',
    rgba(INK, 0.5 * rev),
    17,
  )
  const bar = (y: number, label: string, full: number, now: number) => {
    text(g, label, RX, y - 12, 'left', rgba(INK, 0.7 * rev), 18)
    g.strokeStyle = rgba(INK, 0.32 * rev)
    g.lineWidth = 1.5
    g.strokeRect(RX, y, Math.abs(full) * BAR_SCALE, 14)
    g.fillStyle = rgba(INK, 0.82 * rev)
    g.fillRect(RX, y, Math.abs(now) * BAR_SCALE, 14)
    text(
      g,
      `−${Math.abs(full * 100).toFixed(1)}pp`,
      RX + Math.abs(full) * BAR_SCALE + 16,
      y + 14,
      'left',
      rgba(INK, 0.8 * rev),
      20,
    )
  }
  bar(710, 'accuracy it was holding up', M.aidedA2 - M.aidedA, dAcc)
  bar(784, 'certainty it was holding up', M.aidedC2 - M.aidedC, dConf)
  text(g, 'same scale · 0 to 25 pp', RX, 826, 'left', rgba(INK, 0.42 * rev), 15)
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

const bcg = evidence.find((e) => e.id === 'bcg')

export default function Scene() {
  const { ref, ctx } = useStageCanvas()
  const anim = useRef<Anim>({ reveal: 0, settle: 0 })
  const noteRef = useRef<HTMLDivElement>(null)
  const debtRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const a = anim.current
    const tl = gsap.timeline()
    tl.to(a, { reveal: 1, duration: 0.9, ease: 'power2.out' }, 0).to(
      a,
      { settle: 1, duration: 2.2, ease: 'power3.out' },
      0.3,
    )
    return () => {
      tl.kill()
    }
  }, [])

  useEffect(() => {
    const el = noteRef.current
    if (!el) return
    const set = gsap.quickSetter(el, 'opacity')
    const apply = (u: number) => set(u)
    apply(getUnplug())
    const unsub = subscribeUnplug(apply)
    return () => {
      unsub()
    }
  }, [])

  useUnplugFrame(
    (u) => {
      const g = ctx.current
      if (g) paint(g, u, anim.current)
      if (debtRef.current) {
        debtRef.current.textContent = (debtD(u) * 100).toFixed(1)
      }
    },
    () => anim.current.reveal + anim.current.settle * 10,
  )

  return (
    <div className="layer" style={{ position: 'absolute', inset: 0 }}>
      <canvas
        ref={ref}
        style={{ position: 'absolute', inset: 0, width: 1920, height: 1080 }}
      />

      <div className="layer-type" style={{ position: 'absolute', left: RX, top: 172, width: 788 }}>
        <div className="serif" style={{ fontSize: 44, lineHeight: 1.08 }}>
          Calibration debt
        </div>
        <div style={{ marginTop: 10 }}>
          <MathTex
            display
            tex={String.raw`D=\sum_b w_b\,[\bar C_b-\bar A_b]_+\qquad [x]_+=\max(0,x)`}
            style={{ fontSize: 24, color: rgba(INK, 0.82) }}
          />
        </div>
        <div className="tabular" style={{ marginTop: 14, fontSize: 42, letterSpacing: '-0.02em' }}>
          D = <span ref={debtRef}>{(D0 * 100).toFixed(1)}</span>
          <span style={{ fontSize: 22, opacity: 0.55 }}> pp</span>
        </div>
        <div style={{ marginTop: 6, fontSize: 16, opacity: 0.5 }}>
          positive-part only · stems on the scatter are the terms · hold Space to shrink D
        </div>
        <div style={{ marginTop: 14, fontSize: 20, lineHeight: 1.42, opacity: 0.66 }}>
          Overconfidence counts; underconfidence does not cancel it. Your error rate held; your
          willingness to verify collapsed.
        </div>
        <div
          ref={noteRef}
          className="serif"
          style={{ marginTop: 18, fontSize: 24, opacity: 0, color: rgba(FJORD, 1) }}
        >
          Unplugged: certainty falls far further than accuracy. That gap is the debt.
        </div>
      </div>

      <div
        className="layer-type"
        style={{
          position: 'absolute',
          left: RX,
          top: 856,
          width: 788,
          fontSize: 15,
          lineHeight: 1.5,
          opacity: 0.55,
        }}
      >
        <div>
          {bcg?.claim} — {bcg?.source}. The jagged frontier: capability boundaries are
          invisible from inside the task, so trust does not fall where competence does.
        </div>
        <div style={{ marginTop: 8 }}>
          Parameterised model, not measured data: {POINTS.length} seeded points; aided
          confidence +{Math.round(LIFT * 100)}pp by construction;{' '}
          {Math.round(OFF_FRONTIER * 100)}% of aided calls off-frontier at −
          {Math.round(PENALTY * 100)}pp accuracy, +{Math.round(ASSIST * 100)}pp inside it.
        </div>
      </div>
    </div>
  )
}
