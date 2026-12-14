import { MathUtils as T, Vector3 } from 'three'
import { canvas, paintAsset } from '../render/Art'
import { images } from '../assets/manifest'
import { COLORS,NAMES } from '../config'
import { element, root } from './dom'
import { persist,save } from '../game/systems/Save'
import type { Character } from '../characters/Character'
import type { LocalInput } from '../controllers/LocalInput'
import type { Camera } from '../render/Camera'

const names=['jump','grab','toss','interact','photo','crouch','emote','wave','point','high-five','dance','shout','flop','sit','headlamp','pause']
const glyphs=['↑','✋','↗','☞','◉','↓','☺','✋','☞','✋','♫','!','✧','⌞','☼','Ⅱ']
const legacy=[0,1,4,1,2,3,-1,-1,-1,-1,-1,-1,-1,-1,-1,5]
function icons() {
  const strip=canvas(1024,64,c=>{
    c.font='bold 43px sans-serif'
    c.fillStyle='#fff8dd'
    c.textAlign='center'
    glyphs.forEach((g,i)=>c.fillText(g,i*64+32,47))
  })
  const views=new Map<number,HTMLCanvasElement>()
  const refresh=()=>views.forEach((view,i)=>{
    const ctx=view.getContext('2d')!
    ctx.clearRect(0,0,64,64)
    ctx.drawImage(strip,i*64,0,64,64,0,0,64,64)
  })
  paintAsset('icons3d',strip,refresh,()=>{
    const old=canvas(512,64,()=>{})
    paintAsset('icons',old,()=>{
      const ctx=strip.getContext('2d')!
      legacy.forEach((source,i)=>{
        if(source<0) return
        ctx.clearRect(i*64,0,64,64)
        ctx.drawImage(old,source*64,0,64,64,i*64,0,64,64)
      })
      refresh()
    })
  })
  return (name:string)=>{
    const view=canvas(64,64,()=>{})
    views.set(names.indexOf(name),view)
    refresh()
    return view
  }
}
export class HUD {
  readonly el=element(root,'div','hud')
  private hint=element(this.el,'div','help')
  private prompt=element(this.el,'div','prompt')
  private frame=element(this.el,'div','viewfinder')
  private goal=element(this.el,'div','objective')
  private count=element(this.el,'div','count')
  private subtitle=element(this.el,'div','caption')
  private captionTime=0
  private veil=element(this.el,'div','veil')
  private story=element(this.el,'div','story')
  private wheel=element(this.el,'div','wheel')
  private touch=element(this.el,'div','touch')
  private pads=new Map<string,HTMLButtonElement>()
  private bubbles=NAMES.map(()=>({el:element(this.el,'div','bubble'),left:0}))
  private ndc=new Vector3()
  private hintTime=save.seenControls?0:12
  private isTouch=navigator.maxTouchPoints>0
  constructor(input:LocalInput,pause:()=>void) {
    const icon=icons()
    this.touch.hidden=!this.isTouch
    const stick=element(this.touch,'div','stick'), knob=element(stick,'div','knob')
    // Every finger is tracked on its own, so walking, looking and pressing buttons all work at once.
    // A finger that presses an action button can also drag to turn the camera (like aiming in shooters).
    type Finger={kind:'move'|'look'|'pad'|'button',x:number,y:number,ox:number,oy:number,name?:string,drag:boolean}
    const fingers=new Map<number,Finger>()
    let moving=-1
    const end=(e:PointerEvent)=>{
      const f=fingers.get(e.pointerId)
      if(!f) return
      fingers.delete(e.pointerId)
      if(f.kind==='move') {
        moving=-1
        input.stick(0,0)
        knob.style.transform=''
        stick.classList.remove('active')
      }
      if(f.name) input.release(f.name)
    }
    const drag=(e:PointerEvent)=>{
      const f=fingers.get(e.pointerId)
      if(!f) return
      if(f.kind==='move') {
        const r=stick.getBoundingClientRect().width*.42
        const dx=(e.clientX-f.ox)/r,dz=(e.clientY-f.oy)/r
        const scale=Math.max(1,Math.hypot(dx,dz))
        knob.style.transform='translate('+dx/scale*98+'%,'+dz/scale*98+'%)'
        input.stick(dx/scale,dz/scale)
        return
      }
      if(f.kind==='button') return
      if(!f.drag && Math.hypot(e.clientX-f.ox,e.clientY-f.oy)<(f.kind==='pad'?14:2)) return
      f.drag=true
      input.look(e.clientX-f.x,e.clientY-f.y,true)
      f.x=e.clientX
      f.y=e.clientY
    }
    const track=(el:HTMLElement,e:PointerEvent,f:Finger)=>{
      el.setPointerCapture(e.pointerId)
      fingers.set(e.pointerId,f)
    }
    const listen=(el:HTMLElement)=>{
      el.onpointermove=drag
      el.onpointerup=el.onpointercancel=el.onlostpointercapture=end
    }
    const pad=(name:string,parent=this.touch)=>{
      const b=element(parent,'button','pad '+name)
      b.setAttribute('aria-label',name)
      b.append(icon(name))
      this.pads.set(name,b)
      b.onpointerdown=e=>{
        e.stopPropagation()
        const at={x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,drag:false}
        if(name==='pause') pause()
        else if(name==='emote') this.wheel.hidden=!this.wheel.hidden
        else {
          input.press(name)
          // Only the main action buttons steer the camera when dragged.
          track(b,e,{...at,kind:parent===this.touch?'pad':'button',name})
          if(parent===this.wheel) this.wheel.hidden=true
        }
      }
      listen(b)
      return b
    }
    pad('pause',this.el)
    for(const k of names.slice(0,7)) pad(k)
    this.wheel.hidden=true
    names.slice(7,15).forEach((name,i)=>{
      const b=pad(name,this.wheel), angle=Math.PI*i/4
      b.style.left=(170*Math.sin(angle)+215)+'px'
      b.style.top=(215-170*Math.cos(angle))+'px'
      element(b,'span','',name==='high-five'?'High five':name)
    })
    this.touch.onpointerdown=e=>{
      if(e.pointerType==='mouse') return
      this.wheel.hidden=true
      const at={x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,drag:false}
      if(e.clientX<innerWidth*.4 && moving===-1) {
        moving=e.pointerId
        stick.style.left=100*e.clientX/innerWidth+'%'
        stick.style.top=100*e.clientY/innerHeight+'%'
        stick.classList.add('active')
        track(this.touch,e,{...at,kind:'move'})
      } else track(this.touch,e,{...at,kind:'look'})
    }
    listen(this.touch)
    this.hint.textContent=this.isTouch?'Left thumb walks · Right thumb looks\nDrag a button to look while using it · Tap ☺ for tricks':
      'WASD move   ·   Mouse or arrows look   ·   Space jump\nHold F grab   ·   Click throw   ·   E interact\nG flop   ·   H shout   ·   C crouch   ·   Shift walk\n1–6 emotes   ·   Q photo   ·   Esc pause'
    if(!save.seenControls) {save.seenControls=true;persist()}
  }
  say(id:number,text:string,seconds=2.3) {
    const b=this.bubbles[id]
    b.left=seconds
    b.el.replaceChildren()
    element(b.el,'strong','',id?NAMES[id]:save.settings.nickname).style.color=COLORS[id]
    element(b.el,'span','',text)
  }
  message(text:string,seconds=2) {
    this.hint.textContent=text
    this.hintTime=seconds
  }
  objective(text:string) {
    this.goal.textContent=text
  }
  rocks(found:number,total:number) {
    this.count.textContent=total?'◆  '+found+' / '+total+'  pretty rocks':''
  }
  caption(text:string,seconds:number) {
    this.subtitle.textContent=text
    this.captionTime=seconds
  }
  /** Fade the screen to black (out) or back (in). Resolves when done. */
  fade(out:boolean,ms:number) {
    this.veil.style.transition='opacity '+ms+'ms'
    this.veil.style.opacity=out?'1':'0'
    return new Promise<void>(done=>setTimeout(done,ms))
  }
  /** A full-screen painted image (story panel or chapter card) with optional titles. */
  async panel(image:string,ms:number,title='',small='') {
    const asset=images.find(a=>a.key===image)
    this.story.replaceChildren()
    this.story.classList.toggle('quote',!asset)
    this.story.style.backgroundImage=asset?'url(assets/'+asset.path+')':''
    if(title||small) {
      const box=element(this.story,'div','titles')
      if(small) element(box,'small','',small)
      if(title) element(box,'h2','',title)
    }
    this.story.classList.add('shown')
    await new Promise(done=>setTimeout(done,ms))
    this.story.classList.remove('shown')
    await new Promise(done=>setTimeout(done,asset?500:900))
  }
  update(dt:number,party:Character[],camera:Camera,action:string) {
    const c=party[0]
    this.hintTime-=dt
    this.hint.hidden=this.hintTime<0||camera.photo
    this.frame.hidden=!camera.photo
    this.pads.get('toss')!.hidden=!c.held
    this.pads.get('interact')!.hidden=!action&&!camera.photo
    this.captionTime-=dt
    this.subtitle.hidden=this.captionTime<0
    this.pads.get('crouch')!.classList.toggle('lit',c.input.crouch)
    const prompt=camera.photo?(this.isTouch?'Tap hand to capture · Camera to close':'Click or E to capture · Q to close'):
      action?(this.isTouch?'Tap ✋  ·  '+action:'E  ·  '+action):
      c.hanging?'Jump to climb':c.held?(this.isTouch?'Tap throw':'Click to throw'):''
    if(this.prompt.textContent!==prompt) this.prompt.textContent=prompt
    for(let i=0;i<4;i++) {
      const b=this.bubbles[i]
      if(b.left<=0) continue
      b.left-=dt
      // Seated cutscenes may push the camera past the speakers. Keep their lines below the shot.
      const seated=c.area.held && party[i].emote==='sit'
      b.el.classList.toggle('seated',seated)
      if(seated) {
        b.el.hidden=b.left<=0
        b.el.style.left='50%'
        b.el.style.top='97%'
        continue
      }
      this.ndc.copy(party[i].p).y+=1.06
      this.ndc.project(camera.lens)
      b.el.hidden=camera.photo||b.left<=0||Math.abs(this.ndc.z)>1
      // Keep speech on screen even when the speaker is above or beside the view.
      b.el.style.left=T.clamp((this.ndc.x+1)*50,12,88)+'%'
      b.el.style.top=T.clamp((1-this.ndc.y)*50,18,92)+'%'
    }
  }
}
