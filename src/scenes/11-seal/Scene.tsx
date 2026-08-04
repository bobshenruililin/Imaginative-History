import { useRef } from 'react'
import { useUnplugFrame, useSceneEnter } from '@/engine/hooks'
import { INK, FJORD, CINNABAR, GOLD, rgba, lerpRgb } from '@/lib/color'
import { smoothstep } from '@/lib/math'
import { copy } from '@/data/copy'

const BW = 900
const BH = 210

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

function loadArrow(ctx: CanvasRenderingContext2D, x: number, yTip: number) {
  ctx.strokeStyle = rgba(INK, 0.55)
  ctx.fillStyle = rgba(INK, 0.55)
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(x, yTip - 26)
  ctx.lineTo(x, yTip - 7)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x, yTip)
  ctx.lineTo(x - 5, yTip - 8)
  ctx.lineTo(x + 5, yTip - 8)
  ctx.closePath()
  ctx.fill()
}

function drawBeam(
  ctx: CanvasRenderingContext2D,
  cy: number,
  mode: 'substitute' | 'reinvest',
  u: number,
) {
  const uu = smoothstep(0, 1, u)
  const x0 = 190
  const x1 = 840
  const mid = (x0 + x1) / 2
  const thick = mode === 'substitute' ? 30 - uu * 23 : 30 + uu * 22
  const sag = mode === 'substitute' ? uu * 38 : -uu * 8

  // Supports at both ends.
  ctx.fillStyle = rgba(INK, 0.85)
  ctx.fillRect(x0 - 8, cy + thick / 2 + sag * 0.15, 12, 26)
  ctx.fillRect(x1 - 4, cy + thick / 2 + sag * 0.15, 12, 26)

  // Equal load on both beams.
  loadArrow(ctx, mid, cy - thick / 2 - 4)

  // The member itself.
  ctx.beginPath()
  ctx.moveTo(x0, cy - thick / 2)
  ctx.quadraticCurveTo(mid, cy - thick / 2 + sag, x1, cy - thick / 2)
  ctx.lineTo(x1, cy + thick / 2)
  ctx.quadraticCurveTo(mid, cy + thick / 2 + sag, x0, cy + thick / 2)
  ctx.closePath()
  ctx.fillStyle =
    mode === 'substitute' ? rgba(lerpRgb(INK, CINNABAR, uu * 0.55), 1) : rgba(INK, 1)
  ctx.fill()

  if (mode === 'reinvest') {
    // Reinvested capability — a gold thread along the top fibre.
    ctx.strokeStyle = rgba(GOLD, 0.6 + uu * 0.4)
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(x0, cy - thick / 2)
    ctx.quadraticCurveTo(mid, cy - thick / 2 + sag, x1, cy - thick / 2)
    ctx.stroke()
  } else if (uu > 0.5) {
    // The thinned member cracks under the same load.
    const c = smoothstep(0.5, 1, u)
    ctx.strokeStyle = rgba(CINNABAR, c)
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(mid - 14, cy - thick / 2 + sag - 2)
    ctx.lineTo(mid - 4, cy + sag)
    ctx.lineTo(mid + 6, cy - thick / 2 + sag + 4)
    ctx.lineTo(mid + 14, cy + thick / 2 + sag)
    ctx.stroke()
  }

  // Labels.
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = rgba(INK, 0.9)
  ctx.font = '600 17px "IBM Plex Sans", sans-serif'
  ctx.fillText(mode === 'substitute' ? 'Substitute' : 'Reinvest', 8, cy - 2)
  ctx.fillStyle = rgba(INK, 0.55)
  ctx.font = '12px "IBM Plex Sans", sans-serif'
  ctx.fillText(
    mode === 'substitute' ? 'let AI replace the work' : 'AI atop retained skill',
    8,
    cy + 16,
  )

  // Outcome, revealed as the load is held.
  ctx.textAlign = 'right'
  ctx.font = '600 14px "IBM Plex Sans", sans-serif'
  ctx.fillStyle = rgba(mode === 'substitute' ? CINNABAR : FJORD, smoothstep(0.15, 1, u))
  ctx.fillText(mode === 'substitute' ? 'fails under load' : 'thickens · holds', x1 + 52, cy + 4)
}

export default function Scene() {
  const rootRef = useSceneEnter<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const words = copy.threeWords[0]!

  useUnplugFrame((u) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = paintCtx(canvas, BW, BH)
    drawBeam(ctx, 66, 'substitute', u)
    drawBeam(ctx, 156, 'reinvest', u)
  })

  return (
    <div className="layer" ref={rootRef}>
      <div style={{ position: 'absolute', inset: 0, zIndex: 10 }}>
        {/* 1887 histology — the neuron doctrine's seed. */}
        <div
          className="serif"
          style={{
            position: 'absolute',
            top: 116,
            left: 360,
            right: 360,
            textAlign: 'center',
            fontStyle: 'italic',
            fontSize: 23,
            lineHeight: 1.45,
            color: 'color-mix(in oklab, var(--ink) 82%, transparent)',
          }}
        >
          “{copy.nansen1887}”
          <div
            style={{
              marginTop: 10,
              fontStyle: 'normal',
              fontSize: 13,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: 'color-mix(in oklab, var(--ink) 55%, transparent)',
            }}
          >
            Fridtjof Nansen · 1887
          </div>
        </div>

        {/* The load test. */}
        <div
          style={{
            position: 'absolute',
            top: 246,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 13,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: 'color-mix(in oklab, var(--ink) 55%, transparent)',
          }}
        >
          The load test — same AI, opposite choice
        </div>
        <canvas
          ref={canvasRef}
          style={{ position: 'absolute', top: 274, left: (1920 - BW) / 2, width: BW, height: BH }}
        />

        {/* Three words, huge and equal. */}
        <div
          className="serif"
          style={{
            position: 'absolute',
            top: 508,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 82,
            fontWeight: 400,
            lineHeight: 1,
            color: 'var(--ink)',
          }}
        >
          <span>{words.en}</span>
          <span style={{ color: 'color-mix(in oklab, var(--ink) 30%, transparent)', margin: '0 28px' }}>·</span>
          <span>{words.no}</span>
          <span style={{ color: 'color-mix(in oklab, var(--ink) 30%, transparent)', margin: '0 28px' }}>·</span>
          <span className="sc" style={{ fontWeight: 400 }}>{words.zh}</span>
        </div>

        {/* The pact — seal what you stand behind. */}
        <div
          style={{
            position: 'absolute',
            top: 636,
            left: 0,
            right: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14,
          }}
        >
          {copy.pact.map((item, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 18, width: 1120 }}>
              <span className="seal">印</span>
              <span className="serif" style={{ fontSize: 23, color: 'var(--ink)' }}>
                {item}
              </span>
            </div>
          ))}
        </div>

        {/* Closer. */}
        <div
          className="serif"
          style={{
            position: 'absolute',
            top: 892,
            left: 360,
            right: 360,
            textAlign: 'center',
            fontSize: 24,
            lineHeight: 1.4,
            color: 'var(--ink)',
          }}
        >
          {copy.closer}
        </div>
      </div>

      {/* Machine veneer / snow — clears as the room unplugs and stays gone; seals remain. */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 20,
          pointerEvents: 'none',
          background:
            'linear-gradient(180deg, color-mix(in oklab, var(--mist) 62%, transparent), color-mix(in oklab, var(--bone) 22%, transparent))',
          opacity: 'calc(1 - var(--u))',
        }}
      />
    </div>
  )
}
