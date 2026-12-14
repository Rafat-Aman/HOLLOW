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
import type { Game, Start } from './game/Game'
import { areas, chapterInfo } from './chapters'
import { persist, save } from './game/systems/Save'

const debug = new URLSearchParams(location.search).get('debug') === '1'
const android = Capacitor.getPlatform() === 'android'
let renderer: Renderer
let game: Game | undefined
let paused = false
let pausedAt = 0
let starting = false

const menus = new Menus({
  play: () => {
    const area = save.area && areas[save.area] ? save.area : chapterInfo(save.chapter)?.first
    if (area) void start({ area, story: true })
    else menus.chapters()
  },
  chapter: n => void start({ area: chapterInfo(n)!.first, story: true }),
  playground: () => void start({ area: 'trailhead', story: false }),
  resume,
  restart: () => {
    const again = game && { area: game.area.id, story: game.start.story }
    stop()
    if (again) void start(again)
  },
  quit: () => { stop(); menus.title() },
  quality: () => renderer.resize(),
})

/** The chapter's last area ends with the end card; the next chapter unlocks. */
function finished(chapter: number) {
  stop()
  if (!save.unlocked.includes(chapter + 1)) save.unlocked.push(chapter + 1)
  save.chapter = chapter + 1
  save.area = ''
  persist()
  menus.end(chapter)
}

async function start(at: Start) {
  if (starting) return
  starting = true
  menus.loading(at.story ? 'Chapter ' + (chapterInfo(Number(at.area[0]))?.number ?? '') : 'The Trailhead')
  // Let the loading card paint before the synchronous world build.
  await new Promise(done => requestAnimationFrame(() => setTimeout(done, 30)))
  const { Game } = await import('./game/Game')
  menus.close()
  paused = false
  game = new Game(renderer, pause, debug, at, finished)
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
