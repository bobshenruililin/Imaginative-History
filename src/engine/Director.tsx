import { useEffect, useState, type ReactNode } from 'react'
import { DirectorContext, type DirectorApi, type SceneMeta } from '@/engine/types'
import { useKeyboard } from '@/engine/Keyboard'

type Props = {
  scenes: SceneMeta[]
  children: (index: number) => ReactNode
}

export function Director({ scenes, children }: Props) {
  const [index, setIndex] = useState(0)
  const [calibration, setCalibration] = useState(false)

  const api: DirectorApi = {
    index,
    total: scenes.length,
    meta: scenes[index]!,
    next: () => setIndex((i) => Math.min(scenes.length - 1, i + 1)),
    prev: () => setIndex((i) => Math.max(0, i - 1)),
    goTo: (i) => setIndex(Math.max(0, Math.min(scenes.length - 1, i))),
    calibration,
    toggleCalibration: () => setCalibration((c) => !c),
  }

  useKeyboard(api)

  useEffect(() => {
    const hash = `#/${scenes[index]?.id ?? index}`
    if (location.hash !== hash) history.replaceState(null, '', hash)
  }, [index, scenes])

  useEffect(() => {
    const fromHash = () => {
      const id = location.hash.replace(/^#\/?/, '')
      const i = scenes.findIndex((s) => s.id === id)
      if (i >= 0) setIndex(i)
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [scenes])

  return (
    <DirectorContext.Provider value={api}>
      {children(index)}
    </DirectorContext.Provider>
  )
}
