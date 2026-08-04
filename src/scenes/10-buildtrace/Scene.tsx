import { useMemo, useRef } from 'react'
import { useUnplugFrame, useSceneEnter } from '@/engine/hooks'
import { mulberry32 } from '@/lib/rng'
import { INK, FJORD, CINNABAR, rgba } from '@/lib/color'
import { smoothstep } from '@/lib/math'
import { STAGE_W, STAGE_H } from '@/design/tokens'
import { buildLedger, humanCount, sealedCount } from '@/data/buildLedger'

const AW = 1480
const AH = 500
const AOX = 220
const AOY = 320

type Field = ReturnType<typeof buildLedgerField>

/** Deterministic scatter of the real ledger, wired into a light web. */
function buildLedgerField() {
  const rnd = mulberry32(0x10ed)
  const n = buildLedger.length
  const minDist = 150
  const pts: { x: number; y: number }[] = []
  let tries = 0
  while (pts.length < n && tries < n * 400) {
    tries++
    const x = 40 + rnd() * (AW - 80)
    const y = 30 + rnd() * (AH - 60)
    let ok = true
    for (const p of pts) {
      const dx = p.x - x
      const dy = p.y - y
      if (dx * dx + dy * dy < minDist * minDist) {
        ok = false
        break
      }
    }
    if (ok) pts.push({ x, y })
  }
  while (pts.length < n) pts.push({ x: 40 + rnd() * (AW - 80), y: 30 + rnd() * (AH - 60) })

  const seen = new Set<string>()
  const edges: { a: number; b: number; off: number }[] = []
  for (let i = 0; i < n; i++) {
    const near = pts
      .map((p, j) => ({ j, d: (p.x - pts[i]!.x) ** 2 + (p.y - pts[i]!.y) ** 2 }))
      .filter((o) => o.j !== i)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2)
    for (const o of near) {
      const a = Math.min(i, o.j)
      const b = Math.max(i, o.j)
      const key = a + '-' + b
      if (seen.has(key)) continue
      seen.add(key)
      edges.push({ a, b, off: (rnd() * 2 - 1) * 42 })
    }
  }
  return { pts, edges }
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

function drawField(ctx: CanvasRenderingContext2D, m: Field, u: number) {
  // Agent output evaporates; sealed human decisions harden.
  const survive = buildLedger.map((n) => (n.origin === 'agent' ? 1 - smoothstep(0.1, 0.85, u) : 1))
  const sealPop = 0.4 + 0.6 * smoothstep(0, 0.9, u)

  ctx.lineCap = 'round'
  ctx.textBaseline = 'middle'

  // Web.
  for (const e of m.edges) {
    const al = 0.26 * survive[e.a]! * survive[e.b]!
    if (al <= 0.012) continue
    const ax = AOX + m.pts[e.a]!.x
    const ay = AOY + m.pts[e.a]!.y
    const bx = AOX + m.pts[e.b]!.x
    const by = AOY + m.pts[e.b]!.y
    const mx = (ax + bx) / 2
    const my = (ay + by) / 2
    const dx = bx - ax
    const dy = by - ay
    const len = Math.hypot(dx, dy) || 1
    ctx.strokeStyle = rgba(INK, al)
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.quadraticCurveTo(mx + (-dy / len) * e.off, my + (dx / len) * e.off, bx, by)
    ctx.stroke()
  }

  // Nodes + labels + seals.
  for (let i = 0; i < buildLedger.length; i++) {
    const node = buildLedger[i]!
    const x = AOX + m.pts[i]!.x
    const y = AOY + m.pts[i]!.y
    const a = survive[i]!
    const human = node.origin === 'human'

    if (a > 0.012) {
      ctx.fillStyle = rgba(human ? INK : FJORD, a)
      ctx.beginPath()
      ctx.arc(x, y, human ? 4 : 3.2, 0, Math.PI * 2)
      ctx.fill()

      const labelLeft = x < STAGE_W / 2
      ctx.textAlign = labelLeft ? 'left' : 'right'
      const lx = x + (labelLeft ? 14 : -14)
      ctx.fillStyle = rgba(INK, a * (human ? 0.92 : 0.7))
      ctx.font = human
        ? '600 15px "IBM Plex Sans", "Noto Sans SC", sans-serif'
        : '15px "IBM Plex Sans", "Noto Sans SC", sans-serif'
      ctx.fillText(node.label, lx, y)
    }

    // Cinnabar seal — sealed human decisions remain and intensify.
    if (node.sealed) {
      const s = 15
      ctx.strokeStyle = rgba(CINNABAR, sealPop)
      ctx.fillStyle = rgba(CINNABAR, sealPop * 0.14)
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.rect(x - s / 2, y - 22 - s, s, s)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = rgba(CINNABAR, sealPop)
      ctx.textAlign = 'center'
      ctx.font = '9px "Noto Sans SC", sans-serif'
      ctx.fillText('印', x, y - 22 - s / 2 + 0.5)
    }
  }
}

export default function Scene() {
  const rootRef = useSceneEnter<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const field = useMemo(buildLedgerField, [])

  useUnplugFrame((u) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = paintCtx(canvas, STAGE_W, STAGE_H)
    drawField(ctx, field, u)
  })

  return (
    <div className="layer layer-structure" ref={rootRef}>
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0 }} />

      <div className="layer-type" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', top: 150, left: 220 }}>
          <div className="serif" style={{ fontSize: 40, color: 'var(--ink)' }}>
            Build trace
          </div>
          <div style={{ marginTop: 8, fontSize: 16, letterSpacing: '0.04em', color: 'color-mix(in oklab, var(--ink) 62%, transparent)' }}>
            This deck submits to its own test.
          </div>
        </div>

        <div
          className="tabular"
          style={{
            position: 'absolute',
            top: 158,
            right: 220,
            textAlign: 'right',
            fontSize: 20,
            letterSpacing: '0.04em',
            color: 'var(--ink)',
          }}
        >
          {`${buildLedger.length} nodes · ${humanCount} human · ${sealedCount} sealed`}
        </div>

        {/* Legend */}
        <div
          style={{
            position: 'absolute',
            top: 250,
            right: 220,
            textAlign: 'right',
            fontSize: 13,
            lineHeight: 1.9,
            letterSpacing: '0.04em',
            color: 'color-mix(in oklab, var(--ink) 66%, transparent)',
          }}
        >
          <div>
            <span style={{ color: 'var(--ink)' }}>●</span> human decision
          </div>
          <div>
            <span style={{ color: 'var(--fjord)' }}>●</span> agent output
          </div>
          <div>
            <span style={{ color: 'var(--cinnabar)' }}>▣</span> sealed
          </div>
        </div>

        <div
          className="serif"
          style={{
            position: 'absolute',
            top: 858,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 30,
            lineHeight: 1.4,
            color: 'var(--ink)',
            opacity: 'calc(0.5 + 0.5 * var(--u))',
          }}
        >
          The machine wrote the deck; it could not decide what this room needed.
        </div>

        <div
          style={{
            position: 'absolute',
            top: 928,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 14,
            letterSpacing: '0.04em',
            color: 'color-mix(in oklab, var(--ink) 55%, transparent)',
          }}
        >
          * Agent output can be fluent, confident, and wrong — so a human sealed every load-bearing choice.
        </div>
      </div>
    </div>
  )
}
