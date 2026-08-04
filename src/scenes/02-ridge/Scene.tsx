import { useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { useUnplugFrame } from '@/engine/hooks'
import { copy } from '@/data/copy'
import { BONE, CINNABAR, FJORD, INK, rgba } from '@/lib/color'
import { clamp, lerp, smoothstep } from '@/lib/math'
import { mulberry32 } from '@/lib/rng'

const W = 1920
const H = 1080
/** valley floor: everything below this is plate margin */
const FLOOR = 1000
const SAMPLES = 145
/** where the cornice is measured — past the rock edge, over nothing */
const MEASURE_T = 0.755
const MEASURE_I = Math.round(MEASURE_T * (SAMPLES - 1))
const REHEARSAL_MAX = 8
const LIFT_PER_REHEARSAL = 22

type Profiles = {
  xs: Float32Array
  rock: Float32Array
  snow: Float32Array
  /** per-sample melt lag so the snow does not go off like a curtain */
  lag: Float32Array
  /** rehearsal bump weights: [rehearsal][sample] */
  bumps: Float32Array[]
  rehearsalX: number[]
}

function buildProfiles(): Profiles {
  const rnd = mulberry32(0x1f3a44)
  const xs = new Float32Array(SAMPLES)
  const rock = new Float32Array(SAMPLES)
  const snow = new Float32Array(SAMPLES)
  const lag = new Float32Array(SAMPLES)
  const grit = Array.from({ length: SAMPLES }, () => rnd() * 2 - 1)
  const rehearsalT = Array.from({ length: REHEARSAL_MAX }, (_, k) => 0.1 + k * 0.105 + rnd() * 0.02)

  for (let i = 0; i < SAMPLES; i++) {
    const t = i / (SAMPLES - 1)
    xs[i] = t * W

    // rock — owned capability. A crest, then an edge that falls away.
    let r = 760
    r -= 300 * Math.exp(-((t - 0.46) ** 2) / (2 * 0.16 ** 2))
    r += 200 * smoothstep(0.56, 0.7, t)
    r -= 70 * smoothstep(0.84, 1, t)
    r += 11 * Math.sin(t * 23.1 + 0.7) + 6 * Math.sin(t * 41.3 + 2.1) + 3.5 * grit[i]!
    rock[i] = r

    // snow — measured output. One continuous surface, wind-loaded from the left,
    // carried straight past the edge of the rock.
    let s = 770
    s -= 330 * Math.exp(-((t - 0.52) ** 2) / (2 * 0.215 ** 2))
    s -= 20 * t
    s += 120 * smoothstep(0.88, 1, t)
    s += 5 * Math.sin(t * 17.7 + 1.9) + 2.5 * grit[i]!
    snow[i] = Math.min(s, r - 14)

    lag[i] = 0.06 + 0.1 * (0.5 + 0.5 * Math.sin(t * 9.3 + 1.4)) + 0.04 * (grit[i]! * 0.5 + 0.5)
  }

  const bumps = rehearsalT.map((tk) => {
    const col = new Float32Array(SAMPLES)
    for (let i = 0; i < SAMPLES; i++) {
      const t = i / (SAMPLES - 1)
      col[i] = Math.exp(-((t - tk) ** 2) / (2 * 0.05 ** 2))
    }
    return col
  })

  return { xs, rock, snow, lag, bumps, rehearsalX: rehearsalT.map((t) => t * W) }
}

function polyline(xs: Float32Array, ys: Float32Array, reverse = false, start: 'M' | 'L' = 'M') {
  let d = ''
  for (let k = 0; k < SAMPLES; k++) {
    const i = reverse ? SAMPLES - 1 - k : k
    d += `${k === 0 ? start : 'L'}${xs[i]!.toFixed(1)} ${ys[i]!.toFixed(1)}`
  }
  return d
}

export default function Scene() {
  const rootRef = useRef<HTMLDivElement>(null)
  const rockRef = useRef<SVGPathElement>(null)
  const rockBodyRef = useRef<SVGPathElement>(null)
  const snowRef = useRef<SVGPathElement>(null)
  const intervalRef = useRef<SVGPathElement>(null)
  const braceRef = useRef<SVGGElement>(null)
  const braceLineRef = useRef<SVGLineElement>(null)
  const braceTopRef = useRef<SVGLineElement>(null)
  const braceBotRef = useRef<SVGLineElement>(null)
  const braceLabelRef = useRef<SVGGElement>(null)
  const sealRefs = useRef<(SVGGElement | null)[]>([])
  const shareRef = useRef<HTMLSpanElement>(null)
  const rehearsalRef = useRef<HTMLSpanElement>(null)

  const p = useMemo(buildProfiles, [])
  const [rehearsals, setRehearsals] = useState(0)
  const drive = useRef({ reh: 0 })
  // scratch arrays, reused every frame
  const live = useMemo(
    () => ({ rock: new Float32Array(SAMPLES), snow: new Float32Array(SAMPLES) }),
    [],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key !== 'r' && e.key !== 'R') return
      e.preventDefault()
      setRehearsals((n) => Math.min(REHEARSAL_MAX, n + 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    gsap.to(drive.current, { reh: rehearsals, duration: 1.1, ease: 'power2.out' })
    if (rehearsalRef.current) rehearsalRef.current.textContent = String(rehearsals)
  }, [rehearsals])

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.ridge-plate', { autoAlpha: 0, duration: 1.4, ease: 'power2.out' })
      gsap.from('.ridge-lede', { autoAlpha: 0, y: 16, duration: 1.2, delay: 0.5, ease: 'power2.out' })
      gsap.from('.ridge-skavl', { autoAlpha: 0, y: 14, duration: 1.2, delay: 1.5, ease: 'power2.out' })
      gsap.from('.ridge-rail', { autoAlpha: 0, x: 16, duration: 1.1, delay: 2.2, ease: 'power2.out' })
    }, rootRef)
    return () => ctx.revert()
  }, [])

  useUnplugFrame((u) => {
    const reh = drive.current.reh
    let intervalSum = 0
    let heightSum = 0

    for (let i = 0; i < SAMPLES; i++) {
      let lift = 0
      for (let k = 0; k < REHEARSAL_MAX; k++) {
        const w = clamp(reh - k, 0, 1)
        if (w <= 0) break
        lift += LIFT_PER_REHEARSAL * w * p.bumps[k]![i]!
      }
      const rock = p.rock[i]! - lift
      const snow = Math.min(p.snow[i]!, rock)
      // unplugged, the snow melts back onto the rock: measured output collapses
      // to what is actually owned. At u = 1 the two lines are one line.
      const lagI = p.lag[i]!
      const melt = clamp((u - lagI) / (1 - lagI), 0, 1)
      live.rock[i] = rock
      live.snow[i] = lerp(snow, rock, melt)
      intervalSum += rock - live.snow[i]!
      heightSum += FLOOR - live.snow[i]!
    }

    const rockD = polyline(p.xs, live.rock)
    const snowD = polyline(p.xs, live.snow)
    rockRef.current?.setAttribute('d', rockD)
    snowRef.current?.setAttribute('d', snowD)
    rockBodyRef.current?.setAttribute('d', `${rockD}L${W} ${FLOOR}L0 ${FLOOR}Z`)
    intervalRef.current?.setAttribute('d', `${snowD}${polyline(p.xs, live.rock, true, 'L')}Z`)

    const snowY = live.snow[MEASURE_I]!
    const rockY = live.rock[MEASURE_I]!
    const x = p.xs[MEASURE_I]!
    braceLineRef.current?.setAttribute('y1', snowY.toFixed(1))
    braceLineRef.current?.setAttribute('y2', rockY.toFixed(1))
    braceTopRef.current?.setAttribute('y1', snowY.toFixed(1))
    braceTopRef.current?.setAttribute('y2', snowY.toFixed(1))
    braceBotRef.current?.setAttribute('y1', rockY.toFixed(1))
    braceBotRef.current?.setAttribute('y2', rockY.toFixed(1))
    braceLabelRef.current?.setAttribute(
      'transform',
      `translate(${(x + 26).toFixed(1)} ${((snowY + rockY) / 2).toFixed(1)})`,
    )
    braceRef.current?.setAttribute('opacity', (0.25 + 0.75 * (1 - u)).toFixed(3))

    for (let k = 0; k < REHEARSAL_MAX; k++) {
      const g = sealRefs.current[k]
      if (!g) continue
      const w = clamp(reh - k, 0, 1)
      g.setAttribute('opacity', w.toFixed(3))
      if (w <= 0) continue
      const i = Math.round((p.rehearsalX[k]! / W) * (SAMPLES - 1))
      g.setAttribute(
        'transform',
        `translate(${p.rehearsalX[k]!.toFixed(1)} ${live.rock[i]!.toFixed(1)})`,
      )
    }

    if (shareRef.current) {
      const share = heightSum > 0 ? (intervalSum / heightSum) * 100 : 0
      shareRef.current.textContent = `${Math.round(share)}%`
    }
  })

  return (
    <div ref={rootRef} className="layer" style={{ position: 'absolute', inset: 0 }}>
      <svg
        className="layer layer-structure ridge-plate"
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        aria-hidden="true"
      >
        <defs>
          <pattern id="ridge-hatch" width="14" height="14" patternUnits="userSpaceOnUse">
            <path d="M-2 12 L12 -2 M2 16 L16 2" stroke={rgba(INK, 0.2)} strokeWidth={1.5} />
          </pattern>
        </defs>

        {/* the interval: snow above, rock below, nothing in between */}
        <path ref={intervalRef} d="" fill="url(#ridge-hatch)" stroke="none" />
        <path ref={rockBodyRef} d="" fill={rgba(FJORD, 0.12)} stroke="none" />
        <path ref={rockRef} d="" fill="none" stroke={rgba(FJORD, 0.95)} strokeWidth={2.5} />
        <path ref={snowRef} d="" fill="none" stroke={rgba(INK, 0.72)} strokeWidth={1.5} />

        <g ref={braceRef}>
          <line
            ref={braceLineRef}
            x1={p.xs[MEASURE_I]}
            x2={p.xs[MEASURE_I]}
            y1={0}
            y2={0}
            stroke={rgba(INK, 0.7)}
            strokeWidth={1.5}
          />
          <line
            ref={braceTopRef}
            x1={p.xs[MEASURE_I]! - 16}
            x2={p.xs[MEASURE_I]! + 16}
            y1={0}
            y2={0}
            stroke={rgba(INK, 0.7)}
            strokeWidth={1.5}
          />
          <line
            ref={braceBotRef}
            x1={p.xs[MEASURE_I]! - 16}
            x2={p.xs[MEASURE_I]! + 16}
            y1={0}
            y2={0}
            stroke={rgba(INK, 0.7)}
            strokeWidth={1.5}
          />
          <g ref={braceLabelRef}>
            <rect x={-10} y={-34} width={204} height={98} fill={rgba(BONE, 0.9)} stroke="none" />
            <text x={0} y={-6} fontSize={26} fill={rgba(INK, 0.9)} className="serif">
              the interval
            </text>
            <text x={0} y={26} fontSize={26} fill={rgba(INK, 0.9)} className="sc">
              缝隙
            </text>
            <text x={0} y={52} fontSize={15} letterSpacing="0.12em" fill={rgba(INK, 0.5)}>
              UNSUPPORTED LOAD
            </text>
          </g>
        </g>

        {/* rehearsal converts snow into rock; each conversion carries a seal */}
        {Array.from({ length: REHEARSAL_MAX }, (_, k) => (
          <g
            key={k}
            ref={(el) => {
              sealRefs.current[k] = el
            }}
            opacity={0}
          >
            <rect
              x={-9}
              y={-22}
              width={18}
              height={18}
              fill="none"
              stroke={rgba(CINNABAR, 0.95)}
              strokeWidth={1.5}
            />
            <line
              x1={0}
              y1={-4}
              x2={0}
              y2={6}
              stroke={rgba(CINNABAR, 0.95)}
              strokeWidth={1.5}
            />
          </g>
        ))}
      </svg>

      <div className="layer layer-type">
        <div
          className="serif ridge-lede"
          style={{ position: 'absolute', left: 140, top: 96, width: 1060, fontSize: 44, lineHeight: 1.16 }}
        >
          The snow line is what they produce. The rock line is what they own.
        </div>

        <div
          className="ridge-skavl"
          style={{
            position: 'absolute',
            left: 140,
            top: 226,
            width: 620,
            fontSize: 21,
            lineHeight: 1.5,
            color: rgba(INK, 0.72),
          }}
        >
          A <em>skavl</em> is a wind-loaded cornice: snow carried past the edge of the rock. A
          continuous, walkable surface, indistinguishable from ground — right up until it isn’t.
        </div>

        <div
          className="serif ridge-skavl"
          style={{
            position: 'absolute',
            left: 140,
            top: 356,
            width: 640,
            fontSize: 25,
            lineHeight: 1.32,
            fontStyle: 'italic',
          }}
        >
          {copy.thesis}
        </div>

        <div
          className="ridge-rail"
          style={{ position: 'absolute', left: 1500, top: 176, width: 320, textAlign: 'right' }}
        >
          <div className="serif tabular" style={{ fontSize: 118, lineHeight: 0.9 }}>
            <span ref={shareRef}>0%</span>
          </div>
          <div style={{ marginTop: 8, fontSize: 15, color: rgba(INK, 0.6), lineHeight: 1.45 }}>
            of the measured line is snow
          </div>
          <div className="sc" style={{ fontSize: 15, color: rgba(INK, 0.6) }}>
            缝隙占比
          </div>
          <div
            style={{
              marginTop: 30,
              fontSize: 14,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: rgba(INK, 0.52),
              lineHeight: 1.6,
            }}
          >
            Tap R to rehearse
            <br />
            rehearsals <span className="tabular" ref={rehearsalRef}>0</span> / {REHEARSAL_MAX}
          </div>
          <div style={{ marginTop: 10, fontSize: 14, color: rgba(INK, 0.5), lineHeight: 1.5 }}>
            Rehearsal converts snow into rock. Sealed, and permanent.
          </div>
        </div>

        <div
          style={{
            position: 'absolute',
            left: 1180,
            top: 392,
            fontSize: 15,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: rgba(INK, 0.55),
          }}
        >
          snow · measured output <span className="sc">产出</span>
        </div>
        <div
          style={{
            position: 'absolute',
            left: 140,
            top: 812,
            fontSize: 15,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: rgba(FJORD, 0.85),
          }}
        >
          rock · owned capability <span className="sc">本事</span>
        </div>

        <div
          className="serif"
          style={{
            position: 'absolute',
            left: 140,
            top: 928,
            width: 1100,
            fontSize: 24,
            lineHeight: 1.35,
            fontStyle: 'italic',
            color: rgba(INK, 0.62),
            opacity: 'calc(0.3 + var(--u) * 0.7)',
          }}
        >
          Unplugged, the snow melts back onto the rock. What is left is the line you can stand on.
        </div>
      </div>
    </div>
  )
}
