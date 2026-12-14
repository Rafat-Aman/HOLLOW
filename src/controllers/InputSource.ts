import type { Emote } from '../social/Emotes'

export class Intent {
  x = 0
  z = 0
  slow = false
  jump = false
  pressed = false
  grab = false
  toss = false
  crouch = false
  shout = false
  flop = false
  interact = false
  photo = false
  emote?: Emote
  clearEdges() {
    this.pressed=this.toss=this.shout=this.flop=this.interact=this.photo=false
    this.emote=undefined
  }
}
export interface InputSource { readonly input: Intent }
