import Phaser from 'phaser'
import { loadChapter, readManifest } from '../assets/load'
import { chapters } from '../chapters'
import { element, layer } from '../ui/dom'
import type { Start } from './Game'
import { sound } from '../game/systems/Audio'

export class Boot extends Phaser.Scene {
  constructor() { super('Boot') }
  async create() {
    await Promise.all([readManifest(),document.fonts.load('600 72px Cinzel'),
      document.fonts.load('400 24px Nunito'),document.fonts.load('700 24px Nunito')])
    this.scene.start('Preload')
  }
}

export class Preload extends Phaser.Scene {
  constructor() { super('Preload') }
  async create() {
    const box = layer(this,'card')
    element(box,'h1','','Hollow')
    const bar = element(box,'progress')
    bar.max = 1
    await loadChapter(this.textures,0,p => bar.value=p)
    const query = new URLSearchParams(location.search)
    const chapter = Number(query.get('chapter'))
    if (import.meta.env.DEV && chapters.has(chapter)) {
      this.scene.start('ChapterCard',{chapter,area:query.get('area') ?? undefined})
    } else this.scene.start('Title')
  }
}

export class ChapterCard extends Phaser.Scene {
  constructor() { super('ChapterCard') }
  async create(start: Start) {
    const chapter = chapters.get(start.chapter)
    const box = layer(this,'card')
    const wait = new Promise<void>(resolve => this.time.delayedCall(chapter ? 2350 : 3400,() => resolve()))
    if (chapter) {
      element(box,'small','','Chapter  ' + start.chapter)
      element(box,'h2','',chapter.title)
      element(box,'p','',chapter.areas.find(a => a.id === start.area)?.title ?? chapter.areas[0].title)
      sound.loop('music',chapter.areas[0].music)
      await Promise.all([loadChapter(this.textures,start.chapter),wait])
      this.scene.start('Game',start)
    } else {
      element(box,'small','','Chapter ' + start.chapter + ' unlocked')
      element(box,'h2','','To be continued')
      await wait
      this.scene.start('Title')
    }
  }
}
