import { colors } from '@/design/tokens'

export function Calibration() {
  const swatches = [
    colors.bone,
    colors.ink,
    colors.fjord,
    colors.cinnabar,
    colors.goldThread,
  ]
  return (
    <div className="calibration">
      <h1 className="serif">Projector calibration</h1>
      <p style={{ maxWidth: 720, lineHeight: 1.5, opacity: 0.75 }}>
        Hairlines must remain ≥1.5px. Near-black and near-white should not crush.
        Press <strong>0</strong> or <strong>Esc</strong> to leave.
      </p>
      <div className="cal-grid">
        {swatches.map((c) => (
          <div key={c} className="cal-swatch" style={{ background: c }} />
        ))}
      </div>
      <div className="cal-lines">
        <i style={{ width: '100%' }} />
        <i style={{ width: '80%' }} />
        <i style={{ width: '60%' }} />
        <i style={{ width: '40%' }} />
      </div>
      <div className="cal-type">
        <div className="serif" style={{ fontSize: 72 }}>
          Keep the seam
        </div>
        <div style={{ fontSize: 34 }}>judgment · dømmekraft · 见识</div>
        <div style={{ fontSize: 16, letterSpacing: '0.16em', textTransform: 'uppercase' }}>
          Nansen East-West Dialogue Academy
        </div>
        <div className="seal" style={{ marginTop: 16, width: 64 }}>
          印
        </div>
      </div>
    </div>
  )
}
