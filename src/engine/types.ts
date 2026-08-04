import { createContext, useContext } from 'react'

export type SceneMeta = {
  id: string
  act: number
  title: string
  subtitle?: string
  zh?: string
  holdHint?: string
}

export type DirectorApi = {
  index: number
  total: number
  meta: SceneMeta
  next: () => void
  prev: () => void
  goTo: (i: number) => void
  calibration: boolean
  toggleCalibration: () => void
}

export const DirectorContext = createContext<DirectorApi | null>(null)

export function useDirector() {
  const ctx = useContext(DirectorContext)
  if (!ctx) throw new Error('useDirector outside provider')
  return ctx
}
