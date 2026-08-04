import { useDirector } from '@/engine/types'

export function Progress() {
  const { index, total } = useDirector()
  return (
    <div className="progress" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i === index ? 'on' : i < index ? 'done' : ''} />
      ))}
    </div>
  )
}
