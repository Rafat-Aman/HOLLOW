import { describe, expect, it } from 'vitest'
import { inCone } from '../src/world/Guard'

describe('guard sight', () => {
  const guard = { x: 0, z: 0 }
  it('sees ahead within range and angle, not behind or beside', () => {
    expect(inCone(guard, 0, { x: 0, z: 6 }, 8, .6, false)).toBe(true)
    expect(inCone(guard, 0, { x: 2, z: 6 }, 8, .6, false)).toBe(true)
    expect(inCone(guard, 0, { x: 6, z: 2 }, 8, .6, false)).toBe(false)
    expect(inCone(guard, 0, { x: 0, z: -4 }, 8, .6, false)).toBe(false)
    expect(inCone(guard, 0, { x: 0, z: 9 }, 8, .6, false)).toBe(false)
  })
  it('turns with the guard', () => {
    expect(inCone(guard, Math.PI / 2, { x: 6, z: 0 }, 8, .6, false)).toBe(true)
    expect(inCone(guard, Math.PI, { x: 0, z: -6 }, 8, .6, false)).toBe(true)
    expect(inCone(guard, -Math.PI, { x: .5, z: -6 }, 8, .6, false)).toBe(true)
  })
  it('sees crouching friends only up close', () => {
    expect(inCone(guard, 0, { x: 0, z: 6 }, 8, .6, true)).toBe(false)
    expect(inCone(guard, 0, { x: 0, z: 4 }, 8, .6, true)).toBe(true)
  })
  it('always notices someone bumping into it', () => {
    expect(inCone(guard, 0, { x: 0, z: -.4 }, 8, .6, true)).toBe(true)
  })
})
