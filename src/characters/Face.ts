import * as T from 'three'
import { texture, type Brush } from '../render/Art'

const faces = ['neutral','blink','happy','laugh','surprised','scared','determined','dizzy','sleepy'] as const
export type Expression = typeof faces[number]
const features: Brush = c => {
  c.lineWidth = 8
  c.lineCap = 'round'
  c.strokeStyle = '#3b2230'
  faces.forEach((name,i) => {
    c.save()
    c.translate((i%3)*256+128,Math.floor(i/3)*256+128)
    const disc = (x:number,y:number,w:number,h:number,color='#3b2230') => {
      c.fillStyle=color
      c.beginPath()
      c.ellipse(x,y,w,h,0,0,Math.PI*2)
      c.fill()
    }
    for (const side of [-1,1]) {
      const x=side*52
      disc(x*1.19,25,22,10,'#ff6e7277')
      if (name==='dizzy') {
        c.beginPath()
        for(let j=0;j<13;j+=.2) c.lineTo(x+1.8*j*Math.sin(j),-6+1.8*j*Math.cos(j))
        c.stroke()
      } else if (['happy','laugh','blink','sleepy'].includes(name)) {
        c.beginPath()
        c.moveTo(x-16,0)
        c.quadraticCurveTo(x,name==='blink'?0:name==='sleepy'?14:-26,x+16,0)
        c.stroke()
      } else {
        disc(x,-6,15,name==='scared'?26:21)
        disc(x-4,-14,6,7,'white')
        if (name==='determined'||name==='scared') {
          c.beginPath()
          c.moveTo(x-side*18,-38)
          c.lineTo(x+side*16,name==='scared'?-27:-51)
          c.stroke()
        }
      }
    }
    if (['laugh','surprised','scared'].includes(name)) {
      disc(0,39,name==='laugh'?26:14,18)
      disc(0,47,11,6,'#ff9190')
    } else {
      c.beginPath()
      c.moveTo(-15,30)
      c.quadraticCurveTo(0,name==='dizzy'?18:47,15,30)
      c.stroke()
    }
    c.restore()
  })
}

export class Face {
  private atlas = texture('friend_faces',features,768)
  private current = -1
  readonly mesh: T.Mesh
  constructor() {
    this.atlas.repeat.set(.33,.33)
    const plane = new T.PlaneGeometry(.46,.39,12,8)
    const p = plane.attributes.position
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i)-.043
      p.setXYZ(i,x,y,.06 + .262*Math.sqrt(Math.max(.02,1-(x/.31)**2-(y/.29)**2)))
    }
    this.mesh = new T.Mesh(plane,new T.MeshBasicMaterial({map:this.atlas,transparent:true,depthWrite:false}))
    this.set('neutral')
  }
  set(expression: Expression) {
    const i=faces.indexOf(expression)
    if (i===this.current) return
    this.current=i
    this.atlas.offset.set((i%3)/3+.0015,(2-Math.floor(i/3))/3+.0015)
  }
}
