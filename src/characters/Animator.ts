import type { Character } from './Character'
import type { Rig } from './Rig'
import { STEP } from '../config'
import type { Expression } from './Face'

export class Spring {
  x=0
  v=0
  tick(goal:number,k=133,drag=13) {
    this.v+=((goal-this.x)*k-drag*this.v)*STEP
    return this.x+=this.v*STEP
  }
}
export class Animator {
  private phase=0
  private blink=Math.random()*3
  private nod=new Spring()
  private swing=new Spring()
  private tilt=new Spring()
  readonly squash=new Spring()
  reaction?: Expression
  reactTime=0
  shake=0
  constructor(readonly rig: Rig) {}
  react(face:Expression,time:number) {this.reaction=face;this.reactTime=time}
  update(c:Character,t:number) {
    const {pose,parts,face}=this.rig
    const [,head,left,right]=parts
    const stride=Math.min(1,Math.hypot(c.v.x,c.v.z)/4.5)
    const moving=stride>.08
    const swim=c.swimming
    const fall=!c.grounded && c.v.y < -5 && !swim
    const carry=c.heldBy?.lifting
    const sneak=c.input.crouch
    const emote=c.emote
    const seated=emote==='sit'
    const dance=emote==='dance'
    this.phase+=STEP*(swim?9:4+stride*10)
    this.reactTime-=STEP
    this.blink-=STEP
    this.shake=Math.max(0,this.shake-STEP)
    if (this.blink<-.13) this.blink=2+Math.random()*4
    const beat=Math.sin(this.phase)
    const gait=beat*Math.sqrt(stride)
    const spring=this.squash.tick(0,240,14)
    const lean=this.tilt.tick(c.turn*.31)
    const nod=this.nod.tick(-c.v.y*.034-c.acceleration*.038,110,11)
    const arm=this.swing.tick(gait*.8,220,13)
    const idle=Math.sin(t*2.85+c.id*2)
    const look=Math.sin(t*1.75)*Math.max(0,Math.sin(.7*t+c.id))
    pose.scale.set(1-spring*.42,1+spring,1-spring*.42)
    pose.position.y=spring*.47+(seated?-.26:sneak?-.135:swim?.025*idle:Math.abs(gait)*.069+idle*.009)
    pose.rotation.set(swim?.87:sneak?.36:stride*.15+Math.min(.18,c.acceleration*.025),
      this.shake*Math.sin(t*49),dance?.3*Math.sin(t*10):carry?.21*Math.sin(t*17):lean)
    head.rotation.set(nod-(swim?.77:sneak?.28:stride*.11)+idle*.023,
      moving||emote||carry?lean*.48:look*.49,-lean*.52+idle*.048)
    for(let j=0;j<2;j++) {
      const s=j?1:-1,leg=parts[4+j],hand=parts[2+j]
      leg.rotation.x=seated?-1.5:carry?s*Math.sin(t*18):swim?s*beat*.49:
        dance?s*Math.sin(t*10)*.68:c.hanging?.38:c.grounded?s*gait*.89+(sneak?-.52:0):s*.52
      hand.rotation.set(-s*arm+nod*.65,0,s*(.2+stride*.15))
      if(swim) hand.rotation.set(-1.35+s*beat,0,s*(.77+.56*Math.cos(this.phase)))
      else if (c.lifting||c.hanging) hand.rotation.set(-2.75,0,s*.12)
      else if(c.held || seated) hand.rotation.x=-1.21
      else if(fall||carry||dance) hand.rotation.z=s*(2.24+.63*Math.sin(t*(dance?10:22)+j))
      else if(!c.grounded) hand.rotation.z=s*1.19
    }
    if (emote==='wave') right.rotation.z=2.44+.43*Math.sin(t*15)
    if (emote==='point') right.rotation.x=-1.61
    if (emote==='high-five') {
      const clap=c.slap>0?Math.sin(Math.PI*c.slap/.55):0
      right.rotation.set(-2.5+.87*clap,-.47,0)
      left.rotation.z=-.55
      pose.rotation.x+=clap*.36
    }
    face.set(this.reactTime>0 && this.reaction ? this.reaction : fall?'scared':carry||dance?'laugh':
      this.blink<0?'blink':seated?'sleepy':emote?'happy':sneak?'determined':c.v.y>4?'surprised':'neutral')
  }
}
