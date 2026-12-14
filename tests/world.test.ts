import { describe, expect, it } from 'vitest'
import { Box3, Vector3 } from 'three'
import { fbm, noise3, terrace } from '../src/world/noise'
import { rockGeometry } from '../src/world/Kit'
import { chapter1Height } from '../src/chapters/ch1'
import { chapter2Height } from '../src/chapters/ch2'

describe('noise', () => {
  it('is deterministic and bounded', () => {
    for (let i = 0; i < 200; i++) {
      const x = i * .37, y = i * .11 - 3, z = -i * .23
      const n = noise3(x, y, z)
      expect(n).toBe(noise3(x, y, z))
      expect(Math.abs(n)).toBeLessThanOrEqual(1)
      expect(Math.abs(fbm(x, y, z))).toBeLessThanOrEqual(1)
    }
  })
  it('terraces into flat steps', () => {
    expect(terrace(2.1, 1)).toBe(2)
    expect(terrace(2.95, 1)).toBeGreaterThan(2.5)
  })
})

describe('Chapter 1 ground', () => {
  it('has no steps where terrain patches meet', () => {
    // The passage is about ±3 m wide at each seam; the floor must be continuous across it.
    for (const seam of [-30, -47, -116]) {
      for (let x = -2.5; x <= 2.5; x += .5) {
        expect(Math.abs(chapter1Height(x, seam + .01) - chapter1Height(x, seam - .01))).toBeLessThan(.2)
      }
    }
  })
  it('goes gently downhill from the trailhead to the chamber', () => {
    expect(chapter1Height(0, 10)).toBeCloseTo(0, 0)
    expect(chapter1Height(0, -47)).toBeCloseTo(-4, 1)
    expect(chapter1Height(0, -140)).toBeCloseTo(-6, 1)
    // The sloping passages (not the stream bank) stay walkable: no steeper than about 25°.
    for (const [from, to] of [[-17, -47], [-110, -134]]) {
      for (let z = from; z > to; z -= .5) {
        expect(Math.abs(chapter1Height(0, z) - chapter1Height(0, z - .5)) / .5).toBeLessThan(.47)
      }
    }
  })
})

describe('Chapter 2 ground', () => {
  it('meets without steps between zones and ends low', () => {
    for (const seam of [-46, -91]) {
      for (let x = -4; x <= 4; x += .5) {
        expect(Math.abs(chapter2Height(x, seam + .01) - chapter2Height(x, seam - .01))).toBeLessThan(.2)
      }
    }
    expect(chapter2Height(0, 0)).toBeCloseTo(12, 0)
    expect(chapter2Height(0, -140)).toBeCloseTo(-3, 0)
  })
  it('drops in terraces no taller than a safe fall', () => {
    let previous = chapter2Height(0, 0)
    for (let z = -.25; z > -44; z -= .25) {
      const h = chapter2Height(0, z)
      expect(previous - h).toBeLessThan(2.5)
      previous = h
    }
  })
})

describe('rock shapes', () => {
  it('stay close to their box and carry crevice shading', () => {
    const at = new Vector3(4, 2, -9)
    const geo = rockGeometry(6, 4, 5, at, { rough: .3, strata: .1 })
    const box = new Box3().setFromBufferAttribute(geo.attributes.position as never)
    const slack = .3 + .1
    expect(box.min.x).toBeGreaterThan(-3 - slack)
    expect(box.max.y).toBeLessThan(2 + slack)
    expect(box.max.z).toBeLessThan(2.5 + slack)
    expect(geo.attributes.color.count).toBe(geo.attributes.position.count)
  })
  it('keep a flat top for ledges', () => {
    const geo = rockGeometry(4, 2, 3, new Vector3(), { rough: .3, flatTop: true })
    const box = new Box3().setFromBufferAttribute(geo.attributes.position as never)
    expect(box.max.y).toBeLessThanOrEqual(1 + 1e-6)
  })
})
