import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { MOVE, STEP } from '../src/config'
import { Jump, steer } from '../src/characters/movement'
import { Trail, catchUp, needsJump } from '../src/controllers/BotController'
import { Recovery } from '../src/physics/Ragdoll'
import { angleDelta, matches, type Emote } from '../src/social/Emotes'
import { action, mapMove } from '../src/controllers/LocalInput'
import { Intent } from '../src/controllers/InputSource'

describe('steering', () => {
  it('accelerates, brakes and limits air control', () => {
    expect(steer(0, MOVE.run, true)).toBeCloseTo(MOVE.acceleration * STEP)
    expect(steer(MOVE.run, 0, true)).toBeCloseTo(MOVE.run - MOVE.braking * STEP)
    expect(steer(0, MOVE.run, false)).toBeCloseTo(MOVE.air * STEP)
    expect(steer(4.49, 4.5, true)).toBe(4.5)
  })
})

describe('jumping', () => {
  it('jumps from the ground and cuts the jump short on release', () => {
    const j = new Jump()
    expect(j.update(true, true, true, 0)).toBe(MOVE.jump)
    expect(j.update(false, false, true, 5)).toBe(5)
    expect(j.update(false, false, false, 5)).toBeCloseTo(5 * .48)
  })
  it('allows coyote time after walking off a ledge, then expires', () => {
    const j = new Jump()
    j.update(true, false, false, 0)
    expect(j.update(false, true, true, -1)).toBe(MOVE.jump)
    const late = new Jump()
    late.update(true, false, false, 0)
    for (let t = 0; t < MOVE.coyote + .05; t += STEP) late.update(false, false, false, -1)
    expect(late.update(false, true, true, -1)).toBe(-1)
  })
  it('buffers a press made just before landing', () => {
    const j = new Jump()
    j.update(false, true, true, -2)
    expect(j.update(true, false, true, 0)).toBe(MOVE.jump)
  })
})

describe('bot breadcrumbs', () => {
  it('records spaced crumbs and returns the newest ones', () => {
    const trail = new Trail()
    for (let x = 0; x < 10; x += .1) trail.record(new Vector3(x, 0, 0))
    expect(trail.size).toBeGreaterThan(10)
    expect(trail.size).toBeLessThan(25)
    expect(trail.back(0).x).toBeGreaterThan(9)
    expect(trail.back(1).x).toBeLessThan(trail.back(0).x)
  })
  it('leads a follower forward along the path', () => {
    const trail = new Trail()
    for (let x = 0; x <= 20; x += 1) trail.record(new Vector3(x, 0, 0))
    const goal = trail.next(new Vector3(5, 0, 0), 2)
    expect(goal.x).toBeGreaterThan(5)
    expect(goal.x).toBeLessThanOrEqual(18)
  })
  it('only teleports when unseen and stuck or far behind', () => {
    expect(catchUp(true, 10, 50)).toBe(false)
    expect(catchUp(false, 1, 5)).toBe(false)
    expect(catchUp(false, 4, 5)).toBe(true)
    expect(catchUp(false, 0, 25)).toBe(true)
    expect(needsJump(.5, 0)).toBe(true)
    expect(needsJump(0, .1)).toBe(false)
  })
})

describe('ragdoll recovery', () => {
  it('waits to settle, and always gets up by 2.5 s', () => {
    const quick = new Recovery()
    let t = 0
    while (!quick.tick(0)) t += STEP
    expect(t).toBeGreaterThan(.7)
    expect(t).toBeLessThan(1)
    const restless = new Recovery()
    t = 0
    while (!restless.tick(5)) t += STEP
    expect(t).toBeCloseTo(2.5, 1)
  })
})

describe('high fives', () => {
  const pal = (x: number, z: number, yaw: number, emote?: Emote) => ({ p: new Vector3(x, 0, z), yaw, emote })
  it('needs both friends facing each other, close, with the emote', () => {
    const a = pal(0, 0, 0, 'high-five'), b = pal(0, 1, Math.PI, 'high-five')
    expect(matches(a, b)).toBe(true)
    expect(matches(a, pal(0, 1, 0, 'high-five'))).toBe(false)
    expect(matches(a, pal(0, 3, Math.PI, 'high-five'))).toBe(false)
    expect(matches(a, pal(0, 1, Math.PI, 'wave'))).toBe(false)
    expect(matches(a, a)).toBe(false)
  })
  it('wraps angle differences', () => {
    expect(angleDelta(Math.PI - .1, -Math.PI + .1)).toBeCloseTo(-.2)
  })
})

describe('input mapping', () => {
  it('maps keys to actions and emotes', () => {
    expect(action('KeyW')).toBe('forward')
    expect(action('Digit3')).toBe('high-five')
    expect(action('Digit7')).toBeUndefined()
  })
  it('moves relative to the camera and normalizes diagonals', () => {
    const i = new Intent()
    mapMove(i, 0, -1, 0)
    expect(i.x).toBeCloseTo(0)
    expect(i.z).toBeCloseTo(-1)
    mapMove(i, 0, -1, Math.PI / 2)
    expect(i.x).toBeCloseTo(1)
    expect(i.z).toBeCloseTo(0)
    mapMove(i, 1, 1, 0)
    expect(Math.hypot(i.x, i.z)).toBeCloseTo(1)
  })
})
