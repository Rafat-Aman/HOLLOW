import type Phaser from 'phaser'
import { InputState } from '../game/controllers/InputSource'
import { save } from '../game/systems/Save'
import { element } from './dom'

export type ContextIcon = 'hand' | 'camera' | 'lever' | 'hide'
export class TouchInput {
  readonly state = new InputState()
  private stick: HTMLElement
  private knob: HTMLElement
  private pointer = -1
  private x = 0
  private y = 0
  private use: HTMLButtonElement
  private alt: HTMLButtonElement
  private low: HTMLButtonElement
  private active = false
  private crouched = false
  private icon: ContextIcon = 'hand'
  private sheet: CanvasImageSource
  constructor(private layer: HTMLElement, scene: Phaser.Scene, pause: () => void) {
    this.sheet = scene.textures.get('icons').getSourceImage() as CanvasImageSource
    const zone = element(layer,'div','stickzone')
    this.stick = element(zone,'div','stick')
    this.knob = element(this.stick,'div','knob')
    zone.onpointerdown = e => {
      if (this.pointer !== -1) return
      zone.setPointerCapture(this.pointer = e.pointerId)
      const rect = zone.getBoundingClientRect()
      this.x = e.clientX
      this.y = e.clientY
      this.stick.style.left = (e.clientX-rect.left)*720/rect.height+'px'
      this.stick.style.top = (e.clientY-rect.top)*720/rect.height+'px'
      this.stick.classList.add('active')
    }
    zone.onpointermove = e => {
      if (this.pointer !== e.pointerId) return
      const scale = 720/zone.getBoundingClientRect().height/save.settings.controlSize
      const dx = (e.clientX-this.x)*scale, dy = (e.clientY-this.y)*scale
      const norm = Math.max(52,Math.hypot(dx,dy))
      this.knob.style.transform = `translate(${dx/norm*52}px,${dy/norm*52}px)`
      this.state.x = Math.abs(dx)<10 || Math.abs(dx)<Math.abs(dy)*.4 ? 0 : Math.sign(dx)
      this.state.y = Math.abs(dy)<10 || Math.abs(dy)<Math.abs(dx)*.4 ? 0 : Math.sign(dy)
    }
    zone.onlostpointercapture = e => { if (e.pointerId === this.pointer) this.resetStick() }
    this.pad('pause',5,pause)
    const jump = this.pad('jump',0,() => { this.state.jump = this.state.held = true })
    jump.onlostpointercapture = () => { this.state.held = false }
    this.use = this.pad('interact',1,() => { this.state.interact = true })
    this.low = this.pad('crouch',3,() => { this.state.crouch = !this.state.crouch })
    this.alt = this.pad('action',2,() => { this.state.action = true })
    this.alt.disabled = true
    this.resize()
  }
  private draw(button: HTMLElement, frame: number) {
    const canvas = button.firstElementChild as HTMLCanvasElement
    const c = canvas.getContext('2d')!
    c.clearRect(0,0,128,128)
    c.drawImage(this.sheet, frame*128,0,128,128,0,0,128,128)
  }
  private pad(label: string, frame: number, press: () => void) {
    const pad = element(this.layer,'button','pad '+label)
    pad.ariaLabel = label
    const canvas = element(pad,'canvas')
    canvas.width = canvas.height = 128
    this.draw(pad,frame)
    pad.onpointerdown = e => {
      pad.setPointerCapture(e.pointerId)
      press()
    }
    return pad
  }
  resize() { this.layer.style.setProperty('--control',save.settings.controlSize+'px') }
  resetStick() {
    this.pointer = -1
    this.state.x = this.state.y = 0
    this.knob.style.transform = ''
    this.stick.classList.remove('active')
  }
  context(icon: ContextIcon, active: boolean, low: boolean) {
    if (icon !== this.icon) {
      this.icon = icon
      this.draw(this.use, {hand:1,camera:2,lever:1,hide:3}[icon])
      this.use.dataset.icon = icon
      this.alt.disabled = icon !== 'camera'
    }
    if (active !== this.active) this.use.classList.toggle('lit',this.active = active)
    if (low !== this.crouched) this.low.classList.toggle('lit',this.crouched = low)
  }
}
