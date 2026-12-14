export const HEIGHT = 720
export const TILE = 48
export const GRAVITY = 1640
export const RUN = 194
export const JUMP = 652
export const FRIENDS = ['friend_red', 'friend_blue', 'friend_yellow', 'friend_green'] as const
export const NAMES = ['Mira', 'Jonah', 'Tess', 'Kai']
export const COLORS = ['#ee725b', '#76b5fa', '#ffce68', '#8fcd91']
export const depth = { terrain: 0, item: 3, friend: 10, effects: 20, shade: 30, bubble: 40, panel: 50 }

export function logicalWidth() {
  return Math.round(Math.min(1680, Math.max(1280, HEIGHT * innerWidth / innerHeight)))
}
