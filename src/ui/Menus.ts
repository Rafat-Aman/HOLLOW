import cinzelLicense from '@fontsource/cinzel/LICENSE?raw'
import nunitoLicense from '@fontsource/nunito/LICENSE?raw'
import { images, optionalJSON } from '../assets/manifest'
import { sound } from '../game/systems/Audio'
import { persist, rocksFound, save } from '../game/systems/Save'
import { photos } from '../game/PhotoAlbum'
import { chapterInfo, chapterLabel, chapters, chapterTitles, EPILOGUE } from '../chapters'
import { align, button, element, layer, onBack } from './dom'

export interface MenuHost {
  play(): void
  chapter(n: number): void
  playground(): void
  resume(): void
  restart(): void
  quit(): void
  quality(): void
}
type From = 'title' | 'pause'
interface Credit { file: string, title: string, author: string, license: string, url: string }

const titleArt = 'assets/' + (images.find(a => a.key === 'title')?.path ?? 'images/bg/title.jpg')

export class Menus {
  private current?: HTMLElement
  constructor(private host: MenuHost) {}
  get open() { return !!this.current }

  private show(css: string, art = false) {
    this.current?.remove()
    this.current = layer(css)
    if (art) this.current.style.backgroundImage = 'linear-gradient(90deg,#040e16f7,#071624b8 32%,transparent 70%),url(' + titleArt + ')'
    return this.current
  }
  private page(title: string, leave: () => void, from: From) {
    const page = this.show('page' + (from === 'pause' ? ' over-game' : ''), from === 'title')
    button(page,'‹  Back',leave,'back')
    onBack(leave)
    element(page,'h2','',title)
    return element(page,'section','scroll')
  }
  close() {
    this.current?.remove()
    this.current = undefined
    onBack()
  }

  title() {
    sound.pause(false)
    sound.loop('music','title')
    sound.loop('ambient')
    const menu = this.show('title',true)
    onBack()
    const group = element(menu,'section')
    element(group,'h1','','HOLLOW')
    element(group,'p','subtitle','Beneath the Surface')
    button(group,save.area ? 'Continue' : 'Play',() => this.host.play(),'primary')
    button(group,'Chapters',() => this.chapters())
    button(group,'Co-op   ·   Coming soon')
    button(group,'Settings',() => this.settings('title'))
    button(group,'Photo album',() => this.album('title'))
    button(group,'Credits',() => this.credits())
  }

  loading(text: string) {
    const card = this.show('card')
    onBack(() => {})
    element(card,'h2','',text)
    element(card,'p','','Loading…')
  }

  pause() {
    const box = this.show('page over-game pause-menu')
    const resume = () => this.host.resume()
    onBack(resume)
    element(box,'h2','','Paused')
    button(box,'Resume',resume,'primary')
    button(box,'Settings',() => this.settings('pause'))
    button(box,'Photo album',() => this.album('pause'))
    button(box,'Restart this area',() => this.host.restart())
    button(box,'Quit to title',() => this.host.quit())
  }

  settings(from: From) {
    const leave = () => { persist(); if (from === 'title') this.title(); else this.pause() }
    const form = this.page('Settings',leave,from)
    const s = save.settings
    const row = (label: string) => {
      const el = element(form,'label')
      element(el,'span','',label)
      return el
    }
    const quality = element(row('Graphics quality'),'select')
    for (const q of ['Low','Medium','High'] as const) {
      const option = element(quality,'option','',q)
      option.value = q
    }
    quality.value = s.quality
    quality.onchange = () => {
      s.quality = quality.value as typeof s.quality
      this.host.quality()
    }
    const slider = (label: string, key: 'music' | 'sfx' | 'controlSize' | 'sensitivity', min: number, max: number) => {
      const input = element(row(label),'input')
      input.type = 'range'
      input.min = String(min)
      input.max = String(max)
      input.step = '.05'
      input.value = String(s[key])
      input.oninput = () => {
        s[key] = input.valueAsNumber
        sound.refresh()
        align()
      }
    }
    slider('Music','music',0,1)
    slider('Sound effects','sfx',0,1)
    slider('Look sensitivity','sensitivity',.25,3)
    slider('Control size','controlSize',.7,1.4)
    const toggle = (label: string, key: 'invertY' | 'haptics' | 'autoCamera') => {
      const input = element(row(label),'input')
      input.type = 'checkbox'
      input.checked = s[key]
      input.onchange = () => { s[key] = input.checked }
    }
    toggle('Invert look up/down','invertY')
    toggle('Camera follows when walking','autoCamera')
    toggle('Vibration','haptics')
    const name = element(row('Nickname'),'input')
    name.value = s.nickname
    name.maxLength = 20
    name.oninput = () => { s.nickname = name.value.trim() || 'Mira' }
  }

  chapters() {
    const list = this.page('Chapters',() => this.title(),'title')
    chapterTitles.forEach((name,i) => {
      const n = i + 1, info = chapterInfo(n), open = save.unlocked.includes(n)
      const label = (n === EPILOGUE ? chapterLabel(n) : String(n).padStart(2,'0')) + '    ' + name
      const note = !info ? '    ·    Coming soon' : !open ? '    ·    Locked' : ''
      button(list,label + note,info && open ? () => this.host.chapter(n) : undefined,'wide')
    })
    button(list,'Trailhead playground    ·    free play',() => this.host.playground(),'wide')
  }

  end(chapter: number) {
    const card = this.show('card')
    onBack(() => this.title())
    const info = chapterInfo(chapter)
    const last = chapter === EPILOGUE
    element(card,'small','',chapterLabel(chapter) + (last ? '' : ' complete'))
    element(card,'h2','',info?.title ?? '')
    if (last) {
      const total = chapters.reduce((sum, c) => sum + c.rocks, 0)
      element(card,'p','','The End')
      element(card,'p','','Thanks for playing HOLLOW: Beneath the Surface.')
      element(card,'p','next','◆ ' + rocksFound() + ' / ' + total + ' pretty rocks found in all')
      button(card,'Credits',() => this.credits())
      button(card,'Back to title',() => this.title(),'primary')
      return
    }
    const found = save.collectibles[String(chapter)]?.length ?? 0
    element(card,'p','','◆  ' + found + ' / ' + (info?.rocks ?? 0) + ' pretty rocks found')
    const next = chapterInfo(chapter + 1)
    if (next) {
      const label = chapterLabel(next.number)
      element(card,'p','next','Next: ' + label + ' · ' + next.title)
      button(card,next.number === EPILOGUE ? 'Play the epilogue' : 'Play ' + label,() => this.host.chapter(next.number),'primary')
    }
    button(card,'Back to title',() => this.title(),next ? '' : 'primary')
  }

  async credits() {
    const list = this.page('Credits',() => this.title(),'title')
    element(list,'p','','Art generated with OpenAI image generation via Codex')
    element(list,'p','','Physics by Rapier (Apache 2.0) · Rendering by three.js (MIT)')
    element(list,'p','','Cinzel by Natanael Gama · SIL Open Font License 1.1')
    element(list,'p','','Nunito by Vernon Adams, Jacques Le Bailly, Manvel Shmavonyan and Alexei Vanyashin · SIL Open Font License 1.1')
    const details = element(list,'details')
    element(details,'summary','','Font copyrights and licence')
    element(details,'div','license',cinzelLicense + '\n' + nunitoLicense)
    const credits = await optionalJSON<Credit[]>('audio/credits.json',[])
    if (!list.isConnected || !Array.isArray(credits)) return
    for (const c of credits) {
      element(list,'p','',`${c.title || c.file} · ${c.author} · ${c.license}`)
      element(list,'div','source',c.url)
    }
  }

  async album(from: From) {
    const list = this.page('Photo album',() => from === 'title' ? this.title() : this.pause(),from)
    const shots = await photos().catch(() => [] as string[])
    if (!list.isConnected) return
    if (!shots.length) {
      element(list,'p','','No photos yet. In game, tap the camera button (Q on a keyboard), frame your friends, then tap the hand button (E) to snap.')
      return
    }
    const grid = element(list,'div','album')
    for (const src of shots) {
      const img = element(grid,'img')
      img.src = src
      img.alt = 'Group photo'
    }
  }
}
