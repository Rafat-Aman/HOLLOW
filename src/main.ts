import Phaser from 'phaser'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import '@fontsource/cinzel/latin-600.css'
import '@fontsource/nunito/latin-400.css'
import '@fontsource/nunito/latin-700.css'
import './ui/style.css'
import { GRAVITY, HEIGHT, logicalWidth } from './config'
import { Boot, ChapterCard, Preload } from './scenes/Loading'
import { Album, Chapters, Credits, Pause, Settings, Title } from './scenes/Menus'
import { Game } from './scenes/Game'
import { align } from './ui/dom'
import { sound } from './game/systems/Audio'

const game = new Phaser.Game({
  type: Phaser.AUTO, parent:'game', backgroundColor:'#081218',
  scale: { mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH,width:logicalWidth(),height:HEIGHT },
  physics: { default:'arcade', arcade:{ gravity:{x:0,y:GRAVITY} } },
  audio: { noAudio:true },
  input: { keyboard:false, touch:false, mouse:false },
  scene:[Boot,Preload,Title,Chapters,ChapterCard,Game,Pause,Settings,Credits,Album],
})
game.events.once('ready',() => {
  const resize = () => {
    game.scale.setGameSize(logicalWidth(),HEIGHT)
    align(game)
  }
  game.scale.on('resize',() => align(game))
  window.addEventListener('resize',resize)
  window.addEventListener('orientationchange',resize)
  resize()
})
const goBack = () => window.dispatchEvent(new Event('hollow-back'))
if (Capacitor.getPlatform() === 'android') {
  void App.addListener('backButton',() => {
    if (game.scene.isActive('Title')) void App.exitApp()
    else goBack()
  })
}
window.addEventListener('keydown',e => {
  if (e.key === 'Escape' && !e.repeat) goBack()
  if (e.key === 'F1' && import.meta.env.DEV) e.preventDefault()
})
window.addEventListener('pointerdown',() => sound.unlock(),{once:true})
window.addEventListener('keydown',() => sound.unlock(),{once:true})
window.addEventListener('contextmenu',e => e.preventDefault())
if (import.meta.env.DEV && new URLSearchParams(location.search).get('debug') === '1') {
  Object.assign(window,{ hollow:game })
}
