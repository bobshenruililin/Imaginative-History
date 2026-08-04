export type LedgerNode = {
  id: string
  label: string
  origin: 'human' | 'agent'
  kind: 'decision' | 'output' | 'source' | 'cut'
  sealed?: boolean
}

/** Real-ish ledger of this presentation's construction — used by Act 10. */
export const buildLedger: LedgerNode[] = [
  { id: 'q', label: 'Choose the question', origin: 'human', kind: 'decision', sealed: true },
  { id: 'venue', label: 'NEWDAY / Nansen framing', origin: 'human', kind: 'decision', sealed: true },
  { id: 'thesis', label: 'Neuron-doctrine thesis', origin: 'human', kind: 'decision', sealed: true },
  { id: 'unplug', label: 'Hold-to-unplug interaction', origin: 'human', kind: 'decision', sealed: true },
  { id: 'cut-toggle', label: 'Kill Enhance/Erode toggle', origin: 'human', kind: 'cut', sealed: true },
  { id: 'viz-list', label: 'Twelve visualization concepts', origin: 'agent', kind: 'output' },
  { id: 'anastomosis', label: 'Anastomosis visual', origin: 'agent', kind: 'output' },
  { id: 'subtraction', label: 'Subtraction field', origin: 'agent', kind: 'output' },
  { id: 'proof', label: 'Proof That Walks choreography', origin: 'agent', kind: 'output' },
  { id: 'evidence', label: 'Evidence synthesis', origin: 'agent', kind: 'source' },
  { id: 'bastani', label: 'Include Bastani −17%', origin: 'human', kind: 'decision', sealed: true },
  { id: 'imo-caveat', label: 'Medal ≠ student capability', origin: 'human', kind: 'decision', sealed: true },
  { id: 'three-words', label: 'judgment · dømmekraft · 见识', origin: 'human', kind: 'decision', sealed: true },
  { id: 'nansen-line', label: 'Close on 1887 thesis line', origin: 'human', kind: 'decision', sealed: true },
  { id: 'palette', label: 'Bone / ink / cinnabar system', origin: 'agent', kind: 'output' },
  { id: 'engine', label: 'Stage + Director scaffold', origin: 'agent', kind: 'output' },
  { id: 'gsap', label: 'Motion timings', origin: 'agent', kind: 'output' },
  { id: 'copy-pass', label: 'Speaker-facing copy', origin: 'agent', kind: 'output' },
  { id: 'cut-music', label: 'No soundtrack', origin: 'human', kind: 'cut', sealed: true },
  { id: 'cut-purple', label: 'Ban purple AI aesthetic', origin: 'human', kind: 'cut', sealed: true },
]

export const sealedCount = buildLedger.filter((n) => n.sealed).length
export const humanCount = buildLedger.filter((n) => n.origin === 'human').length
export const agentCount = buildLedger.filter((n) => n.origin === 'agent').length
