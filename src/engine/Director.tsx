import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DirectorContext, type DirectorApi, type SceneMeta } from '@/engine/types'
import { useKeyboard } from '@/engine/Keyboard'

type Props = {
  scenes: SceneMeta[]
  children: (index: number) => ReactNode
}

function indexFromHash(scenes: SceneMeta[]) {
  const id = location.hash.replace(/^#\/?/, '')
  if (!id) return 0
  const i = scenes.findIndex((s) => s.id === id)
  return i >= 0 ? i : 0
}

export function Director({ scenes, children }: Props) {
  const [index, setIndex] = useState(() =>
    typeof location !== 'undefined' ? indexFromHash(scenes) : 0,
  )
  const [calibration, setCalibration] = useState(false)
  const booted = useRef(false)

  const api = useMemo<DirectorApi>(
    () => ({
      index,
      total: scenes.length,
      meta: scenes[index]!,
      next: () => setIndex((i) => Math.min(scenes.length - 1, i + 1)),
      prev: () => setIndex((i) => Math.max(0, i - 1)),
      goTo: (i) => setIndex(Math.max(0, Math.min(scenes.length - 1, i))),
      calibration,
      toggleCalibration: () => setCalibration((c) => !c),
    }),
    [index, scenes, calibration],
  )

  useKeyboard(api)

  // Read hash once on mount / hashchange — before writing.
  useEffect(() => {
    const fromHash = () => {
      const i = indexFromHash(scenes)
      setIndex(i)
    }
    fromHash()
    booted.current = true
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [scenes])

  // Write hash after navigation — skip the very first paint race.
  useEffect(() => {
    if (!booted.current) return
    const hash = `#/${scenes[index]?.id ?? index}`
    if (location.hash !== hash) history.replaceState(null, '', hash)
  }, [index, scenes])

  return (
    <DirectorContext.Provider value={api}>
      {children(index)}
    </DirectorContext.Provider>
  )
}
