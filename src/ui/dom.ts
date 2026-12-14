import type Phaser from 'phaser'
import { sound } from '../game/systems/Audio'

export const root = document.querySelector<HTMLElement>('#interface')!
export function align(game: Phaser.Game) {
  const r = game.canvas.getBoundingClientRect()
  root.style.width = game.scale.width + 'px'
  root.style.transform = `translate(${r.left}px,${r.top}px) scale(${r.height/720})`
}

export function element<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, css = '', text = '') {
  const el = document.createElement(tag)
  el.className = css
  el.textContent = text
  parent.append(el)
  return el
}

export function layer(scene: Phaser.Scene, css: string) {
  const div = element(root, 'div', 'layer ' + css)
  scene.events.once('shutdown', () => div.remove())
  return div
}

export function button(parent: HTMLElement, label: string, click?: () => void, css = '') {
  const b = element(parent,'button',css,label)
  if (!click) b.disabled = true
  else b.onclick = () => { void sound.sfx('ui_click'); click() }
  return b
}

export function back(scene: Phaser.Scene, action: () => void) {
  const handler = () => { if (scene.scene.isActive()) action() }
  window.addEventListener('hollow-back',handler)
  scene.events.once('shutdown', () => window.removeEventListener('hollow-back',handler))
}
