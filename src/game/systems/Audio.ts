import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { audio } from '../../assets/manifest'
import { save } from './Save'

export function impact(strong = false) {
  if (save.settings.haptics && Capacitor.getPlatform() === 'android') {
    void Haptics.impact({ style: strong ? ImpactStyle.Heavy : ImpactStyle.Light }).catch(() => {})
  }
}

type Channel = 'music' | 'ambient'
interface Track {
  channel:Channel
  key:string
  element:HTMLAudioElement
  gain:GainNode
}
interface Position { x:number,y:number,z:number }

class Soundscape {
  private context?:AudioContext
  private tracks=new Set<Track>()
  private buffers=new Map<string,Promise<AudioBuffer|undefined>>()
  private requested:Record<Channel,string>={music:'',ambient:''}
  private paused=false

  unlock() {
    if(!window.AudioContext) return
    if(!this.context) {
      this.context=new AudioContext()
      this.loop('music',this.requested.music)
      this.loop('ambient',this.requested.ambient)
    }
    if(!this.paused) this.pause(false)
  }
  private volume(channel:Channel) {
    return channel==='music'?save.settings.music:save.settings.sfx*.48
  }
  refresh() {
    for(const track of this.tracks) {
      track.gain.gain.setTargetAtTime(this.volume(track.channel),this.context!.currentTime,.05)
    }
  }
  loop(channel:Channel,key='',fade=1.2) {
    this.requested[channel]=key
    const ctx=this.context
    if(!ctx) return
    const time=ctx.currentTime
    for(const old of this.tracks) {
      if(old.channel!==channel) continue
      if(old.key===key) return
      this.tracks.delete(old)
      const level=old.gain.gain
      level.cancelScheduledValues(time)
      level.setValueAtTime(level.value,time)
      level.linearRampToValueAtTime(0,time+fade)
      setTimeout(()=>{
        old.element.pause()
        old.element.removeAttribute('src')
        old.element.load()
        old.gain.disconnect()
      },fade*1000+50)
    }
    if(!key) return
    const element=new Audio('assets/'+audio[channel][key])
    element.loop=true
    const gain=ctx.createGain()
    ctx.createMediaElementSource(element).connect(gain).connect(ctx.destination)
    gain.gain.setValueAtTime(0,time)
    gain.gain.linearRampToValueAtTime(this.volume(channel),time+fade)
    this.tracks.add({channel,key,element,gain})
    if(!this.paused) void element.play().catch(()=>{})
  }
  listener(p:Position,f:Position) {
    const l=this.context?.listener
    if(!l) return
    if(!l.positionX) {
      l.setPosition(p.x,p.y,p.z)
      l.setOrientation(f.x,f.y,f.z,0,1,0)
      return
    }
    l.positionX.value=p.x
    l.positionY.value=p.y
    l.positionZ.value=p.z
    l.forwardX.value=f.x
    l.forwardY.value=f.y
    l.forwardZ.value=f.z
  }
  private route(ctx:AudioContext,pos?:Position) {
    if(!pos) return ctx.destination
    const panner=ctx.createPanner()
    panner.refDistance=4.5
    panner.setPosition(pos.x,pos.y,pos.z)
    panner.connect(ctx.destination)
    return panner
  }
  sfxAt(key:string,position:Position) { void this.sfx(key,{...position}) }
  async sfx(key:string,position?:Position) {
    const ctx=this.context
    if(!ctx||!save.settings.sfx||!audio.sfx[key]) return
    let load=this.buffers.get(key)
    if(!load) {
      load=fetch('assets/'+audio.sfx[key]).then(async response=>{
        if(response.ok) return ctx.decodeAudioData(await response.arrayBuffer())
      }).catch(()=>undefined)
      this.buffers.set(key,load)
    }
    const buffer=await load
    if(!buffer) return
    const source=ctx.createBufferSource(),gain=ctx.createGain()
    source.buffer=buffer
    source.playbackRate.value=.95+Math.random()*.1
    gain.gain.value=save.settings.sfx
    const output=this.route(ctx,position)
    source.connect(gain).connect(output)
    if(key==='voices') {
      const delay=ctx.createDelay(),echo=ctx.createGain()
      delay.delayTime.value=.32
      echo.gain.value=.42
      gain.connect(delay).connect(echo).connect(output)
    }
    source.start()
  }
  giggle(p:Position) {
    const ctx=this.context
    if(!ctx) return
    const output=this.route(ctx,p)
    for(let n=0;n<3;n++) {
      const note=ctx.createOscillator(), gain=ctx.createGain(), at=ctx.currentTime+n*.105
      note.frequency.setValueAtTime(655-n*49,at)
      note.frequency.exponentialRampToValueAtTime(400,at+.09)
      gain.gain.setValueAtTime(.078*save.settings.sfx,at)
      gain.gain.exponentialRampToValueAtTime(.0001,at+.1)
      note.connect(gain).connect(output)
      note.start(at)
      note.stop(at+.1)
    }
  }
  pause(paused:boolean) {
    this.paused=paused
    if(paused) void this.context?.suspend()
    else void this.context?.resume()
    for(const {element} of this.tracks) {
      if(paused) element.pause()
      else void element.play().catch(()=>{})
    }
  }
}
export const sound=new Soundscape()
