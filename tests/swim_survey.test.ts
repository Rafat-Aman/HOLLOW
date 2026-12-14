import { it, vi } from 'vitest'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Character } from '../src/characters/Character'
import { MOVE, STEP } from '../src/config'
import { Intent } from '../src/controllers/InputSource'
import { down, Group } from '../src/physics/World'
import type { Kit } from '../src/world/Kit'

vi.mock('../src/ui/dom',()=>({}))
vi.mock('../src/render/Art',async importOriginal=>({
  ...await importOriginal<typeof import('../src/render/Art')>(),
  texture:()=>new T.Texture(),
  Art:class {
    glow=new T.Texture()
    tile() {return new T.Texture()}
    light() {return new T.Sprite()}
    toon() {return new T.MeshToonMaterial()}
    outlined(geometry:T.BufferGeometry,material:T.Material) {return new T.Mesh(geometry,material)}
    blob() {return ()=>{}}
  },
}))

function point(x:number,z:number) {
  return `(${x.toFixed(1)},${z.toFixed(1)})`
}

function survey(area:Kit) {
  const {physics}=area
  physics.step()
  const friend=new Character(0,area,new Intent(),new T.Vector3(0,-200,0))
  let time=0
  function tick(frames:number) {
    for(let i=0;i<frames;i++) {
      time+=STEP
      friend.tick(time)
      friend.input.clearEdges()
      physics.step()
    }
  }

  for(const water of area.water) {
    const {collider,level}=water
    const c=collider.translation(),h=collider.halfExtents()!
    const label=`${area.id} pool ${point(c.x,c.z)}`
    const out=()=>!friend.swimming && friend.p.y-MOVE.half>level-.15
    function press(dx:number,dz:number) {
      friend.input.x=dx*.8
      friend.input.z=dz*.8
      // Keep pressing through the shallows and any airborne part of a haul-out.
      let against=''
      for(let i=0;i<7/STEP;i++) {
        tick(1)
        const d=friend.deterrent
        if(d && d.push.x*dx+d.push.z*dz<0) against=d.id
        if(friend.grounded && friend.p.y-MOVE.half>level) break
      }
      friend.input.x=friend.input.z=0
      tick(30)
      return against
    }
    if(water.current) {
      if(area.id==='1a' && c.z===-81) {
        for(const dz of [1,-1]) {
          time=0
          friend.place(new T.Vector3(8.5,level+.1,-81),0)
          tick(10)
          press(0,dz)
          console.log(`${label} stream ${dz>0?'south':'north'} (current): ${out()?'out':'stuck'} at ${point(friend.p.x,friend.p.z)}`)
        }
        continue
      }
      console.log(label+' skipped (current)')
      continue
    }
    const ground=(x:number,z:number)=>{
      // Avoid vertical rays exactly on heightfield grid lines, which can miss the bed.
      const hit=physics.ray(new T.Vector3(x+.001,level+1.4,z+.001),down,12,Group.world)
      return hit?1.4-hit.timeOfImpact:NaN
    }
    const stuck:string[]=[]
    let total=0
    for(const [dx,dz] of [[0,-1],[0,1],[-1,0],[1,0]]) {
      const length=2*(dx?h.z:h.x),width=2*(dx?h.x:h.z)
      for(let s=.75;s<length-.5;s+=1.5) {
        const x=c.x+(dx?dx*h.x:s-h.x),z=c.z+(dz?dz*h.z:s-h.z)
        const bank=ground(x+dx*.6,z+dz*.6)
        if(!(bank>=.15 && bank<=1.05)) continue
        // Find deep water along the inward normal, within swimming distance of this edge.
        const limit=Math.min(width,7*MOVE.swim*.8)
        let k=1
        while(k<limit) {
          // Compare to the nearest millimetre on beds nominally 1.1 m deep.
          if(Math.round(-1000*ground(x-dx*k,z-dz*k))>=1100) break
          k+=.5
        }
        if(k>=limit) continue
        friend.place(new T.Vector3(x-dx*k,level+.1,z-dz*k),0)
        tick(30)
        if(!friend.swimming) continue
        total++
        const against=press(dx,dz)
        if(out()) continue
        const p=friend.p
        // A low sample outside the pool can lie behind a much taller wall.
        const wall=physics.ray(new T.Vector3(p.x,level+1.1,p.z),new T.Vector3(dx,0,dz),1.5,Group.world)
        const obstacle=wall?` ${R.ShapeType[wall.collider.shapeType()]} at +1.1m, ${wall.timeOfImpact.toFixed(2)}m ahead`:''
        const ahead=[.5,1,1.5].map(d=>ground(p.x+dx*d,p.z+dz*d).toFixed(2))
        stuck.push(`  stuck edge ${point(x,z)} bank ${bank.toFixed(2)} start ${k}m in -> ${point(p.x,p.z)}`+
          ` feet ${(p.y-MOVE.half-level).toFixed(2)} ground ahead ${ahead.join(',')}${obstacle}`+
          (against?` opposing push ${against}`:''))
      }
    }
    console.log([`${label}: ${total-stuck.length}/${total} out`,...stuck].join('\n'))
  }
}

it.skipIf(process.env.SURVEY!=='1')('swim survey',async()=>{
  await R.init()
  const areas=[
    async()=>new (await import('../src/chapters/ch1')).Chapter1('1a'),
    async()=>new (await import('../src/chapters/ch2')).Chapter2('2a'),
    async()=>new (await import('../src/chapters/ch3')).Chapter3('3a'),
    async()=>new (await import('../src/chapters/ch6')).Chapter6('6a'),
    async()=>new (await import('../src/chapters/ch7')).Chapter7('7a'),
  ]
  for(const make of areas) {
    const area=await make()
    try {survey(area)} finally {area.dispose()}
  }
},180000)
