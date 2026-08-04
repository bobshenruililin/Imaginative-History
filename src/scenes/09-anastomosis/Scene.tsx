import { useMemo, useRef } from 'react'
import { useUnplugFrame, useSceneEnter } from '@/engine/hooks'
import { mulberry32 } from '@/lib/rng'
import { INK, FJORD, rgba } from '@/lib/color'
import { smoothstep } from '@/lib/math'
import { STAGE_W, STAGE_H } from '@/design/tokens'

// Local layout rectangle. The SAME node field is mapped into both panels so
// the picture makes the argument: identical AI amount, only the seam differs.
const LW = 720
const LH = 540
const LEFT = { ox: 150, oy: 250 }
const RIGHT = { ox: 1050, oy: 250 }

type Field = ReturnType<typeof buildAnastomosis>
type Mode = 'reticulum' | 'neuropil'

/** Deterministic dart-thrown field with k-nearest curved edges. */
function buildAnastomosis() {
  const rnd = mulberry32(0x09a5)
  const target = 140
  const minDist = 39
  const pts: { x: number; y: number }[] = []
  let tries = 0
  while (pts.length < target && tries < target * 90) {
    tries++
    const x = rnd() * LW
    const y = rnd() * LH
    let ok = true
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i]!.x - x
      const dy = pts[i]!.y - y
      if (dx * dx + dy * dy < minDist * minDist) {
        ok = false
        break
      }
    }
    if (ok) pts.push({ x, y })
  }

  const machine = pts.map(() => rnd() < 0.36)
  const jit = pts.map(() => (rnd() * 2 - 1))

  const k = 4
  const seen = new Set<string>()
  const edges: { a: number; b: number; off: number; base: number }[] = []
  for (let i = 0; i < pts.length; i++) {
    const near = pts
      .map((p, j) => ({ j, d: (p.x - pts[i]!.x) ** 2 + (p.y - pts[i]!.y) ** 2 }))
      .filter((o) => o.j !== i)
      .sort((a, b) => a.d - b.d)
      .slice(0, k)
    for (const o of near) {
      const a = Math.min(i, o.j)
      const b = Math.max(i, o.j)
      const key = a + '-' + b
      if (seen.has(key)) continue
      seen.add(key)
      const base = Math.hypot(pts[a]!.x - pts[b]!.x, pts[a]!.y - pts[b]!.y)
      edges.push({ a, b, off: (rnd() * 2 - 1) * base * 0.16, base })
    }
  }

  const deg = new Array<number>(pts.length).fill(0)
  const mdeg = new Array<number>(pts.length).fill(0)
  for (const e of edges) {
    deg[e.a]!++
    deg[e.b]!++
    if (machine[e.b]) mdeg[e.a]!++
    if (machine[e.a]) mdeg[e.b]!++
  }

  return { pts, machine, jit, edges, deg, mdeg }
}

function paintCtx(canvas: HTMLCanvasElement, w: number, h: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const bw = Math.round(w * dpr)
  const bh = Math.round(h * dpr)
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw
    canvas.height = bh
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return ctx
}

function drawPanel(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  mode: Mode,
  m: Field,
  u: number,
  t: number,
) {
  const cx = LW / 2
  const cy = LH / 2

  // Machine fibres retract as the field is unplugged.
  const mAlpha = 1 - smoothstep(0.08, 0.82, u)
  const alphaOf = (i: number) => (m.machine[i] ? mAlpha : 1)

  // Current positions. Reticulum flies apart because it is fused; neuropil
  // barely breathes because its members were never joined.
  const cur = m.pts.map((p, i) => {
    if (mode === 'neuropil') {
      return { x: p.x + Math.sin(t * 0.6 + i) * 0.4, y: p.y + Math.cos(t * 0.5 + i) * 0.4 }
    }
    const orphan = m.deg[i]! ? m.mdeg[i]! / m.deg[i]! : 0
    const mag = u * u * (m.machine[i] ? 205 : 60 * orphan + 24)
    const ang = Math.atan2(p.y - cy, p.x - cx) + m.jit[i]! * 0.6
    return { x: p.x + Math.cos(ang) * mag, y: p.y + Math.sin(ang) * mag }
  })

  // Plate frame — histological, hairline.
  ctx.strokeStyle = rgba(INK, mode === 'neuropil' ? 0.16 : 0.12)
  ctx.lineWidth = 1.5
  ctx.strokeRect(ox + 0.5, oy + 0.5, LW, LH)

  // Edges.
  ctx.lineCap = 'round'
  for (const e of m.edges) {
    const aAlive = alphaOf(e.a)
    const bAlive = alphaOf(e.b)
    const ax = ox + cur[e.a]!.x
    const ay = oy + cur[e.a]!.y
    const bx = ox + cur[e.b]!.x
    const by = oy + cur[e.b]!.y
    const dx = bx - ax
    const dy = by - ay
    const len = Math.hypot(dx, dy) || 1
    const mx = (ax + bx) / 2
    const my = (ay + by) / 2
    const px = -dy / len
    const py = dx / len

    if (mode === 'reticulum') {
      let al = 0.34 * aAlive * bAlive
      al *= 1 - smoothstep(1.2, 1.85, len / e.base)
      if (al <= 0.012) continue
      ctx.strokeStyle = rgba(INK, al)
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.quadraticCurveTo(mx + px * e.off, my + py * e.off, bx, by)
      ctx.stroke()
    } else {
      const al = 0.4 * aAlive * bAlive
      if (al <= 0.012) continue
      const ux = dx / len
      const uy = dy / len
      const gap = 9 + u * 8
      const a2x = ax + ux * gap
      const a2y = ay + uy * gap
      const b2x = bx - ux * gap
      const b2y = by - uy * gap
      ctx.strokeStyle = rgba(INK, al)
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(a2x, a2y)
      ctx.quadraticCurveTo(mx + px * e.off, my + py * e.off, b2x, b2y)
      ctx.stroke()
      // Stipple in the two clefts — the visible seam of the 1887 plate.
      ctx.fillStyle = rgba(INK, al * 0.7)
      for (const [sx, sy, sgn] of [
        [ax, ay, 1],
        [bx, by, -1],
      ] as const) {
        const g1x = sx + ux * gap * 0.45 * sgn + px * 1.4
        const g1y = sy + uy * gap * 0.45 * sgn + py * 1.4
        ctx.beginPath()
        ctx.arc(g1x, g1y, 0.9, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  // Nodes.
  for (let i = 0; i < m.pts.length; i++) {
    const a = alphaOf(i)
    if (a <= 0.012) continue
    ctx.fillStyle = rgba(m.machine[i] ? FJORD : INK, a)
    ctx.beginPath()
    ctx.arc(ox + cur[i]!.x, oy + cur[i]!.y, m.machine[i] ? 2.2 : 2.8, 0, Math.PI * 2)
    ctx.fill()
  }
}

export default function Scene() {
  const rootRef = useSceneEnter<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const field = useMemo(buildAnastomosis, [])

  useUnplugFrame((u, t) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = paintCtx(canvas, STAGE_W, STAGE_H)
    drawPanel(ctx, LEFT.ox, LEFT.oy, 'reticulum', field, u, t)
    drawPanel(ctx, RIGHT.ox, RIGHT.oy, 'neuropil', field, u, t)
    ctx.strokeStyle = rgba(INK, 0.14)
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(960, 250)
    ctx.lineTo(960, 790)
    ctx.stroke()
  })

  return (
    <div className="layer layer-structure" ref={rootRef}>
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0 }} />

      <div className="layer-type" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <div
          className="serif"
          style={{
            position: 'absolute',
            top: 128,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 22,
            letterSpacing: '0.5em',
            color: 'var(--cinnabar)',
          }}
        >
          虚实
        </div>

        <div style={{ position: 'absolute', top: 190, left: LEFT.ox, width: LW }}>
          <div
            style={{ fontSize: 26, letterSpacing: '0.28em', textTransform: 'uppercase', color: 'var(--ink)' }}
          >
            Reticulum
          </div>
          <div style={{ marginTop: 6, fontSize: 15, letterSpacing: '0.06em', color: 'color-mix(in oklab, var(--ink) 62%, transparent)' }}>
            fibres fuse · <span style={{ fontStyle: 'italic' }}>anastomose</span> · <span style={{ color: 'var(--cinnabar)' }}>实</span>
          </div>
        </div>

        <div style={{ position: 'absolute', top: 190, left: RIGHT.ox, width: LW }}>
          <div
            style={{ fontSize: 26, letterSpacing: '0.28em', textTransform: 'uppercase', color: 'var(--ink)' }}
          >
            Neuropil
          </div>
          <div style={{ marginTop: 6, fontSize: 15, letterSpacing: '0.06em', color: 'color-mix(in oklab, var(--ink) 62%, transparent)' }}>
            fibres stop short · <span style={{ fontStyle: 'italic' }}>synapse</span> · <span style={{ color: 'var(--cinnabar)' }}>虚</span>
          </div>
        </div>

        <div
          style={{
            position: 'absolute',
            top: 808,
            left: LEFT.ox,
            width: LW,
            fontSize: 16,
            lineHeight: 1.4,
            color: 'var(--cinnabar)',
            opacity: 'calc(var(--u))',
          }}
        >
          No seam. Pull the machine and the net shatters into debris — nothing left to unplug at.
        </div>
        <div
          style={{
            position: 'absolute',
            top: 808,
            left: RIGHT.ox,
            width: LW,
            fontSize: 16,
            lineHeight: 1.4,
            color: 'var(--fjord)',
            opacity: 'calc(var(--u))',
          }}
        >
          The seam holds. Pull the machine and the structure stands — it separates cleanly.
        </div>

        <div
          className="serif"
          style={{
            position: 'absolute',
            top: 892,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 27,
            lineHeight: 1.45,
            color: 'var(--ink)',
          }}
        >
          Same AI amount in both fields. The seam — not the quantity — decides whether you can unplug.
        </div>
      </div>
    </div>
  )
}
