export type EvidenceItem = {
  id: string
  claim: string
  caveat?: string
  source: string
}

export const evidence: EvidenceItem[] = [
  {
    id: 'alphageometry',
    claim: 'AlphaGeometry solved 25/30 IMO-level geometry problems (Nature, 2024).',
    caveat: 'Benchmark set — not a live contest medal for a student.',
    source: 'Trinh et al., Nature 625 (2024)',
  },
  {
    id: 'imo2024',
    claim: 'AlphaProof + AlphaGeometry 2: 28/42 at IMO 2024 — top of silver, one point below gold.',
    caveat: 'Up to days of compute; problems hand-translated to Lean.',
    source: 'DeepMind, Jul 2024',
  },
  {
    id: 'imo2025',
    claim: 'Gemini Deep Think: 35/42 at IMO 2025 — gold-medal standard, natural language, human time limits.',
    source: 'DeepMind / IMO coordinators, Jul 2025',
  },
  {
    id: 'imo2026',
    claim: 'IMO 2026 (Shanghai): official perfect scores (42/42) by Huawei Celia and Xiaohongshu dots-note-3.0.',
    caveat: 'Distinguish from unofficial investor-run perfect-score claims.',
    source: 'IMO official grading, Jul 2026',
  },
  {
    id: 'compute',
    claim: 'Frontier training compute has grown ~4–5× per year (Epoch AI).',
    caveat: 'Show on a labeled log scale; do not draw a vague “human-level” line.',
    source: 'Epoch AI / Stanford AI Index 2025',
  },
  {
    id: 'cost',
    claim: 'Inference cost at GPT-3.5-level MMLU fell ~280× in ~18 months (Nov 2022–Oct 2024).',
    source: 'Stanford AI Index 2025',
  },
  {
    id: 'bastani',
    claim:
      'Turkish high-school RCT: unguarded GPT-4 raised practice scores, then −17% on unassisted exam.',
    caveat: 'Guardrailed tutor erased the harm. Design — not the model — decided the outcome.',
    source: 'Bastani et al., PNAS 2025',
  },
  {
    id: 'kestin',
    claim: 'Harvard physics RCT: carefully engineered AI tutor ~2× learning gains vs active class.',
    source: 'Kestin et al., Scientific Reports 2025',
  },
  {
    id: 'bcg',
    claim:
      'BCG consultants: +quality/speed inside AI competence; −19pp accuracy outside the frontier — fluent, confident, wrong.',
    source: 'Dell’Acqua et al., Organization Science 2025',
  },
  {
    id: 'canaries',
    claim:
      'US payroll data: ~13–16% relative decline in employment for 22–25s in most AI-exposed occupations since late 2022.',
    source: 'Brynjolfsson, Chandar & Chen, Stanford DEL 2025',
  },
  {
    id: 'cities-gdp',
    claim:
      '2024 GDP: Shanghai ¥5.39 tn, Beijing ¥4.98 tn (+8% vs BJ is scale, not a gulf), Shenzhen ¥3.68 tn.',
    source: 'Municipal statistical communiqués, 2025',
  },
  {
    id: 'cities-age',
    claim:
      'Under-60 share inverts city size (SZ 95%, BJ 80%, SH 77%). Under-60 headcount does not (SH 19.0 m, BJ 17.5 m, SZ 17.0 m).',
    caveat: '2024 headcount × 2020 census age mix — latest complete structure.',
    source: '7th National Population Census bulletins, 2021',
  },
]

export const lines = [
  'Effort is not the price of learning. Effort is the mechanism.',
  'Prediction became cheap. Judgment became expensive.',
  'The same tutor doubled learning at Harvard and cut exam scores in Turkey. The variable was the design.',
  'Culture is what a society refuses to offload.',
  'The machine earned a gold medal. Your child still has to earn theirs.',
  'Learning without thinking is labor lost; thinking without learning is perilous. — Analects 2.15',
  'A fused system cannot be unplugged, because there is no seam to unplug at.',
  'AI amplifies the formed and erodes the unformed.',
]
