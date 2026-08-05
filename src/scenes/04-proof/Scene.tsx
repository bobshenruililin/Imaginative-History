import { useEffect, useMemo, useRef } from 'react'
import gsap from 'gsap'
import { FJORD, INK, rgba } from '@/lib/color'
import { mulberry32 } from '@/lib/rng'
import { MathTex } from '@/chrome/MathTex'
import { evidence } from '@/data/evidence'

const PANEL = { w: 680, h: 640 }
const PAD = 34
const LEFT_X = 200
const RIGHT_X = 1040

type Pt = { x: number; y: number }
type Kind = 'given' | 'search' | 'result'
type El =
  | { t: 'line'; a: Pt; b: Pt; kind: Kind }
  | { t: 'circle'; c: Pt; r: number; kind: Kind }
  | { t: 'arc'; a: Pt; b: Pt; r: number; sweep: 0 | 1; kind: Kind }

const sub = (p: Pt, q: Pt): Pt => ({ x: p.x - q.x, y: p.y - q.y })
const add = (p: Pt, q: Pt): Pt => ({ x: p.x + q.x, y: p.y + q.y })
const mul = (p: Pt, s: number): Pt => ({ x: p.x * s, y: p.y * s })
const mid = (p: Pt, q: Pt): Pt => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })
const mag = (p: Pt) => Math.hypot(p.x, p.y)
const dot = (p: Pt, q: Pt) => p.x * q.x + p.y * q.y

/** Equilateral triangle erected outward on PQ, away from the opposite vertex R. */
function erect(P: Pt, Q: Pt, R: Pt) {
  const d = sub(Q, P)
  const L = mag(d)
  const m = mid(P, Q)
  let n = mul({ x: -d.y, y: d.x }, 1 / L)
  if (dot(n, sub(R, m)) > 0) n = mul(n, -1)
  return {
    P,
    Q,
    L,
    m,
    apex: add(m, mul(n, (L * Math.sqrt(3)) / 2)),
    center: add(m, mul(n, L / (2 * Math.sqrt(3)))),
    circumR: L / Math.sqrt(3),
  }
}

function buildFigure() {
  const rawA: Pt = { x: 0, y: 0 }
  const rawB: Pt = { x: 300, y: 44 }
  const rawC: Pt = { x: 108, y: -238 }
  const raw = [erect(rawA, rawB, rawC), erect(rawB, rawC, rawA), erect(rawC, rawA, rawB)]

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  const touch = (p: Pt, pad = 0) => {
    minX = Math.min(minX, p.x - pad)
    maxX = Math.max(maxX, p.x + pad)
    minY = Math.min(minY, p.y - pad)
    maxY = Math.max(maxY, p.y + pad)
  }
  for (const p of [rawA, rawB, rawC]) touch(p)
  for (const e of raw) {
    touch(e.apex)
    touch(e.center, e.circumR)
  }

  const scale = Math.min((PANEL.w - 2 * PAD) / (maxX - minX), (PANEL.h - 2 * PAD) / (maxY - minY))
  const ox = (PANEL.w - (maxX - minX) * scale) / 2 - minX * scale
  const oy = (PANEL.h - (maxY - minY) * scale) / 2 - minY * scale
  const T = (p: Pt): Pt => ({ x: ox + p.x * scale, y: oy + p.y * scale })

  const A = T(rawA)
  const B = T(rawB)
  const C = T(rawC)
  const sides = [erect(A, B, C), erect(B, C, A), erect(C, A, B)]
  return { A, B, C, sides }
}

const FIG = buildFigure()

/** The 45 strokes a search would try: every rotation, circle, median and candidate line. */
function machineElements(): El[] {
  const { A, B, C, sides } = FIG
  const els: El[] = []
  const verts = [A, B, C]

  for (const [a, b] of [
    [A, B],
    [B, C],
    [C, A],
  ] as [Pt, Pt][]) {
    els.push({ t: 'line', a, b, kind: 'given' })
  }
  for (const e of sides) {
    els.push({ t: 'line', a: e.P, b: e.apex, kind: 'search' })
    els.push({ t: 'line', a: e.Q, b: e.apex, kind: 'search' })
  }
  for (const e of sides) {
    // the 60° rotation that produced the apex, drawn as the search would draw it
    const u = sub(e.Q, e.P)
    const v = sub(e.apex, e.P)
    const cross = u.x * v.y - u.y * v.x
    els.push({ t: 'arc', a: e.Q, b: e.apex, r: e.L, sweep: cross > 0 ? 1 : 0, kind: 'search' })
  }
  for (const e of sides) els.push({ t: 'circle', c: e.center, r: e.circumR, kind: 'search' })
  for (const e of sides) els.push({ t: 'circle', c: e.m, r: 3.5, kind: 'search' })
  for (const e of sides) {
    els.push({ t: 'line', a: e.P, b: mid(e.Q, e.apex), kind: 'search' })
    els.push({ t: 'line', a: e.Q, b: mid(e.P, e.apex), kind: 'search' })
    els.push({ t: 'line', a: e.apex, b: e.m, kind: 'search' })
  }
  for (const e of sides) {
    els.push({ t: 'line', a: e.center, b: e.P, kind: 'search' })
    els.push({ t: 'line', a: e.center, b: e.Q, kind: 'search' })
  }
  for (let i = 0; i < 3; i++) {
    els.push({ t: 'line', a: verts[i]!, b: sides[(i + 1) % 3]!.apex, kind: 'search' })
  }
  for (let i = 0; i < 3; i++) {
    els.push({ t: 'line', a: verts[i]!, b: sides[(i + 1) % 3]!.center, kind: 'search' })
  }
  for (let i = 0; i < 3; i++) {
    els.push({ t: 'line', a: sides[i]!.center, b: sides[(i + 1) % 3]!.center, kind: 'result' })
  }
  for (const e of sides) els.push({ t: 'circle', c: e.center, r: 4.5, kind: 'result' })

  return els
}

/** The given figure, for the human panel: the same starting position, nothing more. */
function givenElements(): El[] {
  const { A, B, C, sides } = FIG
  const els: El[] = []
  for (const [a, b] of [
    [A, B],
    [B, C],
    [C, A],
  ] as [Pt, Pt][]) {
    els.push({ t: 'line', a, b, kind: 'given' })
  }
  for (const e of sides) {
    els.push({ t: 'line', a: e.P, b: e.apex, kind: 'given' })
    els.push({ t: 'line', a: e.Q, b: e.apex, kind: 'given' })
  }
  return els
}

/** Hesitation is baked into the geometry: no human draws a straight line. */
function wobble(a: Pt, b: Pt, rnd: () => number, amp = 2.2, n = 6) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const L = Math.hypot(dx, dy) || 1
  const nx = -dy / L
  const ny = dx / L
  let d = ''
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const edge = i === 0 || i === n ? 0.2 : 1
    const off = (rnd() * 2 - 1) * amp * edge
    d += `${i === 0 ? 'M' : 'L'}${(a.x + dx * t + nx * off).toFixed(2)} ${(a.y + dy * t + ny * off).toFixed(2)}`
  }
  return d
}

function tick(p: Pt, rnd: () => number) {
  const r = 11
  return (
    wobble({ x: p.x - r, y: p.y - r }, { x: p.x + r, y: p.y + r }, rnd, 1.4, 3) +
    wobble({ x: p.x - r, y: p.y + r }, { x: p.x + r, y: p.y - r }, rnd, 1.4, 3)
  )
}

/** Six strokes. Two of them are wrong, and get erased. */
function humanStrokes() {
  const rnd = mulberry32(0x9b3d30)
  const { A, sides } = FIG
  const [ab, bc, ca] = sides as [
    ReturnType<typeof erect>,
    ReturnType<typeof erect>,
    ReturnType<typeof erect>,
  ]
  return [
    { d: wobble(A, bc.apex, rnd, 2.6, 7), erased: true },
    { d: wobble(ab.apex, ca.apex, rnd, 2.6, 7), erased: true },
    { d: tick(ab.center, rnd), erased: false },
    { d: tick(bc.center, rnd), erased: false },
    { d: tick(ca.center, rnd), erased: false },
    {
      d:
        wobble(ab.center, bc.center, rnd, 2.1, 6) +
        wobble(bc.center, ca.center, rnd, 2.1, 6) +
        wobble(ca.center, ab.center, rnd, 2.1, 6),
      erased: false,
    },
  ].map((s, i) => ({ ...s, key: `h${i}` }))
}

const STROKE: Record<Kind, { color: string; width: number }> = {
  given: { color: rgba(INK, 0.82), width: 2 },
  search: { color: rgba(FJORD, 0.52), width: 1.5 },
  result: { color: rgba(INK, 0.9), width: 2 },
}

function Stroke({ el, cls }: { el: El; cls: string }) {
  const s = STROKE[el.kind]
  const common = {
    className: cls,
    fill: 'none',
    stroke: s.color,
    strokeWidth: s.width,
    pathLength: 1,
    strokeDasharray: 1,
    strokeDashoffset: 1,
  }
  if (el.t === 'line') {
    return <line x1={el.a.x} y1={el.a.y} x2={el.b.x} y2={el.b.y} {...common} />
  }
  if (el.t === 'circle') {
    return <circle cx={el.c.x} cy={el.c.y} r={el.r} {...common} />
  }
  return (
    <path
      d={`M${el.a.x.toFixed(2)} ${el.a.y.toFixed(2)}A${el.r.toFixed(2)} ${el.r.toFixed(2)} 0 0 ${el.sweep} ${el.b.x.toFixed(2)} ${el.b.y.toFixed(2)}`}
      {...common}
    />
  )
}

function Frame() {
  const t = 16
  return (
    <g stroke={rgba(INK, 0.16)} strokeWidth={1.5} fill="none">
      <rect x={1} y={1} width={PANEL.w - 2} height={PANEL.h - 2} />
      <path
        d={`M1 ${1 + t}L1 1L${1 + t} 1M${PANEL.w - 1 - t} 1L${PANEL.w - 1} 1L${PANEL.w - 1} ${1 + t}M1 ${PANEL.h - 1 - t}L1 ${PANEL.h - 1}L${1 + t} ${PANEL.h - 1}M${PANEL.w - 1 - t} ${PANEL.h - 1}L${PANEL.w - 1} ${PANEL.h - 1}L${PANEL.w - 1} ${PANEL.h - 1 - t}`}
        stroke={rgba(INK, 0.55)}
      />
    </g>
  )
}

/** Invariant certificate: two center-vectors from Na; rotate one 60° to match the other. */
function Certificate() {
  const [ab, bc, ca] = FIG.sides as [
    ReturnType<typeof erect>,
    ReturnType<typeof erect>,
    ReturnType<typeof erect>,
  ]
  const Na = ab.center
  const Nb = bc.center
  const Nc = ca.center
  const u = sub(Nb, Na)
  const v = sub(Nc, Na)
  const cross = u.x * v.y - u.y * v.x
  const sign = cross >= 0 ? 1 : -1
  const Lu = Math.hypot(u.x, u.y) || 1
  // inset origin
  const ox = 118
  const oy = 520
  const scale = 0.55
  const U = { x: ox + u.x * scale, y: oy + u.y * scale }
  const V = { x: ox + v.x * scale, y: oy + v.y * scale }
  const arcR = Lu * scale * 0.42
  const a0 = Math.atan2(u.y, u.x)
  const a1 = a0 + sign * (Math.PI / 3)
  const arc = `M${(ox + Math.cos(a0) * arcR).toFixed(1)} ${(oy + Math.sin(a0) * arcR).toFixed(1)}A${arcR.toFixed(1)} ${arcR.toFixed(1)} 0 0 ${sign > 0 ? 1 : 0} ${(ox + Math.cos(a1) * arcR).toFixed(1)} ${(oy + Math.sin(a1) * arcR).toFixed(1)}`

  return (
    <g className="pf-cert" opacity={0}>
      <circle cx={Na.x} cy={Na.y} r={5} fill={rgba(INK, 0.9)} />
      <circle cx={Nb.x} cy={Nb.y} r={5} fill={rgba(INK, 0.9)} />
      <circle cx={Nc.x} cy={Nc.y} r={5} fill={rgba(INK, 0.9)} />
      <text x={Na.x + 10} y={Na.y - 10} fontSize={16} fill={rgba(INK, 0.75)} fontFamily="IBM Plex Sans, sans-serif">
        Nₐ
      </text>
      <text x={Nb.x + 10} y={Nb.y - 10} fontSize={16} fill={rgba(INK, 0.75)} fontFamily="IBM Plex Sans, sans-serif">
        N_b
      </text>
      <text x={Nc.x + 10} y={Nc.y - 10} fontSize={16} fill={rgba(INK, 0.75)} fontFamily="IBM Plex Sans, sans-serif">
        N_c
      </text>
      {/* translated vectors in the proof inset */}
      <g stroke={rgba(INK, 0.85)} strokeWidth={2} fill="none" strokeLinecap="round">
        <line className="pf-cert-u" x1={ox} y1={oy} x2={U.x} y2={U.y} pathLength={1} strokeDasharray={1} strokeDashoffset={1} />
        <line className="pf-cert-v" x1={ox} y1={oy} x2={V.x} y2={V.y} pathLength={1} strokeDasharray={1} strokeDashoffset={1} />
        <path className="pf-cert-arc" d={arc} pathLength={1} strokeDasharray={1} strokeDashoffset={1} stroke={rgba(FJORD, 0.9)} strokeWidth={1.8} />
      </g>
      <text x={ox - 8} y={oy + 22} fontSize={14} fill={rgba(INK, 0.55)} fontFamily="IBM Plex Sans, sans-serif">
        u = NₐN_b
      </text>
      <text x={V.x + 8} y={V.y} fontSize={14} fill={rgba(INK, 0.55)} fontFamily="IBM Plex Sans, sans-serif">
        v = NₐN_c
      </text>
    </g>
  )
}

const AG = evidence.find((e) => e.id === 'alphageometry')
const IMO25 = evidence.find((e) => e.id === 'imo2025')
const IMO26 = evidence.find((e) => e.id === 'imo2026')

export default function Scene() {
  const rootRef = useRef<HTMLDivElement>(null)
  const machineCountRef = useRef<HTMLSpanElement>(null)
  const humanCountRef = useRef<HTMLSpanElement>(null)

  const machine = useMemo(machineElements, [])
  const given = useMemo(givenElements, [])
  const human = useMemo(humanStrokes, [])

  useEffect(() => {
    const ctx = gsap.context(() => {
      const counter = { m: 0 }
      const master = gsap.timeline({ repeat: -1, repeatDelay: 6 })

      master.set(['.pf-m', '.pf-given', '.pf-h'], { strokeDashoffset: 1 })
      master.set('.pf-cert', { autoAlpha: 0 })
      master.set(['.pf-cert-u', '.pf-cert-v', '.pf-cert-arc'], { strokeDashoffset: 1 })
      master.set('.pf-cert-eq', { autoAlpha: 0 })
      master.call(() => {
        if (humanCountRef.current) humanCountRef.current.textContent = '0'
      })

      // machine: 45 strokes, metronomic, no rhythm at all
      master.to(
        '.pf-m',
        { strokeDashoffset: 0, duration: 0.26, ease: 'none', stagger: { each: 0.028 } },
        0,
      )
      master.to(
        counter,
        {
          m: machine.length,
          duration: 1.5,
          ease: 'none',
          snap: { m: 1 },
          onUpdate: () => {
            if (machineCountRef.current) {
              machineCountRef.current.textContent = String(Math.round(counter.m))
            }
          },
        },
        0,
      )

      // human: six strokes, two erased, and long stretches where nothing happens
      const drawn = (n: number) => () => {
        if (humanCountRef.current) humanCountRef.current.textContent = String(n)
      }
      master.to(
        '.pf-given',
        { strokeDashoffset: 0, duration: 0.5, ease: 'power1.inOut', stagger: 0.05 },
        0.2,
      )
      master.to('.pf-h0', { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut' }, 1.9)
      master.call(drawn(1), undefined, 1.9)
      master.to('.pf-h0', { strokeDashoffset: 1, duration: 0.45, ease: 'power1.in' }, 3.7)
      master.to('.pf-h1', { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut' }, 4.6)
      master.call(drawn(2), undefined, 4.6)
      master.to('.pf-h1', { strokeDashoffset: 1, duration: 0.35, ease: 'power1.in' }, 5.9)
      master.to('.pf-h2', { strokeDashoffset: 0, duration: 0.34, ease: 'power2.out' }, 6.4)
      master.call(drawn(3), undefined, 6.4)
      master.to('.pf-h3', { strokeDashoffset: 0, duration: 0.34, ease: 'power2.out' }, 6.78)
      master.call(drawn(4), undefined, 6.78)
      master.to('.pf-h4', { strokeDashoffset: 0, duration: 0.34, ease: 'power2.out' }, 7.14)
      master.call(drawn(5), undefined, 7.14)
      master.to('.pf-h5', { strokeDashoffset: 0, duration: 1.4, ease: 'power2.out' }, 7.6)
      master.call(drawn(6), undefined, 7.6)

      // certificate: appear after the human finishes — the reason, not the search
      master.to('.pf-cert', { autoAlpha: 1, duration: 0.5, ease: 'power2.out' }, 9.2)
      master.to('.pf-cert-u', { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 9.35)
      master.to('.pf-cert-v', { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 9.55)
      master.to('.pf-cert-arc', { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, 10.1)
      master.to('.pf-cert-eq', { autoAlpha: 1, duration: 0.45, ease: 'power2.out' }, 10.7)

      gsap.from('.pf-panel', { autoAlpha: 0, duration: 1.2, ease: 'power2.out' })
      gsap.from('.pf-caption', { autoAlpha: 0, y: 14, duration: 1.2, delay: 1.4, ease: 'power2.out' })
    }, rootRef)
    return () => ctx.revert()
  }, [machine.length])

  return (
    <div ref={rootRef} className="layer" style={{ position: 'absolute', inset: 0 }}>
      <div className="layer layer-type">
        <div
          style={{
            position: 'absolute',
            left: LEFT_X,
            top: 88,
            width: 1480,
          }}
        >
          <div
            style={{
              fontSize: 15,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: rgba(INK, 0.5),
              marginBottom: 10,
            }}
          >
            Napoleon’s theorem · 拿破仑定理
          </div>
          <div className="serif" style={{ fontSize: 28, lineHeight: 1.25, color: rgba(INK, 0.88) }}>
            Erect an equilateral triangle on each side of △ABC. The three new centers form another
            equilateral — △NₐN_bN_c.
          </div>
          <div style={{ marginTop: 8, fontSize: 18, color: rgba(INK, 0.55) }}>
            Same figure, twice. Same result. The difference is how the proof was found.
          </div>
        </div>

        <div style={{ position: 'absolute', left: LEFT_X, top: 208, width: PANEL.w }}>
          <span style={{ fontSize: 15, letterSpacing: '0.16em', textTransform: 'uppercase' }}>
            machine · search
          </span>{' '}
          <span className="sc" style={{ fontSize: 15 }}>
            搜索
          </span>
        </div>
        <div style={{ position: 'absolute', left: RIGHT_X, top: 208, width: PANEL.w }}>
          <span style={{ fontSize: 15, letterSpacing: '0.16em', textTransform: 'uppercase' }}>
            human · taste
          </span>{' '}
          <span className="sc" style={{ fontSize: 15 }}>
            眼光
          </span>
        </div>
      </div>

      <div
        className="pf-panel"
        style={{ position: 'absolute', left: LEFT_X, top: 236, width: PANEL.w, height: PANEL.h }}
      >
        <svg
          viewBox={`0 0 ${PANEL.w} ${PANEL.h}`}
          width={PANEL.w}
          height={PANEL.h}
          aria-hidden="true"
        >
          <Frame />
          {/* the machine's contribution — all of it leaves when unplugged */}
          <g style={{ opacity: 'calc(1 - var(--u) * 0.94)' }}>
            {machine.map((el, i) => (
              <Stroke key={i} el={el} cls="pf-m" />
            ))}
          </g>
        </svg>
      </div>

      <div
        className="pf-panel"
        style={{ position: 'absolute', left: RIGHT_X, top: 236, width: PANEL.w, height: PANEL.h }}
      >
        <svg
          viewBox={`0 0 ${PANEL.w} ${PANEL.h}`}
          width={PANEL.w}
          height={PANEL.h}
          aria-hidden="true"
        >
          <Frame />
          <g opacity={0.34}>
            {given.map((el, i) => (
              <Stroke key={i} el={el} cls="pf-given" />
            ))}
          </g>
          {human.map((s, i) => (
            <path
              key={s.key}
              className={`pf-h pf-h${i}`}
              d={s.d}
              fill="none"
              stroke={rgba(INK, 0.9)}
              strokeWidth={2.4}
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={1}
            />
          ))}
          <Certificate />
        </svg>
        <div
          className="pf-cert-eq"
          style={{
            position: 'absolute',
            left: 24,
            bottom: 28,
            opacity: 0,
            pointerEvents: 'none',
          }}
        >
          <MathTex
            display
            tex={String.raw`u=\overrightarrow{N_a N_b},\quad v=\overrightarrow{N_a N_c},\quad v=R_{60^\circ}\,u`}
            style={{ fontSize: 20, color: rgba(INK, 0.88) }}
          />
        </div>
      </div>

      <div className="layer layer-type">
        <div
          className="tabular"
          style={{ position: 'absolute', left: LEFT_X, top: 888, fontSize: 20, color: rgba(INK, 0.72) }}
        >
          <span ref={machineCountRef}>0</span>
          <span style={{ fontSize: 15, color: rgba(INK, 0.52) }}> strokes · 1.5 s · linear · no hesitation</span>
        </div>
        <div
          className="tabular"
          style={{ position: 'absolute', left: RIGHT_X, top: 888, fontSize: 20, color: rgba(INK, 0.72) }}
        >
          <span ref={humanCountRef}>0</span>
          <span style={{ fontSize: 15, color: rgba(INK, 0.52) }}> strokes · then a certificate · not a search</span>
        </div>

        <div className="pf-caption" style={{ position: 'absolute', left: LEFT_X, top: 922, width: 1560 }}>
          <div className="serif" style={{ fontSize: 28, lineHeight: 1.22 }}>
            The machine found it by search. The human found it by taste — and the search is where
            taste is trained.
          </div>
        </div>

        <div
          style={{
            position: 'absolute',
            left: LEFT_X + 64,
            top: 500,
            width: PANEL.w - 128,
            fontSize: 21,
            lineHeight: 1.4,
            color: rgba(INK, 0.66),
            opacity: 'calc(var(--u))',
          }}
        >
          Unplugged: the machine’s 45 strokes are gone. The vector certificate on the right still
          constitutes an explanation.
        </div>

        <div
          style={{
            position: 'absolute',
            left: LEFT_X,
            top: 990,
            width: 1520,
            fontSize: 13,
            letterSpacing: '0.02em',
            color: rgba(INK, 0.42),
          }}
        >
          {AG?.claim} {IMO25?.claim} {IMO26?.claim}{' '}
          {IMO26?.caveat}
        </div>
      </div>
    </div>
  )
}
