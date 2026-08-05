import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { useUnplugFrame } from '@/engine/hooks'
import { getUnplug, subscribeUnplug } from '@/engine/Unplug'
import { mulberry32 } from '@/lib/rng'
import { FJORD, GOLD, INK, rgba, type RGB } from '@/lib/color'
import { clamp, lerp, smoothstep } from '@/lib/math'
import { evidence } from '@/data/evidence'

/* ------------------------------------------------------------------ model */

/**
 * Two randomised trials, each drawn against its own control, both indexed so
 * that the class which never had the machine sits at 100. The index is the
 * only quantity either study and this deck agree is a measurement:
 * what the student can do with the machine switched off.
 */
const CONTROL = 1

type Col = {
  /** panel-relative centre */
  cx: number
  /** index mean and spread */
  mean: number
  sd: number
  label: string
  sub: string
  /** true = the column is a score taken with the machine in the room */
  assisted: boolean
}

const LEFT_COLS: Col[] = [
  {
    cx: 300,
    mean: CONTROL,
    sd: 0.1,
    label: 'control',
    sub: 'never had it',
    assisted: false,
  },
  {
    cx: 540,
    mean: 1.48,
    sd: 0.13,
    label: 'practice',
    sub: 'machine in the room',
    assisted: true,
  },
  {
    cx: 780,
    mean: 0.83,
    sd: 0.11,
    label: 'exam',
    sub: 'machine removed',
    assisted: false,
  },
]

const RIGHT_COLS: Col[] = [
  {
    cx: 1220,
    mean: CONTROL,
    sd: 0.13,
    label: 'active class',
    sub: 'excellent teaching',
    assisted: false,
  },
  {
    cx: 1520,
    mean: 2.05,
    sd: 0.16,
    label: 'guardrailed tutor',
    sub: 'withholds the answer',
    assisted: false,
  },
]

const PER_COL = 84
const BAND = 132

type Mark = { col: number; x: number; v: number; delay: number }

const MARKS: Mark[] = (() => {
  const rnd = mulberry32(0x7c1a55)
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
  const cols = [...LEFT_COLS, ...RIGHT_COLS]
  const out: Mark[] = []
  for (let c = 0; c < cols.length; c++) {
    const col = cols[c]!
    for (let i = 0; i < PER_COL; i++) {
      out.push({
        col: c,
        x: col.cx + (rnd() - 0.5) * BAND,
        v: col.mean + gauss() * col.sd,
        delay: rnd(),
      })
    }
  }
  return out
})()

const COLS = [...LEFT_COLS, ...RIGHT_COLS]
/** index of the column each panel's bracket is measured against */
const LEFT_EXAM = 2
const RIGHT_TUTOR = 4

/* ----------------------------------------------------------------- layout */

const V_LO = 0.5
const V_HI = 2.4
const Y_LO = 856
const Y_HI = 302
const py = (v: number) => lerp(Y_LO, Y_HI, (clamp(v, V_LO, V_HI) - V_LO) / (V_HI - V_LO))

const PANEL_L = [186, 890] as const
const PANEL_R = [1046, 1750] as const
const DIVIDER = 968

/* ------------------------------------------------------------------ paint */

function text(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  align: CanvasTextAlign,
  color: string,
  size = 16,
  weight = 400,
) {
  g.fillStyle = color
  g.font = `${weight} ${size}px "IBM Plex Sans", "Noto Sans SC", system-ui, sans-serif`
  g.textAlign = align
  g.textBaseline = 'alphabetic'
  g.fillText(s, x, y)
}

function hatch(
  g: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  color: string,
) {
  if (x1 - x0 < 1 || Math.abs(y1 - y0) < 1) return
  const top = Math.min(y0, y1)
  const h = Math.abs(y1 - y0)
  g.save()
  g.beginPath()
  g.rect(x0, top, x1 - x0, h)
  g.clip()
  g.strokeStyle = color
  g.lineWidth = 1.5
  g.beginPath()
  for (let x = x0 - h; x < x1 + h; x += 12) {
    g.moveTo(x, top + h)
    g.lineTo(x + h, top)
  }
  g.stroke()
  g.restore()
}

/** Vertical measure between two index values, with the delta called out. */
function measure(
  g: CanvasRenderingContext2D,
  x: number,
  from: number,
  to: number,
  label: string,
  color: RGB,
  alpha: number,
) {
  if (alpha <= 0.02) return
  const y0 = py(from)
  const y1 = py(to)
  g.strokeStyle = rgba(color, 0.95 * alpha)
  g.lineWidth = 1.8
  g.beginPath()
  g.moveTo(x, y0)
  g.lineTo(x, y1)
  g.moveTo(x - 11, y0)
  g.lineTo(x + 11, y0)
  g.moveTo(x - 11, y1)
  g.lineTo(x + 11, y1)
  g.stroke()
  text(g, label, x + 18, (y0 + y1) / 2 + 6, 'left', rgba(INK, 0.88 * alpha), 21)
}

type Anim = { reveal: number; settle: number }

function paint(g: CanvasRenderingContext2D, u: number, a: Anim) {
  g.clearRect(0, 0, 1920, 1080)
  const rev = a.reveal
  const settle = a.settle

  /* --- the one shared line: the class that never had the machine -------- */
  const yC = py(CONTROL)
  g.strokeStyle = rgba(INK, 0.5 * rev)
  g.lineWidth = 1.8
  g.setLineDash([9, 7])
  g.beginPath()
  g.moveTo(PANEL_L[0], yC)
  g.lineTo(PANEL_R[1], yC)
  g.stroke()
  g.setLineDash([])
  text(
    g,
    'the class that never had it  ·  100',
    PANEL_L[0],
    yC - 14,
    'left',
    rgba(INK, 0.6 * rev),
    17,
  )

  /* --- panel divider ---------------------------------------------------- */
  g.strokeStyle = rgba(INK, 0.16 * rev)
  g.lineWidth = 1.5
  g.beginPath()
  g.moveTo(DIVIDER, 268)
  g.lineTo(DIVIDER, 890)
  g.stroke()

  /* --- the deficit and the surplus, hatched ---------------------------- */
  const exam = COLS[LEFT_EXAM]!
  const tutor = COLS[RIGHT_TUTOR]!
  hatch(
    g,
    exam.cx - BAND / 2 - 16,
    exam.cx + BAND / 2 + 16,
    yC,
    py(exam.mean),
    rgba(FJORD, (0.2 + 0.34 * u) * settle),
  )
  hatch(
    g,
    tutor.cx - BAND / 2 - 16,
    tutor.cx + BAND / 2 + 16,
    yC,
    py(tutor.mean),
    rgba(GOLD, (0.22 + 0.4 * u) * settle),
  )

  /* --- the students ----------------------------------------------------- */
  for (const m of MARKS) {
    const col = COLS[m.col]!
    const local = clamp(settle * 1.4 - m.delay * 0.4, 0, 1)
    const v = lerp(CONTROL, m.v, smoothstep(0, 1, local))
    const y = py(v)
    // an assisted score is not a measurement of capability; unplugging says so
    const solid = col.assisted ? (1 - u) * 0.8 : 0.82
    const w = col.assisted ? 30 : 34
    if (solid > 0.02) {
      g.fillStyle = rgba(col.assisted ? FJORD : INK, solid * rev)
      g.fillRect(m.x - w / 2, y - 1.1, w, 2.2)
    }
    if (col.assisted && u > 0.04) {
      g.strokeStyle = rgba(FJORD, 0.28 * u * rev)
      g.lineWidth = 1.5
      g.beginPath()
      g.moveTo(m.x - w / 2, y)
      g.lineTo(m.x - w / 2 + 6, y)
      g.moveTo(m.x + w / 2 - 6, y)
      g.lineTo(m.x + w / 2, y)
      g.stroke()
    }
  }

  /* --- column means and labels ----------------------------------------- */
  for (const col of COLS) {
    const y = py(lerp(CONTROL, col.mean, settle))
    const alpha = (col.assisted ? 1 - 0.75 * u : 1) * rev
    g.strokeStyle = rgba(col.assisted ? FJORD : INK, 0.9 * alpha)
    g.lineWidth = 2.4
    g.beginPath()
    g.moveTo(col.cx - BAND / 2 - 16, y)
    g.lineTo(col.cx + BAND / 2 + 16, y)
    g.stroke()
    text(
      g,
      Math.round(lerp(CONTROL, col.mean, settle) * 100).toString(),
      col.cx,
      y - 14,
      'center',
      rgba(INK, 0.85 * alpha),
      24,
    )
    text(g, col.label, col.cx, 902, 'center', rgba(INK, 0.82 * rev), 20)
    text(g, col.sub, col.cx, 926, 'center', rgba(INK, 0.5 * rev), 16)
  }

  /* --- the two findings ------------------------------------------------- */
  measure(
    g,
    PANEL_L[1] - 40,
    CONTROL,
    lerp(CONTROL, exam.mean, settle),
    '−17%',
    FJORD,
    settle * rev,
  )
  measure(
    g,
    PANEL_R[1] - 40,
    CONTROL,
    lerp(CONTROL, tutor.mean, settle),
    '×2',
    GOLD,
    settle * rev,
  )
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

const bastani = evidence.find((e) => e.id === 'bastani')
const kestin = evidence.find((e) => e.id === 'kestin')

export default function Scene() {
  const { ref, ctx } = useStageCanvas()
  const anim = useRef<Anim>({ reveal: 0, settle: 0 })
  const noteRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const a = anim.current
    const tl = gsap.timeline()
    tl.to(a, { reveal: 1, duration: 0.35, ease: 'power2.out' }, 0).to(
      a,
      { settle: 1, duration: 0.9, ease: 'power2.out' },
      0.1,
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
    },
    () => anim.current.reveal + anim.current.settle * 10,
  )

  return (
    <div className="layer" style={{ position: 'absolute', inset: 0 }}>
      <canvas
        ref={ref}
        style={{ position: 'absolute', inset: 0, width: 1920, height: 1080 }}
      />

      <div className="layer-type" style={{ position: 'absolute', left: 122, top: 116, width: 820 }}>
        <div className="serif" style={{ fontSize: 44, lineHeight: 1.06 }}>
          Two classrooms, one tool
        </div>
        <div style={{ marginTop: 10, fontSize: 21, opacity: 0.62, maxWidth: 700 }}>
          Turkish high school · unguarded assistant, then taken away for the exam.
        </div>
      </div>

      <div
        className="layer-type"
        style={{ position: 'absolute', left: 1046, top: 116, width: 704 }}
      >
        <div style={{ fontSize: 15, letterSpacing: '0.16em', textTransform: 'uppercase', opacity: 0.5 }}>
          same generation of model <span className="sc">同一代模型</span>
        </div>
        <div style={{ marginTop: 12, fontSize: 21, opacity: 0.62 }}>
          Harvard physics · a tutor engineered to withhold the answer and make the
          student do the work.
        </div>
      </div>

      <div
        className="layer-type"
        style={{ position: 'absolute', left: 122, top: 956, width: 1020 }}
      >
        <div className="serif" style={{ fontSize: 28, lineHeight: 1.2 }}>
          The model did not decide this. The design did.
        </div>
        <div style={{ marginTop: 4, fontSize: 16, opacity: 0.55 }}>
          Effort is the mechanism.
        </div>
      </div>

      <div
        ref={noteRef}
        className="layer-type serif"
        style={{
          position: 'absolute',
          left: 1200,
          top: 958,
          width: 598,
          textAlign: 'right',
          fontSize: 23,
          lineHeight: 1.32,
          opacity: 0,
          color: rgba(FJORD, 1),
        }}
      >
        Only the unassisted columns were ever a measurement.
      </div>

      <div
        className="layer-type"
        style={{
          position: 'absolute',
          left: 122,
          top: 990,
          width: 1676,
          fontSize: 12,
          lineHeight: 1.35,
          opacity: 0.4,
        }}
      >
        {bastani?.claim} — {bastani?.source}. {kestin?.claim} — {kestin?.source}.
      </div>
    </div>
  )
}
