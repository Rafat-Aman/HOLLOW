import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Character } from '../src/characters/Character'
import { MOVE, STEP } from '../src/config'
import { Intent } from '../src/controllers/InputSource'
import { Kit } from '../src/world/Kit'

// Keep the real scene and physics in Node, without creating canvases.
vi.mock('../src/ui/dom',()=>({}))
vi.mock('../src/render/Art',async importOriginal=>({
  ...await importOriginal<typeof import('../src/render/Art')>(),
  texture:()=>new T.Texture(),
  Art:class {
    tile() {return new T.Texture()}
    light() {return new T.Sprite()}
    toon() {return new T.MeshToonMaterial()}
    outlined(geometry:T.BufferGeometry,material:T.Material) {return new T.Mesh(geometry,material)}
    blob() {return ()=>{}}
  },
}))

describe('Getting out of the water',()=>{
  beforeAll(async()=>{await R.init()})
  let kit:Kit
  afterEach(()=>kit.dispose())

  /** A pool (water at 0, x −3 … 3, bed at −2) with a bank `lip` above the water from x 3 on. */
  function swimmer(lip:number) {
    kit=new Kit()
    kit.wall(0,-2.5,0,10,1,10)
    kit.wall(11.5,(lip-3)/2,0,17,lip+3,10)
    kit.pool(0,0,6,10,0)
    kit.finish()
    const friend=new Character(0,kit,new Intent(),new T.Vector3(0,.15,0))
    let time=0
    const tick=(frames:number)=>{
      for(let j=0;j<frames;j++) {
        time+=STEP
        friend.tick(time)
        friend.input.clearEdges()
        kit.step(time,[friend])
        kit.physics.step()
      }
    }
    tick(30)
    return {friend,tick}
  }

  for(const lip of [.3,.6,.95]) it(`hauls a swimmer onto a bank ${lip} m above the water`,()=>{
    const {friend,tick}=swimmer(lip)
    expect(friend.swimming).toBe(true)
    friend.input.x=1
    tick(120)
    friend.input.x=0
    tick(30)
    expect(friend.swimming).toBe(false)
    expect(friend.p.x).toBeGreaterThan(3.3)
    expect(friend.p.y-MOVE.half).toBeCloseTo(lip,1)
  })

  it('leaves a wall too high to climb alone',()=>{
    const {friend,tick}=swimmer(1.5)
    friend.input.x=1
    tick(240)
    expect(friend.p.x).toBeLessThan(3)
    expect(friend.p.y).toBeLessThan(.6)
  })

  it('hops on jump in open water and lands back in it',()=>{
    const {friend,tick}=swimmer(.6)
    friend.input.pressed=friend.input.jump=true
    tick(1)
    friend.input.jump=false
    let top=0
    for(let i=0;i<30;i++) {
      tick(1)
      top=Math.max(top,friend.p.y)
    }
    expect(top).toBeGreaterThan(.8)
    tick(90)
    expect(friend.swimming).toBe(true)
  })
})
