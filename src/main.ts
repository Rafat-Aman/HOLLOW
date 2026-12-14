import R from '@dimforge/rapier3d-compat'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { ScreenOrientation } from '@capacitor/screen-orientation'
import { StatusBar } from '@capacitor/status-bar'
import '@fontsource/cinzel/latin-600.css'
import '@fontsource/nunito/latin-400.css'
import '@fontsource/nunito/latin-700.css'
import './ui/style.css'
import { Renderer } from './render/Renderer'
import { Menus } from './ui/Menus'
import { align, element, goBack, root } from './ui/dom'
import { sound } from './game/systems/Audio'
import type { Game } from './game/Game'

const debug = new URLSearchParams(location.search).get('debug') === '1'
const android = Capacitor.getPlatform() === 'android'
let renderer: Renderer
let game: Game | undefined
let paused = false
let pausedAt = 0
let starting = false

const menus = new Menus({
  play: () => void start(),
  resume,
  restart: () => { stop(); void start() },
  quit: () => { stop(); menus.title() },
  quality: () => renderer.resize(),
})

async function start() {
  if (starting) return
  starting = true
  menus.loading('The Trailhead')
  // Let the loading card paint before the synchronous world build.
  await new Promise(done => requestAnimationFrame(() => setTimeout(done, 30)))
  const { Game } = await import('./game/Game')
  menus.close()
  paused = false
  game = new Game(renderer, pause, debug)
  starting = false
  if (debug) Object.assign(window, { hollow: game })
}
function stop() {
  game?.dispose()
  game = undefined
  paused = false
}
function pause() {
  if (!game || paused) return
  paused = true
  pausedAt = performance.now()
  game.pause()
  menus.pause()
}
function resume() {
  if (!game) return
  menus.close()
  paused = false
  game.resume()
}
function back() {
  if (goBack()) return
  if (game && !paused) pause()
  else if (!game && android) void App.exitApp()
}

async function boot() {
  const status = element(root, 'div', 'layer card', '')
  element(status, 'h2', '', 'HOLLOW')
  element(status, 'p', '', 'Loading…')
  const resize = () => {
    renderer?.resize()
    align()
  }
  align()
  window.addEventListener('resize', resize)
  window.addEventListener('orientationchange', () => setTimeout(resize, 120))
  await R.init()
  renderer = new Renderer()
  status.remove()
  menus.title()
}

window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && !e.repeat) {
    // Leaving pointer lock with Escape already paused the game this instant.
    if (performance.now() - pausedAt > 300) back()
  }
  if (e.code === 'F1') {
    e.preventDefault()
    game?.debug?.toggle()
  }
})
window.addEventListener('pointerdown', () => sound.unlock())
window.addEventListener('keydown', () => sound.unlock())
window.addEventListener('contextmenu', e => e.preventDefault())
window.addEventListener('blur', pause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause()
    sound.pause(true)
  } else if (!game) sound.pause(false)
})

if (android) {
  void App.addListener('backButton', back)
  void App.addListener('pause', pause)
  void ScreenOrientation.lock({ orientation: 'landscape' }).catch(() => {})
  void StatusBar.hide().catch(() => {})
}

boot().catch(error => {
  console.error(error)
  root.replaceChildren()
  const card = element(root, 'div', 'layer card')
  element(card, 'h2', '', 'HOLLOW could not start')
  element(card, 'p', '', 'This device may not support WebGL or WebAssembly.')
})
