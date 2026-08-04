import { useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { useUnplugFrame } from '@/engine/hooks'
import { copy } from '@/data/copy'
import { INK, rgba } from '@/lib/color'
import { clamp, lerp, smoothstep } from '@/lib/math'
import { mulberry32 } from '@/lib/rng'

const W = 1920
const H = 1080

const COLS = 25
const ROWS = 16
const COUNT = COLS * ROWS

/** The artifact field: one year of a talented 24-year-old's measured output. */
const FIELD = { x: 140, y: 200, w: 1400, h: 700 }
const BOX = { w: 44, h: 38 }
const CLUSTER = { cx: 830, cy: 545, dx: 60, dy: 52 }

const DIAL = { cx: 150, cy: 136, r: 104, span: 70 }
const RATE_MIN = 0.05
const RATE_MAX = 0.6
/** What two different rooms shout when asked. The dial is disputed, not measured. */
const SHOUTED = [0.12, 0.45]

type Mark =
  | { kind: 'dot'; x: number; y: number; r: number }
  | { kind: 'rule'; x: number; y: number; w: number; h: number }
  | { kind: 'block'; x: number; y: number; w: number; h: number }
  | { kind: 'none' }

type Glyph = {
  x: number
  y: number
  lines: { dy: number; w: number }[]
  mark: Mark
  alpha: number
  sw: number
  /** seeded survival draw, compared against the dial */
  rank: number
  delay: number
  rise: number
  phase: number
}

/** 33 cached ink strings so the paint loop never allocates. */
const INK_ALPHA = Array.from({ length: 33 }, (_, i) => rgba(INK, i / 32))
const inkAlpha = (a: number) => INK_ALPHA[Math.round(clamp(a, 0, 1) * 32)]!

function buildGlyphs(): Glyph[] {
  const rnd = mulberry32(0x5eed11)
  const cellW = FIELD.w / COLS
  const cellH = FIELD.h / ROWS
  const out: Glyph[] = []

  for (let i = 0; i < COUNT; i++) {
    const col = i % COLS
    const row = (i / COLS) | 0
    const nLines = 6 + Math.floor(rnd() * 7)
    const gap = (BOX.h - 12) / (nLines - 1)
    const lines: { dy: number; w: number }[] = []
    for (let li = 0; li < nLines; li++) {
      const isTitle = li === 0
      const indent = rnd() < 0.18 ? 0.42 : 1
      lines.push({
        dy: 6 + li * gap,
        w: BOX.w * (isTitle ? 0.5 + rnd() * 0.16 : (0.42 + rnd() * 0.58) * indent),
      })
    }

    const kind = rnd()
    const mark: Mark =
      kind < 0.22
        ? { kind: 'dot', x: BOX.w - 12, y: BOX.h - 10, r: 4 }
        : kind < 0.46
          ? { kind: 'rule', x: 2, y: BOX.h - 6, w: BOX.w * (0.3 + rnd() * 0.4), h: 0 }
          : kind < 0.68
            ? { kind: 'block', x: 4, y: 10 + rnd() * 8, w: BOX.w * 0.34, h: 9 }
            : { kind: 'none' }

    out.push({
      x: FIELD.x + col * cellW + (cellW - BOX.w) / 2 + (rnd() * 6 - 3),
      y: FIELD.y + row * cellH + (cellH - BOX.h) / 2 + (rnd() * 6 - 3),
      lines,
      mark,
      alpha: 0.5 + rnd() * 0.32,
      sw: rnd() < 0.24 ? 2 : 1.5,
      rank: rnd(),
      // the field evaporates as a wave travelling upward: low rows leave first
      delay: (1 - row / (ROWS - 1)) * 0.24 + (col / (COLS - 1)) * 0.08 + rnd() * 0.1,
      rise: 10 + rnd() * 16,
      phase: rnd() * Math.PI * 2,
    })
  }
  return out
}

function clusterTargets(glyphs: Glyph[], rate: number) {
  const kept: number[] = []
  for (let i = 0; i < glyphs.length; i++) if (glyphs[i]!.rank < rate) kept.push(i)
  const cols = Math.max(1, Math.ceil(Math.sqrt(kept.length)))
  const rows = Math.max(1, Math.ceil(kept.length / cols))
  const tx = new Float32Array(glyphs.length)
  const ty = new Float32Array(glyphs.length)
  for (let k = 0; k < kept.length; k++) {
    const gi = kept[k]!
    const c = k % cols
    const r = (k / cols) | 0
    tx[gi] = CLUSTER.cx - ((cols - 1) * CLUSTER.dx) / 2 + c * CLUSTER.dx - BOX.w / 2
    ty[gi] = CLUSTER.cy - ((rows - 1) * CLUSTER.dy) / 2 + r * CLUSTER.dy - BOX.h / 2
  }
  return { tx, ty, count: kept.length }
}

const polar = (deg: number) => {
  const rad = ((deg - 90) * Math.PI) / 180
  return { x: DIAL.cx + DIAL.r * Math.cos(rad), y: DIAL.cy + DIAL.r * Math.sin(rad) }
}
const rateToDeg = (v: number) =>
  -DIAL.span + ((v - RATE_MIN) / (RATE_MAX - RATE_MIN)) * DIAL.span * 2
const arcPath = (from: number, to: number) => {
  const a = polar(from)
  const b = polar(to)
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${DIAL.r} ${DIAL.r} 0 0 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
}

export default function Scene() {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null)
  const pctRef = useRef<HTMLSpanElement>(null)
  const countRef = useRef<HTMLSpanElement>(null)
  const needleRef = useRef<SVGGElement>(null)

  const [rate, setRate] = useState(0.23)
  const glyphs = useMemo(() => buildGlyphs(), [])
  const targets = useMemo(() => clusterTargets(glyphs, rate), [glyphs, rate])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.lineCap = 'butt'
    ctxRef.current = ctx
  }, [])

  // The survival rate is not asserted. It is a dial the room sets.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const step = e.shiftKey ? 0.05 : 0.01
      if (e.key === '[' || e.key === '{') {
        e.preventDefault()
        setRate((r) => clamp(r - step, RATE_MIN, RATE_MAX))
      } else if (e.key === ']' || e.key === '}') {
        e.preventDefault()
        setRate((r) => clamp(r + step, RATE_MIN, RATE_MAX))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.sub-field', { autoAlpha: 0, duration: 1.6, ease: 'power2.out' })
      gsap.from('.sub-kicker', { autoAlpha: 0, duration: 1, delay: 0.6 })
      gsap.from('.sub-overlay', { autoAlpha: 0, y: 14, duration: 1.3, delay: 1.2, ease: 'power2.out' })
      gsap.from('.sub-rail', { autoAlpha: 0, x: 18, duration: 1.2, delay: 1.9, ease: 'power2.out' })
      gsap.from('.sub-question', { autoAlpha: 0, y: 16, duration: 1.4, delay: 3.4, ease: 'power2.out' })
    }, rootRef)
    return () => ctx.revert()
  }, [])

  useUnplugFrame((u, t) => {
    const ctx = ctxRef.current
    if (!ctx) return
    ctx.clearRect(0, 0, W, H)

    const travel = smoothstep(0.3, 0.94, u)
    const read = smoothstep(0.06, 0.86, u)
    const breath = 1 - travel

    for (let i = 0; i < glyphs.length; i++) {
      const g = glyphs[i]!
      const survives = g.rank < rate

      let gx = g.x
      let gy = g.y
      let base = g.alpha
      let sw = g.sw
      let evap = 0

      if (survives) {
        gx = lerp(g.x, targets.tx[i]!, travel)
        gy = lerp(g.y, targets.ty[i]!, travel)
        base = lerp(g.alpha, 1, smoothstep(0.1, 0.7, u))
        sw = lerp(g.sw, 2, travel)
      } else {
        evap = clamp((u - g.delay) / 0.4, 0, 1)
        if (evap >= 1) continue
      }

      // the faint per-glyph hum, only while the field is still whole
      base *= 1 - 0.12 * breath * (0.5 + 0.5 * Math.sin(t * 0.55 + g.phase))

      ctx.lineWidth = sw
      let bucket = -1
      ctx.beginPath()

      for (let li = 0; li < g.lines.length; li++) {
        const ln = g.lines[li]!
        let a = base
        let dy = 0
        if (!survives) {
          // hairlines peel off one at a time and drift upward as they fade
          const lp = clamp((u - g.delay - li * 0.012) / 0.38, 0, 1)
          if (lp >= 1) continue
          a = base * (1 - lp) * (1 - 0.2 * evap)
          dy = -g.rise * (0.55 + li * 0.07) * lp * lp
        }
        if (a <= 0.03) continue
        if (bucket < 0) bucket = a
        else if (Math.abs(a - bucket) > 0.1) {
          ctx.strokeStyle = inkAlpha(bucket)
          ctx.stroke()
          ctx.beginPath()
          bucket = a
        }
        const y = gy + ln.dy + dy
        ctx.moveTo(gx, y)
        ctx.lineTo(gx + ln.w, y)
      }
      if (bucket >= 0) {
        ctx.strokeStyle = inkAlpha(bucket)
        ctx.stroke()
      }

      const markAlpha = base * (1 - evap) * 0.9
      if (markAlpha > 0.05 && g.mark.kind !== 'none') {
        const m = g.mark
        const drift = survives ? 0 : -g.rise * 0.5 * evap * evap
        if (m.kind === 'dot') {
          ctx.beginPath()
          ctx.strokeStyle = inkAlpha(markAlpha)
          ctx.arc(gx + m.x, gy + m.y + drift, m.r, 0, Math.PI * 2)
          ctx.stroke()
        } else if (m.kind === 'rule') {
          ctx.beginPath()
          ctx.strokeStyle = inkAlpha(markAlpha)
          ctx.moveTo(gx + m.x, gy + m.y + drift)
          ctx.lineTo(gx + m.x + m.w, gy + m.y + drift - 8)
          ctx.stroke()
        } else {
          ctx.fillStyle = inkAlpha(markAlpha * 0.55)
          ctx.fillRect(gx + m.x, gy + m.y + drift, m.w, m.h)
        }
      }
    }

    const pct = lerp(100, rate * 100, read)
    if (pctRef.current) pctRef.current.textContent = `${Math.round(pct)}%`
    if (countRef.current) {
      countRef.current.textContent = `${Math.round(lerp(COUNT, targets.count, read))} / ${COUNT}`
    }
    if (needleRef.current) {
      // the needle never quite settles: the number is disputed, not measured
      const wobble = Math.sin(t * 1.7) * 0.7 + Math.sin(t * 0.63 + 1.1) * 0.45
      needleRef.current.setAttribute(
        'transform',
        `rotate(${(rateToDeg(rate) + wobble).toFixed(2)} ${DIAL.cx} ${DIAL.cy})`,
      )
    }
  })

  return (
    <div ref={rootRef} className="layer" style={{ position: 'absolute', inset: 0 }}>
      <canvas
        ref={canvasRef}
        className="layer layer-field sub-field"
        style={{ width: W, height: H }}
      />

      <div className="layer layer-type">
        <div
          className="sub-kicker"
          style={{
            position: 'absolute',
            left: FIELD.x,
            top: 172,
            fontSize: 14,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            color: rgba(INK, 0.5),
          }}
        >
          One year of output · 400 artifacts
        </div>

        <div
          className="serif sub-overlay"
          style={{
            position: 'absolute',
            left: FIELD.x,
            top: 74,
            width: 1300,
            fontSize: 40,
            lineHeight: 1.16,
            fontWeight: 400,
          }}
        >
          What share of this year’s output could you still make without the machine?
        </div>

        <div
          className="sub-rail"
          style={{ position: 'absolute', left: 1476, top: 152, width: 364, textAlign: 'right' }}
        >
          <div
            className="serif tabular"
            style={{ fontSize: 128, lineHeight: 0.92, letterSpacing: '-0.02em' }}
          >
            <span ref={pctRef}>100%</span>
          </div>
          <div
            style={{
              marginTop: 10,
              fontSize: 15,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: rgba(INK, 0.62),
            }}
          >
            survives the subtraction
          </div>
          <div
            style={{
              display: 'flex',
              gap: 10,
              justifyContent: 'flex-end',
              alignItems: 'baseline',
              marginTop: 4,
            }}
          >
            <span style={{ fontSize: 15, color: rgba(INK, 0.62) }}>unassisted capability</span>
            <span className="sc" style={{ fontSize: 15, color: rgba(INK, 0.62) }}>
              无辅助能力
            </span>
          </div>
          <div
            className="tabular"
            style={{ marginTop: 18, fontSize: 22, color: rgba(INK, 0.78) }}
          >
            <span ref={countRef}>{`${COUNT} / ${COUNT}`}</span>
            <span style={{ fontSize: 15, color: rgba(INK, 0.55) }}> artifacts remain</span>
          </div>

          <svg
            width={300}
            height={172}
            viewBox="0 0 300 172"
            style={{ display: 'block', marginTop: 26, marginLeft: 'auto', overflow: 'visible' }}
            aria-hidden="true"
          >
            <path
              d={arcPath(-DIAL.span, DIAL.span)}
              fill="none"
              stroke={rgba(INK, 0.28)}
              strokeWidth={1.5}
            />
            {/* the band the room actually argues inside */}
            <path
              d={arcPath(rateToDeg(SHOUTED[0]!), rateToDeg(SHOUTED[1]!))}
              fill="none"
              stroke={rgba(INK, 0.12)}
              strokeWidth={17}
            />
            {[0.05, 0.2, 0.4, 0.6].map((v) => {
              const deg = rateToDeg(v)
              const a = polar(deg)
              const rad = ((deg - 90) * Math.PI) / 180
              const inner = {
                x: DIAL.cx + (DIAL.r - 13) * Math.cos(rad),
                y: DIAL.cy + (DIAL.r - 13) * Math.sin(rad),
              }
              const label = {
                x: DIAL.cx + (DIAL.r + 18) * Math.cos(rad),
                y: DIAL.cy + (DIAL.r + 18) * Math.sin(rad),
              }
              return (
                <g key={v}>
                  <line
                    x1={inner.x}
                    y1={inner.y}
                    x2={a.x}
                    y2={a.y}
                    stroke={rgba(INK, 0.42)}
                    strokeWidth={1.5}
                  />
                  <text
                    x={label.x}
                    y={label.y}
                    fill={rgba(INK, 0.5)}
                    fontSize={14}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="tabular"
                  >
                    {Math.round(v * 100)}
                  </text>
                </g>
              )
            })}
            {SHOUTED.map((v) => {
              const deg = rateToDeg(v)
              const rad = ((deg - 90) * Math.PI) / 180
              const from = {
                x: DIAL.cx + (DIAL.r - 34) * Math.cos(rad),
                y: DIAL.cy + (DIAL.r - 34) * Math.sin(rad),
              }
              const to = {
                x: DIAL.cx + (DIAL.r + 2) * Math.cos(rad),
                y: DIAL.cy + (DIAL.r + 2) * Math.sin(rad),
              }
              return (
                <line
                  key={v}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={rgba(INK, 0.34)}
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                />
              )
            })}
            <g ref={needleRef}>
              <line
                x1={DIAL.cx}
                y1={DIAL.cy}
                x2={DIAL.cx}
                y2={DIAL.cy - DIAL.r + 8}
                stroke={rgba(INK, 0.92)}
                strokeWidth={2}
              />
            </g>
            <circle cx={DIAL.cx} cy={DIAL.cy} r={4} fill={rgba(INK, 0.92)} />
            <text
              x={DIAL.cx}
              y={DIAL.cy + 26}
              fontSize={13}
              letterSpacing="0.14em"
              textAnchor="middle"
              fill={rgba(INK, 0.5)}
            >
              DISPUTED · [ / ]
            </text>
            <text
              x={DIAL.cx}
              y={DIAL.cy + 46}
              fontSize={14}
              textAnchor="middle"
              fill={rgba(INK, 0.5)}
              className="sc"
            >
              分歧
            </text>
          </svg>
        </div>

        <div
          className="serif sub-question"
          style={{
            position: 'absolute',
            left: FIELD.x,
            top: 938,
            width: 1240,
            fontSize: 27,
            lineHeight: 1.3,
            fontStyle: 'italic',
            color: rgba(INK, 0.66),
          }}
        >
          {copy.question}
        </div>

        <div
          style={{
            position: 'absolute',
            left: 1476,
            top: 950,
            width: 364,
            textAlign: 'right',
            fontSize: 14,
            lineHeight: 1.4,
            color: rgba(INK, 0.44),
            opacity: 'calc(0.35 + var(--u) * 0.65)',
          }}
        >
          Measured output and unassisted capability are different quantities. We stopped measuring
          the second one.
        </div>
      </div>
    </div>
  )
}
