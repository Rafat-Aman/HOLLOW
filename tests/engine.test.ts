import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Chapter5 } from '../src/chapters/ch5'
import { Character } from '../src/characters/Character'
import { MOVE, STEP } from '../src/config'
import { Intent } from '../src/controllers/InputSource'
import { down, Group } from '../src/physics/World'
import { take, toss } from '../src/social/Grab'
import { Companion, stepCompanion } from '../src/world/Companion'
import { hears } from '../src/world/Guard'
import { impact, Kit } from '../src/world/Kit'
import { Town } from '../src/world/Town'

// Keep the real scene and physics in Node, without creating canvases.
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

const origin={x:0,z:0}
it('hears sounds in any direction up to the radius',()=>{
  expect(hears(origin,{x:-3,z:4},5)).toBe(true)
  expect(hears(origin,{x:-3,z:4.01},5)).toBe(false)
})

it('requires both a hard speed drop and downward motion on the previous tick',()=>{
  const still=new T.Vector3()
  expect(impact(new T.Vector3(4,-3,0),still)).toBe(true)
  expect(impact(new T.Vector3(0,-6,0),new T.Vector3(0,2,0))).toBe(false)
  expect(impact(new T.Vector3(0,-2,8),still)).toBe(false)
  expect(impact(new T.Vector3(0,6,0),still)).toBe(false)
})

describe('companion route',()=>{
  const start={...origin,index:0,waited:0}
  it('slows down beyond 9 m and stops at the last waypoint',()=>{
    const route=[origin,{x:0,z:6}]
    expect(stepCompanion(route,start,1,{x:0,z:-9}).z).toBeCloseTo(2.6)
    expect(stepCompanion(route,start,1,{x:0,z:-10}).z).toBeCloseTo(1.6)
    expect(stepCompanion(route,start,1,{x:0,z:10}).z).toBeCloseTo(2.6)
    expect(stepCompanion(route,start,5,origin)).toMatchObject({z:6,walking:false})
  })
  it('waves until the leader comes within 4 m',()=>{
    const route=[origin,{x:5,z:0,wait:'leader',wave:true},{x:10,z:0}] as const
    const waiting=stepCompanion(route,start,3,origin)
    expect(waiting).toMatchObject({x:5,walking:false,waving:true})
    expect(stepCompanion(route,waiting,1,{x:1,z:0})).toMatchObject({x:7.6,walking:true,waving:false})
  })
  it('counts only time at the waypoint toward a timed wait',()=>{
    const route=[origin,{x:2.6,z:0,wait:2,wave:true},{x:8,z:0}]
    const waiting=stepCompanion(route,start,2,origin)
    expect(waiting).toMatchObject({x:2.6,waited:1,waving:true})
    expect(stepCompanion(route,waiting,1.5,origin).x).toBeCloseTo(3.9)
  })
})

describe('area mechanics',()=>{
  let kit:Kit
  beforeAll(async()=>{await R.init()})
  beforeEach(()=>{kit=new Kit()})
  afterEach(()=>kit.dispose())

  it('only adds colliders for solid houses and reports the walkable summit in world space',()=>{
    const town=new Town(kit)
    expect(town.houses([[0,0,1,0]])[0].top).toBeCloseTo(3.95)
    expect(kit.physics.world.colliders.len()).toBe(0)
    kit.at(10,2,4)
    const [roof]=town.houses([[1,2,1,.4]],{solid:true})
    expect(roof).toMatchObject({x:11,z:6,radius:2.1})
    expect(roof.top).toBeCloseTo(2.45+.45*roof.radius)
    kit.physics.step()
    expect(kit.physics.world.colliders.len()).toBe(2)
    const hit=kit.physics.ray({x:11,y:6,z:6},down,6,Group.camera)!
    expect(6-hit.timeOfImpact).toBeCloseTo(roof.top)
    expect(kit.physics.ray({x:12.7,y:6,z:6},down,6)!.normal.y).toBeGreaterThan(MOVE.slopeCos)
    expect(kit.physics.ray({x:8,y:1,z:6},{x:1,y:0,z:0},3)!.timeOfImpact).toBeCloseTo(1.95)
  })

  it('resumes the interrupted patrol after inspecting a fixed sound location',()=>{
    const guard=kit.guard({path:[[0,0],[5,0]],speed:1})
    guard.update(2,undefined)
    const at=new T.Vector3(2,0,3)
    kit.noise(at)
    at.z=9
    expect(guard.update(1,{p:new T.Vector3(2,.57,3),input:{crouch:false}})).toBe(true)
    expect(guard.p.z).toBe(1)
    kit.noise(new T.Vector3(2,0,4))
    guard.update(1,undefined)
    expect(guard.p.z).toBe(2)
    guard.update(4,undefined)
    guard.update(2,undefined)
    expect(guard.p).toEqual(new T.Vector3(2,0,0))
    guard.update(1,undefined)
    expect(guard.p.x).toBe(3)
  })

  it('returns a redirected standing guard to the original post and facing',()=>{
    const guard=kit.guard({path:[[0,0]],speed:1,yaw:1,look:0})
    guard.investigate({x:0,z:3})
    guard.update(1,undefined)
    guard.investigate({x:3,z:1})
    guard.update(2,undefined)
    guard.update(1,undefined)
    expect(guard.yaw).toBeGreaterThan(Math.PI/2)
    guard.update(3,undefined)
    guard.update(3,undefined)
    guard.update(STEP,undefined)
    expect(guard.p).toEqual(new T.Vector3())
    expect(guard.yaw).toBe(1)
  })

  it.each([4,5])('ignores settling props and respects Chapter %i impact behaviour',chapter=>{
    kit.chapter=chapter
    const prop=kit.prop('crate',1,2)
    const noise=vi.spyOn(kit,'noise')
    function land(t:number) {
      prop.motion.v.y=-7
      kit.step(t,[])
      prop.motion.v.y=0
      kit.step(t+STEP,[])
    }
    land(100)
    expect(noise).not.toHaveBeenCalled()
    for(let i=2;i<60;i++) kit.step(100+i*STEP,[])
    land(101)
    if(chapter===4) expect(noise).not.toHaveBeenCalled()
    else expect(noise).toHaveBeenCalledExactlyOnceWith(prop.p)
  })

  it('stands until started and finishes on arrival even with a final wait',()=>{
    const guide=new Companion(kit,kit.scene,[origin,{x:-2,z:0,wait:3,wave:true}])
    const leader={p:new T.Vector3()}
    guide.update(1,leader)
    expect(guide.p.x).toBe(0)
    expect(guide.done).toBe(false)
    guide.start()
    guide.update(1,leader)
    expect(guide.p.x).toBe(-2)
    expect(guide.done).toBe(true)
  })
})

describe('Chapter 5 crossings',()=>{
  let area:Chapter5
  beforeAll(async()=>{await R.init()})
  beforeEach(()=>{area=new Chapter5('5b')})
  afterEach(()=>area.dispose())

  function player(x:number,z:number) {
    const input=new Intent()
    const leader=new Character(0,area,input,new T.Vector3(x,.65,z))
    let time=0
    function tick(frames=1) {
      for(let i=0;i<frames;i++) {
        time+=STEP
        leader.tick(time)
        input.clearEdges()
        area.step(time,[leader])
        area.physics.step()
      }
    }
    tick(90)
    return {leader,input,tick}
  }

  it('can jump the steps, walk the moving deck and descend the far side',()=>{
    const {leader,input,tick}=player(24,-44)
    for(const z of [-54,-70]) {
      const roof=area.physics.ray({x:24,y:6,z},down,6,Group.world)!
      expect(6-roof.timeOfImpact).toBeCloseTo(3.395)
    }
    input.z=-1
    let crossed=false
    for(let i=0;i<780 && leader.p.z>-78;i++) {
      // Jump against each riser. Walk normally once on the cap.
      if(leader.grounded && leader.p.z>-53 && Math.abs(leader.v.z)<.1) input.jump=input.pressed=true
      tick()
      if(Math.abs(leader.p.z+62)<.1 && leader.p.y>3) crossed=true
    }
    expect(crossed).toBe(true)
    expect(leader.p.z).toBeLessThanOrEqual(-78)
    expect(leader.doll).toBeUndefined()
    expect(area.alerts).toHaveLength(0)
  })

  it('draws the west guard east with a normal crate throw',()=>{
    const {leader,tick}=player(-19,-50.9)
    const crate=area.loose.find(p=>Math.abs(p.p.x+19)<.1)!
    const guard=area.guards.find(g=>g.p.x===-26)!
    take(leader,crate)
    tick(45)
    expect(guard.p.x).toBe(-26)
    toss(leader,new T.Vector3(0,-.24,-1))
    tick(180)
    expect(crate.p.z).toBeLessThan(-55)
    expect(guard.p.x).toBeGreaterThan(-24)
    expect(guard.p.z).toBeGreaterThan(-62)
  })
})
