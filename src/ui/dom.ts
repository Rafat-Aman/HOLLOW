import { sound } from '../game/systems/Audio'
import { save } from '../game/systems/Save'

export const root = document.querySelector<HTMLElement>('#interface')!

export function element<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, css = '', text = '') {
  const el = document.createElement(tag)
  el.className = css
  el.textContent = text
  parent.append(el)
  return el
}

export function button(parent: HTMLElement, label: string, click?: () => void, css = '') {
  const b = element(parent,'button',css,label)
  if (!click) b.disabled = true
  else b.onclick = () => { void sound.sfx('ui_click'); click() }
  return b
}

/** A full-screen interactive panel above the game canvas. */
export function layer(css: string) {
  return element(root,'div','layer ' + css)
}

// One back action at a time: Escape, the Android back button and on-screen Back share it.
let backAction: (() => void) | undefined
export function onBack(action?: () => void) { backAction = action }
export function goBack() {
  if (!backAction) return false
  backAction()
  return true
}

export function align() {
  const scale = Math.min(innerHeight / 720, innerWidth / 980)
  root.style.width = innerWidth / scale + 'px'
  root.style.height = innerHeight / scale + 'px'
  root.style.transform = 'scale(' + scale + ')'
  root.style.setProperty('--control', Math.min(1.23, save.settings.controlSize) + 'px')
}
