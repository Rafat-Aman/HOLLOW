import type Phaser from 'phaser'
import { COLORS, NAMES } from '../config'
import type { Friend } from '../game/Friend'
import { save } from '../game/systems/Save'
import { layer, element } from './dom'
import { TouchInput, type ContextIcon } from './TouchControls'

export class HUD {
  readonly touch: TouchInput
  readonly root: HTMLElement
  private objective: HTMLElement
  private caption: HTMLElement
  private hint: HTMLElement
  private bubble: HTMLElement
  private talker?: Friend
  private action: HTMLElement
  private stats: HTMLElement
  private clearHint?: Phaser.Time.TimerEvent
  private current = ''
  constructor(private scene: Phaser.Scene, pause: () => void) {
    this.root = layer(scene,'hud')
    this.touch = new TouchInput(this.root,scene,pause)
    this.objective = element(this.root,'div','objective')
    this.stats = element(this.root,'div','stats')
    this.caption = element(this.root,'div','caption')
    this.hint = element(this.root,'div','hint')
    this.bubble = element(this.root,'div','bubble')
    this.action = element(this.root,'div','prompt')
  }
  setObjective(text: string) { this.objective.textContent = text }
  counts(chapter: number) {
    this.stats.textContent = '◆  ' + (save.collectibles[chapter]?.length ?? 0) + '     ◉  ' + save.photos.length
  }
  say(text: string) { this.caption.textContent = text }
  prompt(text: string, icon: ContextIcon, crouched: boolean) {
    if (this.current !== text) this.action.textContent = this.current = text
    this.touch.context(icon,!!text,crouched)
  }
  tip(text: string, ms: number) {
    this.clearHint?.remove()
    this.hint.textContent = text
    this.clearHint = this.scene.time.delayedCall(ms, () => { this.hint.textContent = '' })
  }
  speak(friend?: Friend, text = '') {
    this.talker = friend
    this.bubble.replaceChildren()
    if (friend) {
      const name = friend.index ? NAMES[friend.index] : save.settings.nickname
      element(this.bubble,'strong','',name).style.color = COLORS[friend.index]
      this.bubble.append(text)
    }
  }
  update() {
    if (!this.talker) return
    const c = this.scene.cameras.main
    const x = Math.max(206,Math.min(c.width-206,this.talker.x-c.scrollX))
    const y = Math.max(196,this.talker.head-c.scrollY-32)
    this.bubble.style.left = Math.round(x)+'px'
    this.bubble.style.top = Math.round(y)+'px'
  }
}
