import { useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { useUnplugFrame } from '@/engine/hooks'
import { getUnplug, subscribeUnplug } from '@/engine/Unplug'
import { FJORD, GOLD, INK, rgba } from '@/lib/color'
import { clamp, lerp, smoothstep } from '@/lib/math'
import { mulberry32 } from '@/lib/rng'
import { MathTex } from '@/chrome/MathTex'
import {
  BY_ID,
  FINDINGS,
  METRICS,
  METHOD,
  MODE_COUNT,
  MODES,
  SOURCES,
  barShares,
  displayValue,
  formatValue,
  formatIndex,
  ranksFrom,
  type CityMetrics,
} from '@/data/cities'

const W = 1920
const H = 1080

const MAP = { x: 52, y: 168, w: 1164, h: 780 }
const LON0 = 107.4
const LON1 = 123.9
const LAT0 = 21.05
const LAT1 = 42.05
const LAT_REF = 31.4
const COS_REF = Math.cos((LAT_REF * Math.PI) / 180)
const PX_PER_DEG_LAT = MAP.h / (LAT1 - LAT0)
const KM_PER_PX = 111.32 / PX_PER_DEG_LAT

const RAIL_X = 1268
const RAIL_Y = 248
const ROW_H = 155
const BAR_MAX = 488

function project(lon: number, lat: number): [number, number] {
  const cos = Math.cos((lat * Math.PI) / 180)
  const x = MAP.x + (((lon - LON0) * cos) / ((LON1 - LON0) * COS_REF)) * MAP.w
  const y = MAP.y + ((LAT1 - lat) / (LAT1 - LAT0)) * MAP.h
  return [x, y]
}

function kmR(km: number) {
  return km / KM_PER_PX
}

function areaR(km2: number) {
  return kmR(Math.sqrt(km2 / Math.PI))
}

/** Eastern China, plate-style. Enough coast to read Bohai, Shandong, the Yangtze mouth, the Pearl. */
const LAND: [number, number][] = [
  [108.0, 41.7],
  [114.3, 41.7],
  [116.05, 40.85],
  [117.05, 40.05],
  [117.55, 39.15],
  [117.85, 38.82],
  [118.35, 38.15],
  [119.05, 37.52],
  [120.35, 37.88],
  [121.45, 37.52],
  [122.2, 37.48],
  [122.72, 37.4],
  [122.5, 36.92],
  [121.55, 36.42],
  [120.75, 36.02],
  [119.9, 35.55],
  [119.35, 34.8],
  [119.18, 34.35],
  [119.4, 33.55],
  [120.15, 32.65],
  [120.62, 32.12],
  [121.4, 31.72],
  [121.88, 31.52],
  [121.98, 31.22],
  [121.68, 30.82],
  [121.15, 30.58],
  [120.55, 30.32],
  [121.05, 30.18],
  [121.85, 29.92],
  [122.18, 29.82],
  [121.85, 29.15],
  [121.48, 28.35],
  [120.68, 27.48],
  [120.15, 26.55],
  [119.55, 25.65],
  [118.65, 24.55],
  [118.05, 24.25],
  [117.25, 23.6],
  [116.45, 22.98],
  [115.55, 22.72],
  [114.68, 22.52],
  [114.28, 22.45],
  [114.12, 22.26],
  [113.82, 22.16],
  [113.42, 22.02],
  [113.05, 21.82],
  [111.95, 21.68],
  [110.7, 21.52],
  [108.0, 21.68],
]

const TAIWAN: [number, number][] = [
  [121.55, 25.28],
  [121.98, 25.02],
  [121.55, 22.68],
  [120.52, 21.95],
  [120.05, 22.85],
  [120.48, 24.55],
]

const YANGTZE: [number, number][] = [
  [108.2, 30.7],
  [111.2, 30.6],
  [114.3, 30.55],
  [117.0, 31.3],
  [118.8, 32.05],
  [120.4, 31.95],
  [121.5, 31.4],
]

const YELLOW: [number, number][] = [
  [108.2, 34.6],
  [110.4, 34.7],
  [113.6, 34.9],
  [116.8, 36.1],
  [118.7, 37.7],
  [119.1, 37.55],
]

const PEARL: [number, number][] = [
  [112.6, 23.15],
  [113.25, 23.08],
  [113.55, 22.95],
  [113.85, 22.58],
  [114.12, 22.5],
]

type Dot = {
  x: number
  y: number
  band: 0 | 1 | 2
  hinterland: boolean
  phase: number
}

function pathOf(ring: [number, number][], close: boolean): Path2D {
  const p = new Path2D()
  for (let i = 0; i < ring.length; i++) {
    const pt = ring[i]!
    const [x, y] = project(pt[0], pt[1])
    if (i === 0) p.moveTo(x, y)
    else p.lineTo(x, y)
  }
  if (close) p.closePath()
  return p
}

function buildDots(): Dot[][] {
  const rnd = mulberry32(0xc17a11)
  const PER = 120_000
  return METRICS.map((c) => {
    const [cx, cy] = project(c.lon, c.lat)
    const n = Math.round(c.pop2024 / PER)
    const adminR = areaR(c.adminKm2)
    const builtR = areaR(c.builtUpKm2)
    const swarmR = Math.max(28, builtR * 2.4)
    const childN = Math.round(n * (c.child / c.pop2024))
    const workerN = Math.round(n * (c.worker / c.pop2024))
    const dots: Dot[] = []
    for (let i = 0; i < n; i++) {
      const band: 0 | 1 | 2 = i < childN ? 0 : i < childN + workerN ? 1 : 2
      const hinterland = rnd() > c.urbanShare
      const ang = rnd() * Math.PI * 2
      const rad = hinterland
        ? builtR + Math.sqrt(rnd()) * Math.max(6, adminR - builtR)
        : Math.sqrt(rnd()) * swarmR
      dots.push({
        x: cx + Math.cos(ang) * rad,
        y: cy + Math.sin(ang) * rad * 0.86,
        band,
        hinterland,
        phase: rnd() * Math.PI * 2,
      })
    }
    return dots
  })
}

type Geo = {
  land: Path2D
  taiwan: Path2D
  yangtze: Path2D
  yellow: Path2D
  pearl: Path2D
  dots: Dot[][]
  cities: { c: CityMetrics; x: number; y: number; adminR: number; builtR: number }[]
}

function buildGeo(): Geo {
  return {
    land: pathOf(LAND, true),
    taiwan: pathOf(TAIWAN, true),
    yangtze: pathOf(YANGTZE, false),
    yellow: pathOf(YELLOW, false),
    pearl: pathOf(PEARL, false),
    dots: buildDots(),
    cities: METRICS.map((c) => {
      const [x, y] = project(c.lon, c.lat)
      return { c, x, y, adminR: areaR(c.adminKm2), builtR: areaR(c.builtUpKm2) }
    }),
  }
}

type Drive = { from: number; to: number; t: number }

function mixMode(d: Drive) {
  return lerp(d.from, d.to, d.t)
}

function text(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  opt: {
    size?: number
    alpha?: number
    align?: CanvasTextAlign
    sc?: boolean
    serif?: boolean
    weight?: string
  } = {},
) {
  const size = opt.size ?? 16
  const fam = opt.serif
    ? '"Source Serif 4", Georgia, serif'
    : opt.sc
      ? '"Noto Sans SC", "IBM Plex Sans", sans-serif'
      : '"IBM Plex Sans", "Noto Sans SC", sans-serif'
  g.font = `${opt.weight ?? '400'} ${size}px ${fam}`
  g.fillStyle = rgba(INK, opt.alpha ?? 0.9)
  g.textAlign = opt.align ?? 'left'
  g.textBaseline = 'alphabetic'
  g.fillText(s, x, y)
}

function paint(g: CanvasRenderingContext2D, u: number, d: Drive, geo: Geo, t: number) {
  g.clearRect(0, 0, W, H)
  const mode = d.t > 0.5 ? d.to : d.from
  const ease = smoothstep(0, 1, d.t)
  const sharesA = barShares(d.from, u)
  const sharesB = barShares(d.to, u)
  const ranksA = ranksFrom(sharesA)
  const ranksB = ranksFrom(sharesB)
  const shares = METRICS.map((_, i) => lerp(sharesA[i]!, sharesB[i]!, ease))
  const landAlpha = 0.04 + 0.02 * (1 - u)

  /* --- map plate ------------------------------------------------------- */
  g.save()
  g.beginPath()
  g.rect(MAP.x, MAP.y, MAP.w, MAP.h)
  g.clip()

  g.fillStyle = rgba(FJORD, 0.035)
  g.fillRect(MAP.x, MAP.y, MAP.w, MAP.h)

  g.strokeStyle = rgba(INK, 0.07)
  g.lineWidth = 1
  for (let lat = 22; lat <= 42; lat += 4) {
    const [, y] = project(LON0, lat)
    g.beginPath()
    g.moveTo(MAP.x, y)
    g.lineTo(MAP.x + MAP.w, y)
    g.stroke()
  }
  for (let lon = 108; lon <= 124; lon += 4) {
    g.beginPath()
    const [x0, y0] = project(lon, LAT1)
    const [x1, y1] = project(lon, LAT0)
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
  }

  g.fillStyle = rgba(INK, landAlpha)
  g.fill(geo.land)
  g.fill(geo.taiwan)
  g.strokeStyle = rgba(INK, 0.38)
  g.lineWidth = 1.5
  g.stroke(geo.land)
  g.stroke(geo.taiwan)

  g.strokeStyle = rgba(FJORD, 0.35)
  g.lineWidth = 1.5
  g.stroke(geo.yangtze)
  g.strokeStyle = rgba(FJORD, 0.22)
  g.stroke(geo.yellow)
  g.stroke(geo.pearl)

  const landMode = wrapNear(mode, 4)
  const gdpAmt = wrapNear(mixMode(d), 2)

  for (let ci = 0; ci < geo.cities.length; ci++) {
    const city = geo.cities[ci]!
    const c = city.c
    const adminA = lerp(0.16, 0.55, landMode) * (1 - 0.65 * u * (mode === 4 ? 1 : 0))
    const builtA = lerp(0.1, 0.42, landMode)

    g.beginPath()
    g.strokeStyle = rgba(INK, 0.22 + adminA * 0.45)
    g.lineWidth = 1.5
    g.setLineDash(mode === 4 && u < 0.5 ? [] : [3, 4])
    g.arc(city.x, city.y, city.adminR, 0, Math.PI * 2)
    g.stroke()
    g.setLineDash([])

    g.beginPath()
    g.fillStyle = rgba(INK, 0.1 + builtA * 0.16 + gdpAmt * 0.1)
    g.arc(city.x, city.y, Math.max(city.builtR, 6.5), 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = rgba(INK, 0.45 + builtA * 0.35)
    g.lineWidth = 1.5
    g.stroke()

    if (mode === 4 && u > 0.35) {
      const dens = c.gdpPerBuiltKm2 / 43.42
      hatchDisk(g, city.x, city.y, Math.max(city.builtR, 7) + 2, lerp(10, 3.2, dens), 0.22 * u)
    }
  }

  for (let ci = 0; ci < geo.dots.length; ci++) {
    const dots = geo.dots[ci]!
    for (let i = 0; i < dots.length; i++) {
      const dt = dots[i]!
      let a = 0.55
      if (dt.hinterland) a *= lerp(0.45, 0.06, u)
      if (dt.band !== 1) a *= lerp(1, 0.08, u * (mode <= 1 ? 1 : 0.35))
      a *= lerp(1, 0.28, landMode)
      if (a < 0.04) continue
      const col =
        dt.band === 0 ? GOLD : dt.band === 1 ? INK : FJORD
      const r = dt.band === 1 ? 1.7 : 1.45
      const pulse = 0.85 + 0.15 * Math.sin(t * 0.7 + dt.phase)
      g.fillStyle = rgba(col, a * pulse)
      g.fillRect(dt.x - r * 0.5, dt.y - r * 0.5, r, r)
    }
  }

  for (const city of geo.cities) {
    text(g, city.c.nameZh, city.x + city.adminR + 10, city.y - 4, {
      size: 18,
      sc: true,
      weight: '300',
      alpha: 0.72,
    })
    text(g, city.c.nameEn, city.x + city.adminR + 10, city.y + 16, {
      size: 13,
      alpha: 0.42,
    })
  }

  g.restore()

  g.strokeStyle = rgba(INK, 0.14)
  g.lineWidth = 1.5
  g.strokeRect(MAP.x, MAP.y, MAP.w, MAP.h)

  drawScale(g)
  drawLegend(g, u, mode)
  drawRail(g, u, d, ease, shares, ranksA, ranksB)
}

function wrapNear(mode: number, target: number) {
  return clamp(1 - Math.abs(mode - target), 0, 1)
}

function hatchDisk(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spacing: number,
  alpha: number,
) {
  g.save()
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.clip()
  g.strokeStyle = rgba(GOLD, alpha)
  g.lineWidth = 1.2
  const span = r * 2
  for (let s = -span; s <= span; s += spacing) {
    g.beginPath()
    g.moveTo(x - r + s, y - r)
    g.lineTo(x - r + s + span, y + r)
    g.stroke()
  }
  g.restore()
}

function drawScale(g: CanvasRenderingContext2D) {
  const x = MAP.x + 22
  const y = MAP.y + MAP.h - 28
  const km = 200
  const w = km / KM_PER_PX
  g.strokeStyle = rgba(INK, 0.55)
  g.lineWidth = 1.5
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(x + w, y)
  g.moveTo(x, y - 5)
  g.lineTo(x, y + 5)
  g.moveTo(x + w, y - 5)
  g.lineTo(x + w, y + 5)
  g.stroke()
  text(g, `${km} km`, x + w + 10, y + 4, { size: 12, alpha: 0.45 })
  text(g, 'true radius at this scale', x, y - 10, { size: 11, alpha: 0.38 })
}

function drawLegend(g: CanvasRenderingContext2D, u: number, mode: number) {
  const x = MAP.x + 22
  const y = MAP.y + 22
  const items: [string, typeof INK][] = [
    ['0–14', GOLD],
    ['15–59', INK],
    ['60+', FJORD],
  ]
  text(g, 'one mark ≈ 120,000 people', x, y + 12, { size: 12, alpha: 0.4 })
  let dx = x
  for (const [label, col] of items) {
    const fade = label === '15–59' ? 1 : lerp(1, 0.15, u * (mode <= 1 ? 1 : 0.3))
    g.fillStyle = rgba(col, 0.7 * fade)
    g.fillRect(dx, y + 22, 8, 8)
    text(g, label, dx + 14, y + 30, { size: 12, alpha: 0.45 * fade })
    dx += 78
  }
}

function drawRail(
  g: CanvasRenderingContext2D,
  u: number,
  d: Drive,
  ease: number,
  shares: number[],
  ranksA: number[],
  ranksB: number[],
) {
  const mode = d.t > 0.5 ? d.to : d.from
  const label = MODES[mode]!
  const vals = METRICS.map((c) => displayValue(c, mode, u))
  const mx = Math.max(...vals)
  text(g, `${mode + 1} / ${MODE_COUNT}`, RAIL_X, 176, {
    size: 13,
    alpha: 0.4,
    weight: '500',
  })
  if (mode === 2 || mode === 3) {
    g.fillStyle = rgba(INK, 0.82)
    g.fillRect(RAIL_X + 72, 164, 10, 8)
    text(g, 'industry', RAIL_X + 88, 172, { size: 11, alpha: 0.4 })
    g.fillStyle = rgba(GOLD, 0.72)
    g.fillRect(RAIL_X + 148, 164, 10, 8)
    text(g, 'services', RAIL_X + 164, 172, { size: 11, alpha: 0.4 })
  }
  text(g, u >= 0.5 ? 'unplugged denominator' : label.label, RAIL_X, 204, {
    size: 22,
    serif: true,
    alpha: 0.88,
  })
  text(g, label.zh, RAIL_X, 228, { size: 16, sc: true, weight: '300', alpha: 0.45 })

  for (let i = 0; i < METRICS.length; i++) {
    const c = METRICS[i]!
    const rank = lerp(ranksA[i]!, ranksB[i]!, ease)
    const y = RAIL_Y + rank * ROW_H
    const share = shares[i]!
    const v = vals[i]!
    const num = formatValue(v, mode, u)
    const industry = c.gdpSecondary / c.gdpYi
    const services = c.gdpTertiary / c.gdpYi

    text(g, String(Math.round(rank) + 1), RAIL_X, y + 28, {
      size: 28,
      serif: true,
      alpha: 0.28,
    })
    text(g, c.nameEn, RAIL_X + 36, y + 26, { size: 22, weight: '500' })
    text(g, c.nameZh, RAIL_X + 36 + g.measureText(c.nameEn).width + 52, y + 26, {
      size: 18,
      sc: true,
      weight: '300',
      alpha: 0.5,
    })
    text(g, num, RAIL_X + 36, y + 52, { size: 16, alpha: 0.62 })

    const bx = RAIL_X + 36
    const by = y + 68
    const bw = BAR_MAX * share
    const tertiaryFade = mode === 3 ? 1 - u : 1 - 0.15 * u

    g.fillStyle = rgba(INK, 0.08)
    g.fillRect(bx, by, BAR_MAX, 18)

    if (mode === 2 || mode === 3) {
      const indW = bw * industry
      const serW = bw * services * tertiaryFade
      g.fillStyle = rgba(INK, 0.82)
      g.fillRect(bx, by, indW, 18)
      g.fillStyle = rgba(GOLD, 0.72 * tertiaryFade)
      g.fillRect(bx + indW, by, serW, 18)
    } else if (mode === 1 && u < 0.5) {
      const w0 = bw * (c.child / c.under60)
      const w1 = bw * (c.worker / c.under60)
      g.fillStyle = rgba(GOLD, 0.7)
      g.fillRect(bx, by, w0, 18)
      g.fillStyle = rgba(INK, 0.82)
      g.fillRect(bx + w0, by, w1, 18)
      g.fillStyle = rgba(FJORD, 0.55)
      g.fillRect(bx + w0 + w1, by, Math.max(0, bw - w0 - w1), 18)
    } else {
      g.fillStyle = rgba(INK, 0.82)
      g.fillRect(bx, by, bw, 18)
    }

    const stackW = 220
    const sy = by + 32
    const a0 = (c.child / c.pop2024) * stackW
    const a1 = (c.worker / c.pop2024) * stackW
    const a2 = stackW - a0 - a1
    g.fillStyle = rgba(GOLD, 0.55)
    g.fillRect(bx, sy, a0, 6)
    g.fillStyle = rgba(INK, 0.7)
    g.fillRect(bx + a0, sy, a1, 6)
    g.fillStyle = rgba(FJORD, 0.45)
    g.fillRect(bx + a0 + a1, sy, a2, 6)
    text(g, `${Math.round(c.shareUnder60 * 100)}% under 60`, bx + stackW + 12, sy + 7, {
      size: 12,
      alpha: 0.4,
    })
    text(g, `index ${formatIndex(v, mx)}`, bx + BAR_MAX - 4, by - 6, {
      size: 12,
      alpha: 0.38,
      align: 'right',
    })
  }
}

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

export default function Scene() {
  const { ref, ctx } = useStageCanvas()
  const geo = useMemo(buildGeo, [])
  const drive = useRef<Drive>({ from: 0, to: 0, t: 1 })
  const [mode, setMode] = useState(0)
  const pluggedRef = useRef<HTMLDivElement>(null)
  const unpluggedRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key !== 'n' && e.key !== 'N') return
      e.preventDefault()
      const next = (drive.current.to + 1) % MODE_COUNT
      drive.current.from = drive.current.to
      drive.current.to = next
      drive.current.t = 0
      gsap.to(drive.current, { t: 1, duration: 0.85, ease: 'power2.inOut' })
      setMode(next)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const on = pluggedRef.current
    const off = unpluggedRef.current
    if (!on || !off) return
    const setOn = gsap.quickSetter(on, 'opacity')
    const setOff = gsap.quickSetter(off, 'opacity')
    const apply = (u: number) => {
      setOn(1 - u)
      setOff(u)
    }
    apply(getUnplug())
    const unsub = subscribeUnplug(apply)
    return () => {
      unsub()
    }
  }, [mode])

  useUnplugFrame((u, t) => {
    const g = ctx.current
    if (g) paint(g, u, drive.current, geo, t)
  }, () => drive.current.t + drive.current.to)

  const finding = FINDINGS[mode]!
  const sh = BY_ID.shanghai
  const sz = BY_ID.shenzhen
  const workers = sh.worker / sz.worker
  const prod = sh.gdpPerWorker / sz.gdpPerWorker

  return (
    <div className="layer" style={{ position: 'absolute', inset: 0 }}>
      <canvas
        ref={ref}
        style={{ position: 'absolute', inset: 0, width: 1920, height: 1080 }}
      />

      <div
        className="layer-type"
        style={{ position: 'absolute', left: RAIL_X, top: 718, width: 560, height: 88 }}
      >
        <div ref={pluggedRef} style={{ position: 'absolute', inset: 0, fontSize: 16, lineHeight: 1.4, opacity: 0.7 }}>
          {finding.plugged}
        </div>
        <div
          ref={unpluggedRef}
          style={{ position: 'absolute', inset: 0, fontSize: 16, lineHeight: 1.4, opacity: 0 }}
        >
          {finding.unplugged}
        </div>
      </div>

      {mode === 3 ? (
        <div
          className="layer-type"
          style={{
            position: 'absolute',
            left: RAIL_X,
            top: 812,
            width: 560,
            opacity: 0.55,
          }}
        >
          <MathTex
            tex={String.raw`Y=L\cdot\frac{Y}{L}\quad ${workers.toFixed(3)}\times ${prod.toFixed(3)}=${(workers * prod).toFixed(3)}`}
            style={{ fontSize: 18, color: rgba(INK, 0.7) }}
          />
          <div style={{ marginTop: 6, fontSize: 13, letterSpacing: '0.04em' }}>
            Shanghai vs Shenzhen: workers × output each = GDP
          </div>
        </div>
      ) : null}

      <div
        className="layer-type"
        style={{
          position: 'absolute',
          left: 64,
          top: 968,
          width: 1788,
          fontSize: 13,
          lineHeight: 1.45,
          opacity: 0.42,
        }}
      >
        <div>{METHOD}</div>
        <div style={{ marginTop: 2 }}>{SOURCES}</div>
      </div>
    </div>
  )
}
