import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { useUnplugFrame } from '@/engine/hooks'
import { getUnplug, subscribeUnplug } from '@/engine/Unplug'
import { mulberry32 } from '@/lib/rng'
import { FJORD, INK, rgba } from '@/lib/color'
import { clamp, lerp, smoothstep } from '@/lib/math'
import { evidence } from '@/data/evidence'

/* ------------------------------------------------------------- the ladder */

const RUNGS = ['Intern', 'Analyst', 'Manager', 'Director', 'Partner']
const RUNG_Y = [850, 712, 574, 436, 298]
const RUNG_X0 = (i: number) => 262 + i * 26
const RUNG_X1 = (i: number) => 820 - i * 62

const YEAR_A = 2018
const YEAR_B = 2042
/** cohorts hired before the clock starts, so the ladder opens already full */
const SPAWN_FROM = 2004
/** the year AI absorbs the bottom two rungs' work */
const ABSORB = 2027

type Person = {
  spawn: number
  lane: number
  dwell: number
  exitRung: number
  /** 0 = walked in at the bottom · 2 = hired straight above the dissolved rungs */
  entryRung: number
}

const PEOPLE: Person[] = (() => {
  const rnd = mulberry32(60613)
  const out: Person[] = []
  for (let y = SPAWN_FROM; y < YEAR_B; y++) {
    const pipeline = y < ABSORB
    const n = pipeline ? 5 : 3
    for (let i = 0; i < n; i++) {
      const r = rnd()
      out.push({
        spawn: y + i / n + rnd() * 0.1,
        lane: rnd(),
        dwell: 3.1 + rnd() * 1.9,
        exitRung: Math.max(pipeline ? 0 : 2, r < 0.3 ? 1 : r < 0.56 ? 2 : r < 0.79 ? 3 : 4),
        entryRung: pipeline ? 0 : 2,
      })
    }
  }
  return out
})()

function rungY(r: number) {
  const c = clamp(r, 0, 4)
  const i = Math.floor(c)
  const j = Math.min(4, i + 1)
  return lerp(RUNG_Y[i], RUNG_Y[j], c - i)
}

function laneX(r: number, lane: number) {
  const c = clamp(r, 0, 4)
  const i = Math.floor(c)
  const j = Math.min(4, i + 1)
  const f = c - i
  const x0 = lerp(RUNG_X0(i), RUNG_X0(j), f)
  const x1 = lerp(RUNG_X1(i), RUNG_X1(j), f)
  return lerp(x0, x1, 0.07 + lane * 0.86)
}

type Placed = { x: number; y: number; alpha: number; carried: boolean }

function place(p: Person, year: number): Placed | null {
  if (year < p.spawn) return null
  const climbed = (year - p.spawn) / p.dwell
  const r = p.entryRung + climbed
  const over = r - (p.exitRung + 0.9)
  if (over > 0.6) return null
  const base = Math.floor(r)
  const step = smoothstep(0.6, 1, r - base)
  const rr = Math.min(base + step, p.exitRung)
  return {
    x: laneX(rr, p.lane),
    y: rungY(rr) - 5,
    alpha: over > 0 ? 1 - over / 0.6 : Math.min(1, (year - p.spawn) / 0.35),
    carried: p.entryRung > 0,
  }
}

/* ------------------------------------------------------- the fluency trap */

const M_X0 = 940
const M_X1 = 1798
const M_MED = 556
const M_SPREAD = 214

type Mark = { x: number; dy: number; w: number; th: number; delay: number; aided: boolean }

const MARKS: Mark[] = (() => {
  const rnd = mulberry32(20026)
  const out: Mark[] = []
  const pitch = (M_X1 - M_X0 - 120) / 200
  for (let i = 0; i < 200; i++) {
    // triangular-ish spread: some ugly, several brilliant, most in between
    const v = (rnd() + rnd() + rnd()) / 3 - 0.5
    out.push({
      x: M_X0 + 60 + (i + 0.5) * pitch + (rnd() - 0.5) * pitch * 0.7,
      dy: v * 2 * M_SPREAD,
      w: 18 + rnd() * 64,
      th: 1.6 + rnd() * 2.6,
      delay: rnd(),
      aided: rnd() < 0.72,
    })
  }
  return out
})()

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

type Anim = { year: number; reveal: number }

function paint(g: CanvasRenderingContext2D, u: number, a: Anim) {
  g.clearRect(0, 0, 1920, 1080)
  const year = a.year
  const rev = a.reveal
  const dissolve = smoothstep(ABSORB, ABSORB + 2.6, year)
  const collapse = smoothstep(ABSORB - 1, ABSORB + 4, year)

  /* --- panel divider --------------------------------------------------- */
  g.strokeStyle = rgba(FJORD, 0.22 * rev)
  g.lineWidth = 1.5
  g.beginPath()
  g.moveTo(890, 210)
  g.lineTo(890, 952)
  g.stroke()

  /* --- ladder frame ---------------------------------------------------- */
  g.strokeStyle = rgba(FJORD, 0.3 * rev)
  g.lineWidth = 1.5
  g.beginPath()
  g.moveTo(RUNG_X0(0), RUNG_Y[0])
  for (let i = 1; i < 5; i++) g.lineTo(RUNG_X0(i), RUNG_Y[i])
  g.moveTo(RUNG_X1(0), RUNG_Y[0])
  for (let i = 1; i < 5; i++) g.lineTo(RUNG_X1(i), RUNG_Y[i])
  g.stroke()

  /* --- rungs ----------------------------------------------------------- */
  for (let i = 0; i < 5; i++) {
    const junior = i < 2
    const gone = junior ? dissolve : 0
    const alpha = lerp(0.9, 0.09, gone) * rev
    g.strokeStyle = rgba(INK, alpha)
    g.lineWidth = 1.8
    if (gone > 0.02) g.setLineDash([lerp(30, 3, gone), lerp(0.001, 9, gone)])
    g.beginPath()
    g.moveTo(RUNG_X0(i), RUNG_Y[i])
    g.lineTo(RUNG_X1(i), RUNG_Y[i])
    g.stroke()
    g.setLineDash([])

    text(
      g,
      RUNGS[i],
      RUNG_X0(i) - 18,
      RUNG_Y[i] + 6,
      'right',
      rgba(INK, lerp(0.78, 0.2, gone) * rev),
      19,
    )
    if (gone > 0.25) {
      const w = g.measureText(RUNGS[i]).width
      g.strokeStyle = rgba(INK, 0.4 * gone * rev)
      g.lineWidth = 1.5
      g.beginPath()
      g.moveTo(RUNG_X0(i) - 18 - w, RUNG_Y[i] - 1)
      g.lineTo(RUNG_X0(i) - 16, RUNG_Y[i] - 1)
      g.stroke()
    }
  }
  if (dissolve > 0.3) {
    text(
      g,
      'absorbed — the work still gets done, nobody is trained by doing it',
      RUNG_X0(0),
      RUNG_Y[0] + 30,
      'left',
      rgba(INK, 0.55 * dissolve * rev),
      17,
    )
  }

  /* --- people ---------------------------------------------------------- */
  let alive = 0
  let climbers = 0
  for (const p of PEOPLE) {
    const at = place(p, year)
    if (!at) continue
    alive++
    if (!at.carried) climbers++
    const a = at.alpha * rev
    if (at.carried) {
      if (u < 0.98) {
        g.fillStyle = rgba(INK, a * (1 - u))
        g.fillRect(at.x - 3.5, at.y - 3.5, 7, 7)
      }
      if (u > 0.05) {
        g.strokeStyle = rgba(INK, 0.3 * u * a)
        g.lineWidth = 1.5
        g.strokeRect(at.x - 3.5, at.y - 3.5, 7, 7)
      }
    } else {
      g.fillStyle = rgba(INK, a)
      g.fillRect(at.x - 3.5, at.y - 3.5, 7, 7)
    }
  }

  text(
    g,
    `on the ladder ${alive}  ·  climbed from rung one ${climbers}`,
    RUNG_X0(0) - 2,
    914,
    'left',
    rgba(INK, 0.62 * rev),
    19,
  )

  /* --- fluency trap ---------------------------------------------------- */
  g.strokeStyle = rgba(INK, 0.2 * rev)
  g.lineWidth = 1.5
  g.beginPath()
  g.moveTo(M_X0 - 16, M_MED - M_SPREAD - 20)
  g.lineTo(M_X0 - 16, M_MED + M_SPREAD + 20)
  g.stroke()

  let sumSq = 0
  let baseSq = 0
  let weight = 0
  for (const m of MARKS) {
    const local = clamp(collapse * 1.45 - m.delay * 0.45, 0, 1)
    const k = local * (1 - u)
    const dy = m.dy * lerp(1, 0.06, k)
    const w = lerp(m.w, 16, k)
    const th = lerp(m.th, 1.7, k)
    const y = M_MED + dy
    if (m.aided) {
      const a = (0.82 - 0.28 * local) * (1 - u) * rev
      if (a > 0.01) {
        g.fillStyle = rgba(INK, a)
        g.fillRect(m.x - w / 2, y - th / 2, w, th)
      }
      sumSq += dy * dy * (1 - u)
      baseSq += m.dy * m.dy * (1 - u)
      weight += 1 - u
    } else {
      const hollow = clamp(u * 1.6, 0, 1)
      if (hollow < 0.98) {
        g.fillStyle = rgba(INK, 0.85 * (1 - hollow) * rev)
        g.fillRect(m.x - w / 2, y - th / 2, w, th)
      }
      if (hollow > 0.02) {
        g.strokeStyle = rgba(INK, 0.5 * hollow * rev)
        g.lineWidth = 1.5
        g.strokeRect(m.x - w / 2, y - 2, w, 4)
      }
      sumSq += dy * dy
      baseSq += m.dy * m.dy
      weight += 1
    }
  }
  const retained = baseSq > 0 ? Math.sqrt(sumSq / baseSq) : 0

  const medianAlpha = collapse * (1 - u) * rev
  if (medianAlpha > 0.01) {
    g.strokeStyle = rgba(INK, 0.9 * medianAlpha)
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(M_X0 - 8, M_MED)
    g.lineTo(M_X1 + 8, M_MED)
    g.stroke()
    text(
      g,
      'one median · beautiful · identical',
      M_X1,
      M_MED - 16,
      'right',
      rgba(INK, 0.7 * medianAlpha),
      18,
    )
  }
  text(
    g,
    `variance retained ${Math.round(retained * 100)}%  ·  ${Math.round(weight)} of ${MARKS.length} documents`,
    M_X0,
    M_MED + M_SPREAD + 56,
    'left',
    rgba(INK, 0.62 * rev),
    19,
  )
  if (u > 0.15) {
    text(
      g,
      'hollow variance — all of it, a fraction of the work',
      M_X1,
      M_MED + M_SPREAD + 56,
      'right',
      rgba(INK, 0.62 * u * rev),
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

const canaries = evidence.find((e) => e.id === 'canaries')

export default function Scene() {
  const { ref, ctx } = useStageCanvas()
  const anim = useRef<Anim>({ year: YEAR_A, reveal: 0 })
  const yearRef = useRef<HTMLDivElement>(null)
  const lastYear = useRef(-1)
  const moatRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const a = anim.current
    const tl = gsap.timeline({ repeat: -1, repeatDelay: 2.6 })
    tl.to(a, { reveal: 1, duration: 1, ease: 'power2.out' }, 0).to(
      a,
      { year: YEAR_B, duration: 17, ease: 'none' },
      0.4,
    )
    return () => {
      tl.kill()
    }
  }, [])

  useEffect(() => {
    const el = moatRef.current
    if (!el) return
    const set = gsap.quickSetter(el, 'opacity')
    const apply = (u: number) => set(u)
    apply(getUnplug())
    const unsub = subscribeUnplug(apply)
    return () => {
      unsub()
    }
  }, [])

  useUnplugFrame((u) => {
    const g = ctx.current
    if (g) paint(g, u, anim.current)
    const y = Math.floor(anim.current.year)
    if (y !== lastYear.current && yearRef.current) {
      lastYear.current = y
      yearRef.current.textContent = String(y)
    }
  })

  return (
    <div className="layer" style={{ position: 'absolute', inset: 0 }}>
      <canvas
        ref={ref}
        style={{ position: 'absolute', inset: 0, width: 1920, height: 1080 }}
      />

      <div className="layer-type" style={{ position: 'absolute', left: 122, top: 122, width: 620 }}>
        <div className="serif" style={{ fontSize: 40, lineHeight: 1.06 }}>
          The rungs that paid for judgment
        </div>
        <div style={{ marginTop: 10, fontSize: 21, opacity: 0.62 }}>
          Everyone above keeps climbing. Nobody new arrives.
        </div>
      </div>

      <div
        className="layer-type tabular"
        style={{ position: 'absolute', left: 660, top: 118, width: 200, textAlign: 'right' }}
      >
        <div ref={yearRef} className="serif" style={{ fontSize: 62, lineHeight: 1 }}>
          {YEAR_A}
        </div>
        <div style={{ fontSize: 15, letterSpacing: '0.16em', textTransform: 'uppercase', opacity: 0.5 }}>
          year
        </div>
      </div>

      <div className="layer-type" style={{ position: 'absolute', left: 940, top: 122, width: 860 }}>
        <div className="serif" style={{ fontSize: 44, lineHeight: 1.06 }}>
          The fluency trap
        </div>
        <div style={{ marginTop: 10, fontSize: 21, opacity: 0.62 }}>
          200 documents. Unaided the rhythms vary wildly — some ugly, several brilliant.
          Aided, the variance collapses onto one median.
        </div>
      </div>

      <div
        className="layer-type"
        style={{ position: 'absolute', left: 940, top: 852, width: 860, height: 96 }}
      >
        <div className="serif" style={{ fontSize: 26, lineHeight: 1.32 }}>
          Junior work was tuition. Identical rising medians erase the moat.
        </div>
        <div
          ref={moatRef}
          style={{ marginTop: 8, fontSize: 19, opacity: 0, color: rgba(FJORD, 1) }}
        >
          Unplugged: the median is not yours, and the variance under it was never grown.
        </div>
      </div>

      <div
        className="layer-type"
        style={{
          position: 'absolute',
          left: 122,
          top: 938,
          width: 740,
          fontSize: 15,
          lineHeight: 1.45,
          opacity: 0.5,
        }}
      >
        {canaries?.claim} — {canaries?.source}. Pipeline model: five entrants a year until{' '}
        {ABSORB}, then three hired straight above the dissolved rungs.
      </div>
    </div>
  )
}
