import Phaser from 'phaser'
import cinzelLicense from '@fontsource/cinzel/LICENSE?raw'
import nunitoLicense from '@fontsource/nunito/LICENSE?raw'
import { optionalJSON } from '../assets/manifest'
import { chapters, chapterTitles } from '../chapters'
import { sound } from '../game/systems/Audio'
import { cover } from '../game/systems/CameraDirector'
import { persist, save } from '../game/systems/Save'
import { back, button, element, layer } from '../ui/dom'
import type { Game } from './Game'

function backdrop(scene: Phaser.Scene) {
  const bg = scene.add.image(0,0,'title')
  const resize = () => cover(bg,scene.scale.width,720)
  resize()
  scene.scale.on('resize',resize)
  scene.events.once('shutdown',() => scene.scale.off('resize',resize))
}

export class Title extends Phaser.Scene {
  constructor() { super('Title') }
  create() {
    sound.pause(false)
    sound.loop('music','title')
    sound.loop('ambient')
    backdrop(this)
    const menu = layer(this,'title')
    const group = element(menu,'section')
    element(group,'h1','','HOLLOW')
    element(group,'p','subtitle','Beneath the Surface')
    button(group,'Play',() => this.scene.start('ChapterCard',{chapter:1}),'primary')
    button(group,'Co-op   ·   Coming soon')
    for (const name of ['Chapters','Settings','Credits']) {
      button(group,name,() => this.scene.start(name,{from:'Title'}))
    }
  }
}

type Source = { from?: string }
function menuPage(scene: Phaser.Scene, title: string, from = 'Title', onBack?: () => void) {
  if (from !== 'Pause') backdrop(scene)
  const page = layer(scene,'page')
  const leave = () => {
    onBack?.()
    scene.scene.start(from)
  }
  button(page,'‹  Back',leave,'back')
  back(scene,leave)
  element(page,'h2','',title)
  return element(page,'section','scroll')
}

export class Chapters extends Phaser.Scene {
  constructor() { super('Chapters') }
  create() {
    const list = menuPage(this,'Chapters')
    for (const [i,name] of chapterTitles.entries()) {
      const chapter = i+1
      const open = save.unlocked.includes(chapter)
      const label = String(chapter).padStart(2,'0') + '    ' + name
      button(list, label + (!open ? '    ·    Locked' : !chapters.has(chapter) ? '    ·    Coming soon' : ''),
        open ? () => this.scene.start('ChapterCard',{chapter}) : undefined,'wide')
    }
    button(list,'Photo album',() => this.scene.start('Album',{from:'Chapters'}),'wide')
  }
}

export class Pause extends Phaser.Scene {
  constructor() { super('Pause') }
  create() {
    const box = layer(this,'page pause-menu')
    const resume = () => { this.scene.stop().resume('Game') }
    back(this,resume)
    element(box,'h2','','Paused')
    button(box,'Resume',resume,'primary')
    button(box,'Restart from checkpoint',() => {
      const game = this.scene.get('Game') as Game
      resume()
      game.restartCheckpoint()
    })
    for (const key of ['Settings','Album']) {
      button(box,key === 'Album' ? 'Photo album' : key,() => this.scene.start(key,{from:'Pause'}))
    }
    button(box,'Quit to title',() => this.scene.stop('Game').start('Title'))
  }
}

export class Settings extends Phaser.Scene {
  constructor() { super('Settings') }
  create(data: Source) {
    const form = menuPage(this,'Settings',data.from, persist)
    const s = save.settings
    for (const key of ['music','sfx','controlSize','haptics','nickname','serverURL'] as const) {
      const row = element(form,'label')
      row.textContent = {music:'Music',sfx:'SFX',controlSize:'Control size',haptics:'Haptics',
        nickname:'Nickname',serverURL:'Server URL'}[key]
      const input = element(row,'input')
      if (key === 'haptics') {
        input.type = 'checkbox'
        input.checked = s.haptics
        input.onchange = () => { s.haptics = input.checked }
      } else if (key === 'nickname' || key === 'serverURL') {
        input.value = s[key]
        input.maxLength = key === 'nickname' ? 20 : 256
        input.oninput = () => { s[key] = input.value.trim() || (key === 'nickname' ? 'Mira' : '') }
      } else {
        input.type = 'range'
        input.min = key === 'controlSize' ? '.7' : '0'
        input.max = key === 'controlSize' ? '1.4' : '1'
        input.step = '.05'
        input.value = String(s[key])
        input.oninput = () => { s[key] = input.valueAsNumber; sound.refresh() }
      }
    }
  }
}

interface Credit { file: string, title: string, author: string, license: string, url: string }
export class Credits extends Phaser.Scene {
  constructor() { super('Credits') }
  async create() {
    const list = menuPage(this,'Credits')
    element(list,'p','','Art generated with OpenAI image generation via Codex')
    element(list,'p','','Cinzel by Natanael Gama · SIL Open Font License 1.1')
    element(list,'p','','Nunito by Vernon Adams, Jacques Le Bailly, Manvel Shmavonyan and Alexei Vanyashin · SIL Open Font License 1.1')
    const details = element(list,'details')
    element(details,'summary','','Font copyrights and licence')
    element(details,'div','license',cinzelLicense + '\n' + nunitoLicense)
    const credits = await optionalJSON<Credit[]>('audio/credits.json',[])
    if (Array.isArray(credits)) for (const c of credits) {
      element(list,'p','',`${c.title || c.file} · ${c.author} · ${c.license}`)
      element(list,'div','source',c.url)
    }
  }
}

export class Album extends Phaser.Scene {
  constructor() { super('Album') }
  create(data: Source) {
    const list = menuPage(this,'Photo album',data.from)
    if (!save.photos.length) element(list,'p','','Gather at a ◉ and use the camera to take a group photo.')
    for (const chapter of chapters.values()) for (const a of chapter.areas) {
      for (const spot of a.entities) {
        if (spot.kind !== 'photo' || !save.photos.includes(spot.id)) continue
        const card = element(list,'div','shot')
        const canvas = element(card,'canvas')
        canvas.width = 288
        canvas.height = 136
        const ctx = canvas.getContext('2d')!
        const textures = this.textures
        const bg = textures.get(textures.exists(a.bg) ? a.bg : 'title').getSourceImage() as CanvasImageSource
        ctx.drawImage(bg,0,0,288,136)
        for (const [i,key] of ['green','yellow','blue','red'].entries()) {
          ctx.drawImage(textures.get('friend_'+key).getSourceImage() as CanvasImageSource,0,0,128,160,45+i*50,57,58,72)
        }
        const info = element(card,'div')
        element(info,'strong','',spot.title)
        element(info,'p','',a.title)
      }
    }
  }
}
