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

  function start(x:number,y:number) {
    kit.finish()
    const friend=new Character(0,kit,new Intent(),new T.Vector3(x,y,0))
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

  /** A pool (water at 0, x −3 … 3, bed at −2) with a bank `lip` above the water from x 3 on. */
  function swimmer(lip:number) {
    kit=new Kit()
    kit.wall(0,-2.5,0,10,1,10)
    kit.wall(11.5,(lip-3)/2,0,17,lip+3,10)
    kit.pool(0,0,6,10,0)
    return start(0,.15)
  }

  function beach(degrees:number,downhill=false) {
    kit=new Kit()
    const grade=Math.tan(T.MathUtils.degToRad(degrees))
    kit.terrain(x=>T.MathUtils.clamp(x*grade,-2,.5),{width:40,depth:10,cols:160,rows:20})
    kit.pool(-10,0,20,10,0)
    return downhill?start(3,.5+MOVE.half):start(-1.35/grade,.11)
  }

  function channel(from:'shallow'|'deep') {
    kit=new Kit()
    // A shallow strip from x = −2 to 0, then a 0.95 m rise over 0.8 m.
    kit.terrain(x=>x<0?T.MathUtils.clamp(x+1.6,-2,-.4):Math.min(.55,-.4+x*.95/.8),
      {width:20,depth:10,cols:100,rows:20})
    kit.pool(-5,0,10,10,0)
    return from==='deep'?start(-4,.11):start(-1,MOVE.half-.4)
  }

  it('hauls a blocked wader onto a steep 0.55 m bank within two seconds',()=>{
    const {friend,tick}=channel('shallow')
    expect(friend.swimming).toBe(false)
    expect(friend.grounded).toBe(true)
    friend.input.x=.8
    tick(2/STEP)
    expect(friend.swimming).toBe(false)
    expect(friend.grounded).toBe(true)
    expect(friend.p.y-MOVE.half).toBeCloseTo(.55,1)
  })

  it('changes swimming at most twice pressing toward a steep bank from deep water',()=>{
    const {friend,tick}=channel('deep')
    expect(friend.swimming).toBe(true)
    friend.input.x=.8
    let changes=0
    for(let i=0;i<3/STEP;i++) {
      const wasWet=friend.swimming
      tick(1)
      if(friend.swimming!==wasWet) changes++
    }
    expect(changes).toBeLessThanOrEqual(2)
    expect(friend.swimming).toBe(false)
    expect(friend.grounded).toBe(true)
    expect(friend.p.y-MOVE.half).toBeCloseTo(.55,1)
  })

  for(const role of ['swimmer','wader']) it(`hauls a ${role} out at 45° against the current within three seconds`,()=>{
    kit=new Kit()
    const swimming=role==='swimmer'
    const depth=swimming?1.2:.45
    // The stream rises 1.75 m over 1.2 m. A shallow bed covers the foot of the slope for the wader.
    kit.terrain(x=>T.MathUtils.clamp(x*1.75/1.2-1.2,-depth,.55),
      {width:24,depth:24,cols:120,rows:24})
    kit.pool(-5,0,12,24,0,new T.Vector3(0,0,1.6))
    const {friend,tick}=start(-2,swimming?.11:MOVE.half-depth)
    expect(friend.swimming).toBe(swimming)
    expect(friend.grounded).toBe(!swimming)
    friend.input.x=.8*Math.SQRT1_2
    friend.input.z=-friend.input.x
    // The launch should carry us straight up the bank despite the upstream input.
    const collider=friend.body.collider(0)
    let frames=3/STEP
    while(frames>0 && collider.frictionCombineRule()!==R.CoefficientCombineRule.Min) {
      tick(1)
      frames--
    }
    expect(frames).toBeGreaterThan(0)
    expect(Math.abs(friend.v.z)).toBeLessThan(.1*friend.v.x)
    tick(frames)
    expect(friend.swimming).toBe(false)
    expect(friend.grounded).toBe(true)
    expect(friend.p.y-MOVE.half).toBeCloseTo(.55,1)
  })

  for(const degrees of [12,25]) it(`walks out up a ${degrees}° beach within four seconds`,()=>{
    const {friend,tick}=beach(degrees)
    expect(friend.swimming).toBe(true)
    friend.input.x=1
    for(let i=0;i<4/STEP;i++) {
      tick(1)
      expect(friend.body.collider(0).frictionCombineRule()).toBe(R.CoefficientCombineRule.Average)
    }
    expect(friend.swimming).toBe(false)
    expect(friend.grounded).toBe(true)
    expect(friend.p.y-MOVE.half).toBeGreaterThan(0)
  })

  it('reaches past a steep bank face to haul out onto its flat top',()=>{
    kit=new Kit()
    kit.terrain(x=>T.MathUtils.clamp(1.5*x,-2,.75),{width:20,depth:10,cols:80,rows:20})
    kit.pool(-5,0,10,10,0)
    const {friend,tick}=start(-3,.11)
    friend.input.x=1
    tick(150)
    expect(friend.grounded).toBe(true)
    expect(friend.p.y-MOVE.half).toBeCloseTo(.75,1)
  })

  it('keeps the previous state between the wading and swimming depths',()=>{
    kit=new Kit()
    kit.wall(0,-.5,0,10,1,10)
    const pool=kit.pool(0,0,10,10,.525)
    const {friend,tick}=start(0,MOVE.half)
    expect(friend.grounded).toBe(true)
    for(const [level,swimming] of [[.56,true],[.525,true],[.49,false],[.525,false]] as const) {
      pool.setLevel(level)
      tick(60)
      expect(friend.swimming).toBe(swimming)
      expect(friend.grounded).toBe(!swimming)
    }
  })

  it('runs on the bed in 0.3 m of water without drifting with the current',()=>{
    kit=new Kit()
    kit.wall(0,-.8,0,20,1,10)
    const pool=kit.pool(0,0,20,10,0,new T.Vector3(0,0,1))
    const {friend,tick}=start(0,MOVE.half-.3)
    expect(friend.swimming).toBe(false)
    friend.input.x=1
    tick(60)
    expect(friend.grounded).toBe(true)
    const speed=friend.v.x
    pool.remove()
    tick(30)
    expect(speed).toBeCloseTo(friend.v.x)
    expect(friend.p.z).toBeCloseTo(0)
  })

  it('floats above the bed and drifts with the current in 1 m of water',()=>{
    kit=new Kit()
    kit.wall(0,-1.5,0,10,1,10)
    kit.pool(0,0,10,10,0,new T.Vector3(0,0,1))
    const {friend,tick}=start(0,MOVE.half-1)
    tick(90)
    expect(friend.swimming).toBe(true)
    expect(friend.grounded).toBe(false)
    expect(friend.p.y).toBeCloseTo(.11,1)
    expect(friend.v.z).toBeCloseTo(1)
  })

  it('switches to swimming just once walking slowly down a 12° beach',()=>{
    const {friend,tick}=beach(12,true)
    friend.input.x=-1
    friend.input.slow=true
    let changes=0
    for(let i=0;i<7/STEP;i++) {
      const wasWet=friend.swimming
      tick(1)
      if(friend.swimming!==wasWet) changes++
    }
    expect(changes).toBe(1)
    expect(friend.swimming).toBe(true)
    expect(friend.p.x).toBeLessThan(-10)
  })

  it('releases the swimmer and lowers friction only during the haul-out',()=>{
    const {friend,tick}=swimmer(.6)
    const collider=friend.body.collider(0)
    friend.input.x=1
    for(let i=0;i<120 && friend.swimming;i++) tick(1)
    expect(collider.frictionCombineRule()).toBe(R.CoefficientCombineRule.Min)
    tick(1)
    expect(friend.swimming).toBe(false)
    tick(25)
    expect(collider.frictionCombineRule()).toBe(R.CoefficientCombineRule.Average)
  })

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
