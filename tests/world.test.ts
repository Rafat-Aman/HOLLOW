import { describe, expect, it } from 'vitest'
import { Box3, Vector3 } from 'three'
import { fbm, noise3, terrace } from '../src/world/noise'
import { rockGeometry } from '../src/world/Kit'
import { chapter1Height } from '../src/chapters/ch1'
import { chapter2Height } from '../src/chapters/ch2'
import { chapter3Height } from '../src/chapters/ch3'
import { chapter4Height } from '../src/chapters/ch4'
import { chapter5Height } from '../src/chapters/ch5'
import { chapter6Height } from '../src/chapters/ch6'
import { BASIN, chapter7Height, EXIT, LEDGE, RIM, RIVER, TOP } from '../src/chapters/ch7'
import { crop, epilogueHeight, glitch } from '../src/chapters/epilogue'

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

describe('Chapter 3 ground', () => {
  it('is flat under the crawl slab', () => {
    for (let z = -1.5; z >= -8.5; z -= .5) for (let x = -1.8; x <= 1.8; x += .6) {
      expect(Math.abs(chapter3Height(x, z))).toBeLessThan(.01)
    }
  })
  it('has a walkable forest floor down to a dry lake shore', () => {
    for (const x of [-12, 0, 3, 12]) {
      let previous = chapter3Height(x, -26)
      for (let z = -26.25; z > -90; z -= .25) {
        const h = chapter3Height(x, z)
        expect(Math.abs(previous - h)).toBeLessThan(.2)
        previous = h
      }
    }
    // The shore where the water's edge sits stays dry; the bowl is deep enough to need the raft.
    for (let x = -24; x <= 24; x += 2) expect(chapter3Height(x, -90)).toBeGreaterThan(-12.4)
    expect(chapter3Height(0, -110)).toBeLessThan(-15)
    expect(chapter3Height(0, -150)).toBeGreaterThan(-11.5)
  })
})

describe('Chapter 4 ground', () => {
  it('ramps down the west band at a walkable slope', () => {
    for (const x of [-40, -30, -20]) {
      let previous = chapter4Height(x, -22)
      expect(Math.abs(previous)).toBeLessThan(.3)
      for (let z = -22.5; z > -100; z -= .5) {
        const h = chapter4Height(x, z)
        expect(previous - h).toBeLessThan(.5 * 1.05)
        previous = h
      }
      expect(chapter4Height(x, -80)).toBeCloseTo(-12, 0)
    }
  })
  it('keeps the guards\' ground flat and the town seam smooth', () => {
    for (let x = -42; x <= -18; x += 3) for (let z = -72; z >= -130; z -= 3) {
      expect(Math.abs(chapter4Height(x, z) + 12)).toBeLessThan(.12)
    }
    for (let z = -30; z >= -180; z -= 1) {
      expect(Math.abs(chapter4Height(-12, z) + 12)).toBeLessThan(.01)
    }
  })
})

describe('Chapter 5 ground', () => {
  it('climbs from the drain to the alley below a 45 degree slope', () => {
    for (const x of [-1.5, 0, 1.5]) {
      for (let z = 4; z >= -26; z -= .5) expect(chapter5Height(x, z)).toBe(-4)
      let previous = -4
      for (let z = -26.5; z >= -34; z -= .5) {
        const h = chapter5Height(x, z)
        expect(h - previous).toBeGreaterThanOrEqual(0)
        expect(h - previous).toBeLessThan(.5)
        previous = h
      }
      expect(previous).toBeCloseTo(0)
    }
  })
  it('keeps the streets and storage district flat', () => {
    for (let x = -36; x <= 36; x++) for (let z = -36; z >= -170; z--) {
      expect(Math.abs(chapter5Height(x, z))).toBeLessThan(.1)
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

describe('Chapter 6 ground', () => {
  it('meets without steps at the stairs, balcony and shaft mouth', () => {
    for (const [z, y] of [[-22, 0], [-28, -3], [-34, -3], [-40, -8], [-89, -8]]) {
      for (let x = -4; x <= 4; x += .5) {
        expect(chapter6Height(x, z)).toBeCloseTo(y)
        expect(Math.abs(chapter6Height(x, z + .01) - chapter6Height(x, z - .01))).toBeLessThan(.03)
      }
    }
  })
  it('slopes down into the cistern and blends back to the hall on three sides', () => {
    expect(chapter6Height(16, -72.5)).toBe(-8)
    expect(chapter6Height(15, -74)).toBe(-8)
    expect(chapter6Height(15, -75.5)).toBeCloseTo(-9.25)
    expect(chapter6Height(15, -77)).toBe(-10.5)
    expect(chapter6Height(11, -83)).toBe(-10.5)
    for (const [x, z] of [[10, -80], [20, -80], [15, -84]]) expect(chapter6Height(x, z)).toBe(-8)
    expect(chapter6Height(10.3, -80)).toBeCloseTo(-9.25)
  })
  it('recesses the ground by half a metre beneath the round lift', () => {
    for (const [x, z] of [[0, -98], [3.2, -98], [0, -101.2]]) expect(chapter6Height(x, z)).toBe(-8.5)
    for (const [x, z] of [[0, -94.5], [-3.5, -98], [3, -95]]) expect(chapter6Height(x, z)).toBe(-8)
  })
})

describe('Chapter 7 ground', () => {
  it('has the chimney floor, the river banks, the basin rim and the passage at their levels', () => {
    for (let x = -6; x <= 6; x += 1) expect(chapter7Height(x, -20)).toBe(0)
    for (const x of [-10, -2, 12, 16]) expect(chapter7Height(x, -60)).toBe(TOP)
    for (const x of [-10, 12, 15]) expect(chapter7Height(x, -94)).toBe(RIM)
    expect(chapter7Height(0, -146.5)).toBeCloseTo(EXIT, 1)
    expect(chapter7Height(0, -182)).toBe(LEDGE)
    expect(chapter7Height(0, -200)).toBeCloseTo(LEDGE, 0)
  })
  it('keeps both water beds under their surfaces with a beach out of each', () => {
    for (const z of [-50, -65, -80]) expect(chapter7Height(5, z)).toBeLessThan(RIVER - 1)
    for (const z of [-91, -96]) expect(chapter7Height(4, z)).toBeLessThan(BASIN - .5)
    // The river beach and the basin's west bank rise gently enough to walk out of the water.
    for (const [x, z, k] of [[0, -45, .45], [-2, -94, .45]] as const) {
      const slope = Math.abs(chapter7Height(x + .1, z) - chapter7Height(x - .1, z)) / .2
      expect(slope).toBeLessThan(k)
    }
  })
  it('rises gently through the passage and keeps the squeeze floor flat', () => {
    for (let z = -147; z > -190; z -= .5) {
      const slope = Math.abs(chapter7Height(0, z - .1) - chapter7Height(0, z + .1)) / .2
      expect(slope).toBeLessThan(.3)
    }
    for (let z = -180; z >= -188; z -= .5) expect(chapter7Height(0, z)).toBe(LEDGE)
  })
})

describe('Epilogue', () => {
  it('keeps the lawn flat inside the fence', () => {
    for (let x = -12.5; x <= 12.5; x += .5) for (let z = -10.5; z <= 10; z += .5) {
      expect(Math.abs(epilogueHeight(x, z))).toBeLessThanOrEqual(.05)
    }
  })

  it('covers the sheet with a centred crop and frames the carving inside the photograph', () => {
    expect(crop(1536, 1024, 16/9)).toEqual({sx:0, sy:80, sw:1536, sh:864})
    const {sx, sy, sw, sh} = crop(1536, 1024, 16/9, {x:.235, y:.71, width:.34})
    expect(sw/sh).toBeCloseTo(16/9)
    expect(sw).toBeCloseTo(.34*1536)
    expect(sx + sw/2).toBeCloseTo(.235*1536)
    expect(sy + sh/2).toBeCloseTo(.71*1024)
    expect(sx).toBeGreaterThanOrEqual(0)
    expect(sy).toBeGreaterThanOrEqual(0)
    expect(sx + sw).toBeLessThanOrEqual(1536)
    expect(sy + sh).toBeLessThanOrEqual(1024)
    expect(crop(800, 400, 1, {x:1, y:0, width:.25})).toEqual({sx:600, sy:0, sw:200, sh:200})
  })

  it('freezes corruption per slide and leaves an intact slide alone', () => {
    expect(glitch(42, 0)).toEqual([])
    expect(glitch(42, .6)).toEqual(glitch(42, .6))
    expect(glitch(42, .6)).not.toEqual(glitch(43, .6))
    expect(glitch(42, 1).length).toBeGreaterThan(glitch(42, .6).length)
  })
})
