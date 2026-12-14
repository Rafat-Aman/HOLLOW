import { Intent } from './InputSource'
import { emotes } from '../social/Emotes'
import { save } from '../game/systems/Save'
import { CAMERA } from '../config'
import type { Camera } from '../render/Camera'

const bindings:Record<string,string> = {
  KeyW:'forward',KeyS:'back',KeyA:'left',KeyD:'right',Space:'jump',KeyE:'interact',
  KeyF:'grab',KeyC:'crouch',KeyG:'flop',KeyH:'shout',KeyQ:'photo',ShiftLeft:'slow',ShiftRight:'slow',
  ArrowLeft:'turn-left',ArrowRight:'turn-right',ArrowUp:'turn-up',ArrowDown:'turn-down',
}
export function action(code:string) {
  return /^Digit[1-6]$/.test(code)?emotes[Number(code[5])-1]:bindings[code]
}
export function mapMove(input:Intent,x:number,z:number,yaw:number) {
  const n=Math.max(1,Math.hypot(x,z))
  input.x=(x*Math.cos(yaw)-z*Math.sin(yaw))/n
  input.z=(z*Math.cos(yaw)+x*Math.sin(yaw))/n
}

export class LocalInput {
  readonly input=new Intent()
  private held=new Set<string>()
  private events=new AbortController()
  private stickX=0
  private stickZ=0
  active=true
  constructor(private camera:Camera,private onLockExit:()=>void) {
    const opts={signal:this.events.signal}
    window.addEventListener('keydown',e=>{
      const key=action(e.code)
      if(!this.active||!key) return
      e.preventDefault()
      if(!e.repeat) this.press(key)
    },opts)
    window.addEventListener('keyup',e=>this.release(action(e.code)),opts)
    window.addEventListener('pointerdown',e=>{
      if(!this.active||e.pointerType!=='mouse'||!(e.target instanceof HTMLCanvasElement) || e.target.parentElement?.id!=='game') return
      if(!document.pointerLockElement) {
        const req=e.target.requestPointerLock?.()
        req?.catch?.(()=>{})
      }
      if(e.button===2) this.press('grab')
      if(e.button===0) this.press('toss')
    },opts)
    window.addEventListener('pointerup',e=>{
      if(e.pointerType==='mouse'&&e.button===2) this.release('grab')
    },opts)
    document.addEventListener('mousemove',e=>{
      if(this.active && (document.pointerLockElement||e.buttons===1)) this.look(e.movementX,e.movementY)
    },opts)
    document.addEventListener('pointerlockchange',()=>{
      if(this.active&&!document.pointerLockElement) this.onLockExit()
    },opts)
  }
  press(name:string) {
    if(!this.active) return
    const i=this.input
    this.held.add(name)
    switch(name) {
      case 'jump':i.pressed=i.jump=true;break
      case 'crouch':i.crouch=!i.crouch;break
      case 'grab':i.grab=true;break
      case 'photo':case 'shout':case 'interact':case 'flop':case 'toss':i[name]=true;break
      default: i.emote=emotes.find(key=>key===name)??i.emote
    }
  }
  release(name:string) {
    this.held.delete(name)
    if(name==='jump'||name==='grab') this.input[name]=false
  }
  look(dx:number,dy:number,touch=false) {
    const s=save.settings
    const k=s.sensitivity*(touch?2.65/innerHeight:.0028)
    this.camera.look(dx*k,dy*k*(s.invertY?-1:1))
  }
  stick(x:number,z:number) {this.stickX=x;this.stickZ=z}
  sample() {
    const h=this.held
    this.input.slow=h.has('slow')
    const turn=CAMERA.keys/60*save.settings.sensitivity
    const tx=Number(h.has('turn-right'))-Number(h.has('turn-left')),ty=Number(h.has('turn-down'))-Number(h.has('turn-up'))
    if(tx||ty) this.camera.look(tx*turn,ty*turn*.6*(save.settings.invertY?-1:1))
    mapMove(this.input,this.stickX+Number(h.has('right'))-Number(h.has('left')),
      this.stickZ+Number(h.has('back'))-Number(h.has('forward')),this.camera.yaw)
  }
  pause() {
    this.active=false
    document.exitPointerLock?.()
    this.held.clear()
    this.stick(0,0)
    this.input.jump=this.input.grab=false
    this.input.clearEdges()
  }
  dispose() { this.pause();this.events.abort() }
}
