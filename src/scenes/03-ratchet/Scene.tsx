import { useEffect, useMemo, useRef } from 'react'
import gsap from 'gsap'
import { useUnplugFrame } from '@/engine/hooks'
import { FJORD, INK, rgba } from '@/lib/color'
import { clamp, lerp } from '@/lib/math'
import { mulberry32 } from '@/lib/rng'

const W = 1920
const H = 1080

const WHEEL = { cx: 596, cy: 566, rOut: 208, rIn: 166, teeth: 24 }
const STEPS = 12
const STEP_DEG = 360 / WHEEL.teeth
const PAWL_PIVOT = { x: 826, y: 306 }
/** a tapered arm from the pivot to a hook engaging the tooth at -60° */
const PAWL_ARM = (() => {
  const tip = {
    x: WHEEL.cx + Math.cos(-Math.PI / 3) * (WHEEL.rOut - 4),
    y: WHEEL.cy + Math.sin(-Math.PI / 3) * (WHEEL.rOut - 4),
  }
  const dx = tip.x - PAWL_PIVOT.x
  const dy = tip.y - PAWL_PIVOT.y
  const l = Math.hypot(dx, dy)
  const nx = -dy / l
  const ny = dx / l
  const f = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`
  return [
    `M${f(PAWL_PIVOT.x + nx * 10, PAWL_PIVOT.y + ny * 10)}`,
    `L${f(tip.x + nx * 4, tip.y + ny * 4)}`,
    `L${f(tip.x - nx * 6 - (dx / l) * 4, tip.y - ny * 6 - (dy / l) * 4)}`,
    `L${f(PAWL_PIVOT.x - nx * 10, PAWL_PIVOT.y - ny * 10)}`,
    'Z',
  ].join('')
})()

const BUNDLE = { x0: 1086, x1: 1806, baseY: 812, count: 144, buckets: 8 }

/** Each externalisation of knowledge is a tooth. It clicks forward. It never goes back. */
const LAYERS = [
  'writing',
  'tables',
  'logarithms',
  'the slide rule',
  'the calculator',
  'the spreadsheet',
  'the compiler',
  'search',
  'translation',
  'autocomplete',
  'synthesis',
  'judgment',
]

type Fibre = { x: number; len: number }

function buildTeeth() {
  let d = ''
  for (let k = 0; k < WHEEL.teeth; k++) {
    const a0 = (k / WHEEL.teeth) * Math.PI * 2
    const a1 = ((k + 1) / WHEEL.teeth) * Math.PI * 2
    const ix = Math.cos(a0) * WHEEL.rIn
    const iy = Math.sin(a0) * WHEEL.rIn
    const ox = Math.cos(a0) * WHEEL.rOut
    const oy = Math.sin(a0) * WHEEL.rOut
    const nx = Math.cos(a1) * WHEEL.rIn
    const ny = Math.sin(a1) * WHEEL.rIn
    d += `M${ix.toFixed(1)} ${iy.toFixed(1)}L${ox.toFixed(1)} ${oy.toFixed(1)}L${nx.toFixed(1)} ${ny.toFixed(1)}`
  }
  return d
}

function buildSpokes() {
  let d = ''
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.26
    d += `M${(Math.cos(a) * 34).toFixed(1)} ${(Math.sin(a) * 34).toFixed(1)}L${(Math.cos(a) * WHEEL.rIn).toFixed(1)} ${(Math.sin(a) * WHEEL.rIn).toFixed(1)}`
  }
  return d
}

function buildBundle(): Fibre[][] {
  const rnd = mulberry32(0x22352d)
  const pitch = (BUNDLE.x1 - BUNDLE.x0) / (BUNDLE.count - 1)
  const buckets: Fibre[][] = Array.from({ length: BUNDLE.buckets }, () => [])
  for (let i = 0; i < BUNDLE.count; i++) {
    const frac = i / (BUNDLE.count - 1)
    const len = 250 + 128 * Math.sin(Math.PI * frac) + rnd() * 24
    buckets[i % BUNDLE.buckets]!.push({ x: BUNDLE.x0 + i * pitch, len })
  }
  return buckets
}

export default function Scene() {
  const rootRef = useRef<HTMLDivElement>(null)
  const wheelRef = useRef<SVGGElement>(null)
  const pawlRef = useRef<SVGGElement>(null)
  const bucketRefs = useRef<(SVGGElement | null)[]>([])
  const rowRefs = useRef<(HTMLDivElement | null)[]>([])
  const teethReadRef = useRef<HTMLSpanElement>(null)
  const fibreReadRef = useRef<HTMLSpanElement>(null)
  const noRatchetRef = useRef<HTMLDivElement>(null)

  const teeth = useMemo(buildTeeth, [])
  const spokes = useMemo(buildSpokes, [])
  const bundle = useMemo(buildBundle, [])

  const drive = useRef({ tooth: 0 })
  const pawl = useRef({ kick: 0 })
  const relax = useRef(0)
  const lastTooth = useRef(0)

  useEffect(() => {
    const ctx = gsap.context(() => {
      // the timeline autoplays slowly: one externalisation every four seconds
      gsap.to(drive.current, {
        tooth: STEPS,
        duration: 48,
        ease: `steps(${STEPS})`,
      })
      gsap.from('.rat-wheel', { autoAlpha: 0, duration: 1.3, ease: 'power2.out' })
      gsap.from('.rat-bundle', { autoAlpha: 0, duration: 1.3, delay: 0.35, ease: 'power2.out' })
      gsap.from('.rat-ledger', { autoAlpha: 0, x: -14, duration: 1.1, delay: 0.9, ease: 'power2.out' })
      gsap.from('.rat-caption', { autoAlpha: 0, y: 14, duration: 1.2, delay: 1.6, ease: 'power2.out' })
    }, rootRef)
    return () => ctx.revert()
  }, [])

  useUnplugFrame((u, _t, dt) => {
    const tooth = drive.current.tooth

    if (tooth > lastTooth.current + 0.001) {
      lastTooth.current = tooth
      gsap.to(pawl.current, {
        kick: 1,
        duration: 0.08,
        ease: 'power2.out',
        yoyo: true,
        repeat: 1,
        overwrite: true,
      })
    }

    wheelRef.current?.setAttribute(
      'transform',
      `translate(${WHEEL.cx} ${WHEEL.cy}) rotate(${(tooth * STEP_DEG).toFixed(2)})`,
    )
    pawlRef.current?.setAttribute(
      'transform',
      `rotate(${(-9 * pawl.current.kick).toFixed(2)} ${PAWL_PIVOT.x} ${PAWL_PIVOT.y})`,
    )

    // the same input that advances the ratchet relaxes the fibres; unplugging
    // recovers a little of it, and no more
    const target = (tooth / STEPS) * (1 - 0.18 * u)
    relax.current += (target - relax.current) * Math.min(1, dt * 2.4)
    const r = relax.current

    for (let k = 0; k < BUNDLE.buckets; k++) {
      const g = bucketRefs.current[k]
      if (!g) continue
      const rate = 0.55 + k * 0.06
      const rl = clamp(r * rate, 0, 1)
      g.setAttribute(
        'transform',
        `translate(0 ${BUNDLE.baseY}) scale(1 ${(1 - 0.45 * rl).toFixed(4)})`,
      )
      g.setAttribute('stroke-opacity', lerp(0.86, 0.3, rl).toFixed(3))
      g.setAttribute('stroke-width', lerp(2, 1.5, rl).toFixed(2))
    }

    for (let i = 0; i < LAYERS.length; i++) {
      const row = rowRefs.current[i]
      if (!row) continue
      const active = clamp(tooth - i, 0, 1)
      const past = i + 1 < tooth ? 1 : 0
      row.style.opacity = String(past ? 0.42 : lerp(0.16, 1, active))
    }

    if (noRatchetRef.current) {
      noRatchetRef.current.style.opacity = clamp(tooth - 10.4, 0, 1).toFixed(3)
    }
    if (teethReadRef.current) {
      teethReadRef.current.textContent = `${Math.floor(tooth)} / ${STEPS}`
    }
    if (fibreReadRef.current) {
      fibreReadRef.current.textContent = `${Math.round((1 - 0.45 * r * 0.76) * 100)}%`
    }
  })

  return (
    <div ref={rootRef} className="layer" style={{ position: 'absolute', inset: 0 }}>
      <svg
        className="layer layer-structure"
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        aria-hidden="true"
      >
        <line x1={960} y1={186} x2={960} y2={904} stroke={rgba(INK, 0.18)} strokeWidth={1.5} />

        {/* left — the ratchet: permanent, and that is the good news */}
        <g className="rat-wheel">
          <g ref={wheelRef}>
            <path d={teeth} fill="none" stroke={rgba(FJORD, 0.9)} strokeWidth={2} />
            <circle r={WHEEL.rIn} fill="none" stroke={rgba(FJORD, 0.55)} strokeWidth={1.5} />
            <path d={spokes} fill="none" stroke={rgba(FJORD, 0.4)} strokeWidth={1.5} />
            <circle r={30} fill="none" stroke={rgba(FJORD, 0.8)} strokeWidth={2} />
          </g>
          <g ref={pawlRef}>
            <path
              d={PAWL_ARM}
              fill={rgba(INK, 0.1)}
              stroke={rgba(INK, 0.85)}
              strokeWidth={2}
            />
            <circle
              cx={PAWL_PIVOT.x}
              cy={PAWL_PIVOT.y}
              r={8}
              fill="none"
              stroke={rgba(INK, 0.85)}
              strokeWidth={1.5}
            />
          </g>
        </g>

        {/* the drive — the machine's contribution, and the only part that leaves */}
        <g style={{ opacity: 'calc(1 - var(--u))' }}>
          {/* the wheel is advanced from outside; the muscle is on the same input */}
          <path
            d="M842 470 A 250 250 0 0 1 842 662"
            fill="none"
            stroke={rgba(INK, 0.5)}
            strokeWidth={1.5}
            strokeDasharray="7 7"
          />
          <path d="M836 650 L846 668 L826 664 Z" fill={rgba(INK, 0.5)} stroke="none" />
          <path
            d={`M${WHEEL.cx} 250L${WHEEL.cx} 214L1446 214L1446 250`}
            fill="none"
            stroke={rgba(INK, 0.3)}
            strokeWidth={1.5}
            strokeDasharray="3 7"
          />
        </g>

        {/* right — the muscle: it relaxes on the same input */}
        <g className="rat-bundle">
          {bundle.map((fibres, k) => (
            <g
              key={k}
              ref={(el) => {
                bucketRefs.current[k] = el
              }}
              stroke={rgba(INK, 0.86)}
              strokeWidth={2}
            >
              {fibres.map((f) => (
                <line key={f.x} x1={f.x} y1={0} x2={f.x} y2={-f.len} />
              ))}
            </g>
          ))}
          <line
            x1={BUNDLE.x0 - 22}
            y1={BUNDLE.baseY}
            x2={BUNDLE.x1 + 22}
            y2={BUNDLE.baseY}
            stroke={rgba(INK, 0.6)}
            strokeWidth={1.5}
          />
        </g>
      </svg>

      <div className="layer layer-type">
        <div
          style={{
            position: 'absolute',
            left: 861,
            top: 176,
            width: 320,
            textAlign: 'center',
            fontSize: 14,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: rgba(INK, 0.48),
            opacity: 'calc(1 - var(--u))',
          }}
        >
          one input <span className="sc">同一输入</span>
        </div>

        <div className="rat-ledger" style={{ position: 'absolute', left: 96, top: 250, width: 250 }}>
          {LAYERS.map((label, i) => (
            <div
              key={label}
              ref={(el) => {
                rowRefs.current[i] = el
              }}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 10,
                fontSize: 19,
                lineHeight: '31px',
                borderBottom: `1.5px solid ${rgba(INK, 0.1)}`,
              }}
            >
              <span className="tabular" style={{ color: rgba(INK, 0.5) }}>
                {String(i + 1).padStart(2, '0')}
              </span>
              <span style={{ flex: 1 }}>{label}</span>
              {i === LAYERS.length - 1 && <span className="sc">见识</span>}
            </div>
          ))}
        </div>

        <div
          style={{
            position: 'absolute',
            left: 396,
            top: 838,
            fontSize: 15,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: rgba(FJORD, 0.85),
          }}
        >
          ratchet · external <span className="sc">棘轮</span>
        </div>
        <div
          className="tabular"
          style={{ position: 'absolute', left: 396, top: 866, fontSize: 20, color: rgba(INK, 0.7) }}
        >
          <span ref={teethReadRef}>0 / {STEPS}</span>
          <span style={{ fontSize: 15, color: rgba(INK, 0.5) }}> layers offloaded</span>
        </div>

        <div
          style={{
            position: 'absolute',
            left: BUNDLE.x0,
            top: 838,
            fontSize: 15,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: rgba(INK, 0.62),
          }}
        >
          muscle · internal only <span className="sc">肌肉</span>
        </div>
        <div
          className="tabular"
          style={{
            position: 'absolute',
            left: BUNDLE.x0,
            top: 866,
            fontSize: 20,
            color: rgba(INK, 0.7),
          }}
        >
          <span ref={fibreReadRef}>100%</span>
          <span style={{ fontSize: 15, color: rgba(INK, 0.5) }}> fibre length remaining</span>
        </div>

        <div
          ref={noRatchetRef}
          className="serif"
          style={{
            position: 'absolute',
            left: BUNDLE.x0,
            top: 236,
            width: 480,
            fontSize: 26,
            lineHeight: 1.3,
            opacity: 0,
          }}
        >
          The ratchet has reached the judgment layer — and judgment exists only in the muscle.
        </div>

        <div
          className="rat-caption"
          style={{ position: 'absolute', left: 96, top: 930, width: 1400 }}
        >
          <div className="serif" style={{ fontSize: 34, lineHeight: 1.22 }}>
            The calculator analogy is correct — and not reassuring. Judgment has no external ratchet.
          </div>
          <div style={{ marginTop: 8, fontSize: 18, color: rgba(INK, 0.6) }}>
            Every earlier ratchet grabbed a layer below judgment: arithmetic, recall, drafting,
            retrieval. Losing those muscles cost nothing, because the ratchet held them for us.
          </div>
        </div>

        <div
          style={{
            position: 'absolute',
            left: 1512,
            top: 930,
            width: 320,
            fontSize: 15,
            lineHeight: 1.5,
            color: rgba(INK, 0.55),
            opacity: 'calc(0.25 + var(--u) * 0.75)',
          }}
        >
          Unplugged, the wheel does not move back. Nothing is lost — that is the point. The fibres
          are all you have, and they are thinner than when we started.
        </div>
      </div>
    </div>
  )
}
