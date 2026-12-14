import type { Vector3 } from 'three'

export const emotes = ['wave','point','high-five','dance','sit','headlamp'] as const
export type Emote = typeof emotes[number]
export function angleDelta(target:number,current:number) {
  return Math.atan2(Math.sin(target-current),Math.cos(target-current))
}
interface Partner { p: Vector3, yaw:number, emote?: Emote }
export function matches(a:Partner,b:Partner) {
  if (a===b || a.emote!=='high-five'||b.emote!==a.emote || a.p.distanceToSquared(b.p)>2.25) return false
  const angle=Math.atan2(b.p.x-a.p.x,b.p.z-a.p.z)
  return Math.abs(angleDelta(angle,a.yaw))<.85 && Math.abs(angleDelta(angle+Math.PI,b.yaw))<.85
}
