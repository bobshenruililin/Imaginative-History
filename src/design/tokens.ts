export const STAGE_W = 1920
export const STAGE_H = 1080

export const colors = {
  bone: '#EDE8DF',
  ink: '#171C19',
  fjord: '#1F3A44',
  pine: '#22352D',
  mist: '#D8DEDC',
  graphite: '#2A2D2F',
  warmPaper: '#EADFcf',
  cinnabar: '#9B3D30',
  goldThread: '#C6A15B',
  jadeBlack: '#10231F',
} as const

export const motion = {
  unplugIn: 0.7,
  unplugOut: 0.26,
  beat: 0.9,
  settle: 1.2,
} as const

export type Tokens = typeof colors
