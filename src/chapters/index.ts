import type { Kit } from '../world/Kit'
import { Trailhead } from '../world/Trailhead'
import { caveMouth, SmoothWall, StreamGrotto } from './ch1'

export const chapterTitles = ['Just a weekend trip','The descent','The world beneath','The hidden civilization',
  'Strangers in the streets','The forbidden temple','The final ascent']

export interface ChapterInfo {
  number:number
  title:string
  /** The area a chapter starts in. */
  first:string
  /** Pretty rocks hidden across the chapter's areas. */
  rocks:number
  /** Image key for the title card. */
  card:string
}
export const chapters:ChapterInfo[] = [
  {number:1,title:chapterTitles[0],first:'1a',rocks:8,card:'ch1_entrance'},
]
export function chapterInfo(n:number) { return chapters.find(c => c.number === n) }

function playground() {
  const area = new Trailhead()
  area.enter = async c => { await c.bubble(1,'Last one across gets the wet socks!') }
  return area
}
/** Every area by id. Story areas set their own chapter, music and scripts. */
export const areas: Record<string, () => Kit> = {
  trailhead: playground,
  '1a': caveMouth,
  '1b': () => new StreamGrotto(),
  '1c': () => new SmoothWall(),
}
