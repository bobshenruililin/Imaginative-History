/**
 * Shanghai · Beijing · Shenzhen — 2024 output vs the people who can still work.
 *
 * GDP and year-end 常住人口: 2024 municipal statistical communiqués (published 2025).
 * Age mix: 7th National Population Census (1 Nov 2020) — latest complete age structure.
 * 2024 age counts = 2020 counts × (2024 常住 / 2020 常住). Structure held constant.
 *
 * Per-capita figures here use year-end population so the three cities share a
 * denominator. Official 人均 GDP uses annual-average population and differs slightly.
 */

export type CityId = 'beijing' | 'shanghai' | 'shenzhen'

export type City = {
  id: CityId
  nameEn: string
  nameZh: string
  lon: number
  lat: number
  /** 2024 GDP, 亿元 */
  gdpYi: number
  gdpPrimary: number
  gdpSecondary: number
  gdpTertiary: number
  /** year-end 常住, people */
  pop2024: number
  pop2020: number
  censusChild: number
  censusWorker: number
  censusElder: number
  /** municipal administrative area, km² */
  adminKm2: number
  /** 建成区, km² — MOHURD urban construction statistics, ~2023–24 */
  builtUpKm2: number
  /** 城镇人口 share of 常住 */
  urbanShare: number
  /** Shenzhen community-registered / 实有-style headcount, if published */
  communityPop?: number
}

export const CITIES: City[] = [
  {
    id: 'beijing',
    nameEn: 'Beijing',
    nameZh: '北京',
    lon: 116.407,
    lat: 39.904,
    gdpYi: 49843.1,
    gdpPrimary: 116.4,
    gdpSecondary: 7226.8,
    gdpTertiary: 42499.9,
    pop2024: 21_832_000,
    pop2020: 21_893_095,
    censusChild: 2_591_507,
    censusWorker: 15_002_998,
    censusElder: 4_298_590,
    adminKm2: 16_410.54,
    builtUpKm2: 1599,
    urbanShare: 0.882,
  },
  {
    id: 'shanghai',
    nameEn: 'Shanghai',
    nameZh: '上海',
    lon: 121.474,
    lat: 31.23,
    gdpYi: 53926.71,
    gdpPrimary: 99.7,
    gdpSecondary: 11637.57,
    gdpTertiary: 42189.44,
    pop2024: 24_802_600,
    pop2020: 24_870_895,
    censusChild: 2_436_300,
    censusWorker: 16_619_100,
    censusElder: 5_815_495,
    adminKm2: 6340.5,
    builtUpKm2: 1242,
    urbanShare: 0.893,
  },
  {
    id: 'shenzhen',
    nameEn: 'Shenzhen',
    nameZh: '深圳',
    lon: 114.058,
    lat: 22.543,
    gdpYi: 36801.87,
    gdpPrimary: 26.37,
    gdpSecondary: 13909.28,
    gdpTertiary: 22866.22,
    pop2024: 17_989_500,
    pop2020: 17_560_061,
    censusChild: 2_653_381,
    censusWorker: 13_965_964,
    censusElder: 940_716,
    adminKm2: 1997.47,
    builtUpKm2: 972.51,
    urbanShare: 0.995,
    communityPop: 22_378_800,
  },
]

export type CityMetrics = City & {
  scale: number
  child: number
  worker: number
  elder: number
  under60: number
  shareUnder60: number
  shareWorker: number
  /** yuan / resident */
  gdpPerCapita: number
  /** yuan / person aged 15–59 */
  gdpPerWorker: number
  /** yuan / person under 60 */
  gdpPerUnder60: number
  /** 亿元 / km² */
  gdpPerAdminKm2: number
  gdpPerBuiltKm2: number
  /** yuan */
  gdpYuan: number
}

export function metricsOf(c: City): CityMetrics {
  const scale = c.pop2024 / c.pop2020
  const child = c.censusChild * scale
  const worker = c.censusWorker * scale
  const elder = c.censusElder * scale
  const under60 = child + worker
  const gdpYuan = c.gdpYi * 1e8
  return {
    ...c,
    scale,
    child,
    worker,
    elder,
    under60,
    shareUnder60: under60 / c.pop2024,
    shareWorker: worker / c.pop2024,
    gdpYuan,
    gdpPerCapita: gdpYuan / c.pop2024,
    gdpPerWorker: gdpYuan / worker,
    gdpPerUnder60: gdpYuan / under60,
    gdpPerAdminKm2: c.gdpYi / c.adminKm2,
    gdpPerBuiltKm2: c.gdpYi / c.builtUpKm2,
  }
}

export const METRICS: CityMetrics[] = CITIES.map(metricsOf)

export const BY_ID: Record<CityId, CityMetrics> = {
  beijing: METRICS.find((c) => c.id === 'beijing')!,
  shanghai: METRICS.find((c) => c.id === 'shanghai')!,
  shenzhen: METRICS.find((c) => c.id === 'shenzhen')!,
}

/** Identity Y = L · (Y/L) must hold on the sourced numbers. */
function assertClose(a: number, b: number, label: string, eps = 0.001) {
  if (Math.abs(a / b - 1) > eps) {
    throw new Error(`[cities] ${label}: ${a} vs ${b}`)
  }
}

{
  const sh = BY_ID.shanghai
  const sz = BY_ID.shenzhen
  const bj = BY_ID.beijing
  assertClose(sh.child + sh.worker + sh.elder, sh.pop2024, 'SH age sum')
  assertClose(bj.child + bj.worker + bj.elder, bj.pop2024, 'BJ age sum')
  assertClose(sz.child + sz.worker + sz.elder, sz.pop2024, 'SZ age sum')
  assertClose(
    sh.gdpYi / sz.gdpYi,
    (sh.worker / sz.worker) * (sh.gdpPerWorker / sz.gdpPerWorker),
    'SH/SZ decomposition',
  )
  assertClose(
    sh.gdpYi / bj.gdpYi,
    (sh.worker / bj.worker) * (sh.gdpPerWorker / bj.gdpPerWorker),
    'SH/BJ decomposition',
  )
}

export const MODES = [
  {
    id: 'pop',
    label: 'Total residents',
    zh: '常住人口',
    unit: 'people',
    hold: 'Hold Space — drop children and the old. Rank the workforce.',
  },
  {
    id: 'mix',
    label: 'Share under 60',
    zh: '60岁以下比重',
    unit: 'share',
    hold: 'Hold Space — the inversion was a share. Counts still run Shanghai, Beijing, Shenzhen.',
  },
  {
    id: 'gdp',
    label: 'GDP',
    zh: '生产总值',
    unit: 'yuan',
    hold: 'Hold Space — divide by people aged 15–59. Scale leaves. Productivity remains.',
  },
  {
    id: 'worker',
    label: 'GDP per person 15–59',
    zh: '劳动年龄人均产出',
    unit: 'yuan',
    hold: 'Hold Space — lift off tertiary output. What remains is industry. Shenzhen leads.',
  },
  {
    id: 'land',
    label: 'GDP / municipal km²',
    zh: '全市面积密度',
    unit: 'density',
    hold: 'Hold Space — shrink each city to built-up land. The administrative trick collapses.',
  },
] as const

export type ModeId = (typeof MODES)[number]['id']
export const MODE_COUNT = MODES.length

export function wrapMode(mode: number): number {
  return ((mode % MODE_COUNT) + MODE_COUNT) % MODE_COUNT
}

export function pluggedValue(c: CityMetrics, mode: number): number {
  switch (wrapMode(mode)) {
    case 0:
      return c.pop2024
    case 1:
      return c.shareUnder60
    case 2:
      return c.gdpYuan
    case 3:
      return c.gdpPerWorker
    default:
      return c.gdpPerAdminKm2
  }
}

export function unpluggedValue(c: CityMetrics, mode: number): number {
  switch (wrapMode(mode)) {
    case 0:
      return c.worker
    case 1:
      return c.under60
    case 2:
      return c.gdpPerWorker
    case 3:
      return c.gdpSecondary * 1e8
    default:
      return c.gdpPerBuiltKm2
  }
}

/** Units differ across the unplug, so bars are max-normalised on each side and lerped. */
export function barShares(mode: number, u: number): number[] {
  const p = METRICS.map((c) => pluggedValue(c, mode))
  const q = METRICS.map((c) => unpluggedValue(c, mode))
  const mp = Math.max(...p)
  const mq = Math.max(...q)
  return METRICS.map((_, i) => (p[i]! / mp) * (1 - u) + (q[i]! / mq) * u)
}

export function ranksFrom(values: number[]): number[] {
  const order = values.map((_, i) => i).sort((a, b) => values[b]! - values[a]!)
  const ranks = Array.from({ length: values.length }, () => 0)
  order.forEach((i, rank) => {
    ranks[i] = rank
  })
  return ranks
}

export function displayValue(c: CityMetrics, mode: number, u: number): number {
  return u < 0.5 ? pluggedValue(c, mode) : unpluggedValue(c, mode)
}

export function formatValue(v: number, mode: number, u: number): string {
  const m = wrapMode(mode)
  const off = u >= 0.5
  if (m === 0) return `${(v / 1e6).toFixed(2)} million`
  if (m === 1 && !off) return `${(v * 100).toFixed(1)}% under 60`
  if (m === 1) return `${(v / 1e6).toFixed(2)} million under 60`
  if (m === 2 && !off) return `¥${(v / 1e12).toFixed(2)} tn`
  if (m === 3 && off) return `¥${(v / 1e12).toFixed(2)} tn industry`
  if (m === 4) return `¥${(v / 10).toFixed(1)} bn / km²`
  return `¥${(v / 1000).toFixed(0)}k / worker`
}

export function formatIndex(v: number, base: number): string {
  return `${Math.round((v / base) * 100)}`
}

export const FINDINGS = [
  {
    plugged:
      'Shanghai is largest, then Beijing, then Shenzhen. That ranking is size. It is not yet a claim about work.',
    unplugged:
      'Aged 15–59: Shanghai 16.6 m, Beijing 15.0 m, Shenzhen 14.3 m. Same order — the Shenzhen gap is only 16%.',
  },
  {
    plugged:
      'The share under 60 inverts: Shenzhen 95%, Beijing 80%, Shanghai 77%. A younger city. Not a larger one.',
    unplugged:
      'Headcount under 60 does not invert. Shanghai 19.0 m, Beijing 17.5 m, Shenzhen 17.0 m. Mix ≠ mass.',
  },
  {
    plugged:
      'Shanghai’s GDP is 8% above Beijing — not drastic — and 47% above Shenzhen. Most of that 47% is more people, not a different species of city.',
    unplugged:
      'Per person aged 15–59, Beijing edges Shanghai (¥333k vs ¥325k). Both sit ~27–30% above Shenzhen. A premium. Not a gulf.',
  },
  {
    plugged:
      'Y = L × (Y/L). Against Shenzhen, Shanghai’s 1.47× GDP is 1.16× workers × 1.27× output each. Against Beijing, Shanghai is larger and slightly less productive.',
    unplugged:
      'Strip the tertiary layer (finance, HQ, real estate). Industrial GDP: Shenzhen ¥1.39 tn, Shanghai ¥1.16 tn, Beijing ¥0.72 tn. The factory city was first all along.',
  },
  {
    plugged:
      'Per km² of municipality, Shenzhen looks six times Beijing. Beijing’s municipality is a small province of mountains. That is a boundary, not a factory.',
    unplugged:
      'Per km² of built-up land: Shanghai 43, Shenzhen 38, Beijing 31 (¥ 100 million / km²). The three urban cores are in the same band.',
  },
] as const

export const METHOD =
  'Dasymetric reading: keep the numerator, change the denominator. Dots are people (one ≈ 120,000). Hairline rings are true administrative radius at this map scale; filled discs are built-up land. 2024 GDP × 2020 census age mix.'

export const SOURCES =
  'GDP & 常住: 2024 statistical communiqués (SH/BJ/SZ, 2025). Age: 7th census bulletins (2021). 建成区: MOHURD urban construction statistics, ~2023–24. Shenzhen community population 22.38 m is a sensitivity, not the ranking denominator.'
