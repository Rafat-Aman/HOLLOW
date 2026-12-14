export const FRIENDS = ['friend_red', 'friend_blue', 'friend_yellow', 'friend_green'] as const
export const NAMES = ['Mira', 'Jonah', 'Tess', 'Kai']
export const COLORS = ['#ee725b', '#76b5fa', '#ffce68', '#8fcd91']
export const STEP = 1 / 60
export const MAX_STEPS = 4
export const QUALITY = { Low: 1, Medium: 1.5, High: 2 }
export const MOVE = {
  gravity: 17, jump: 6.75, run: 4.5, sneak: 1.8, swim: 2.55,
  acceleration: 26, braking: 32, air: 8, coyote: .115, buffer: .14,
  step: .265, slopeCos: .67, radius: .3, half: .57, fall: 4, bounce: 12.8,
}
export const CAMERA = { distance: 4.5, crouch: 3, minPitch: -.64, maxPitch: 1.16, delay: 1.5, turn: 1.15, keys: 2.3 }
