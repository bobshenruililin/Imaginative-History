import { useMemo, type CSSProperties } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'

type Props = {
  tex: string
  display?: boolean
  className?: string
  style?: CSSProperties
}

/** Render a TeX string with KaTeX — used for theorem / model overlays. */
export function MathTex({ tex, display = false, className, style }: Props) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        throwOnError: false,
        displayMode: display,
        strict: 'ignore',
        trust: false,
      })
    } catch {
      return tex
    }
  }, [tex, display])

  return (
    <span
      className={className}
      style={style}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
