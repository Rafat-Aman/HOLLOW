import type { Kit } from '../world/Kit'
import { Trailhead } from '../world/Trailhead'
import { Chapter1 } from './ch1'
import { Chapter2 } from './ch2'
import { Chapter3 } from './ch3'
import { Chapter4 } from './ch4'
import { Chapter5 } from './ch5'
import { Chapter6 } from './ch6'
import { Chapter7 } from './ch7'
import { Epilogue } from './epilogue'

export const EPILOGUE = 8
export function chapterLabel(n:number) { return n===EPILOGUE ? 'Epilogue' : 'Chapter '+n }

export const chapterTitles = ['Just a weekend trip','The descent','The world beneath','The hidden civilization',
  'Strangers in the streets','The forbidden temple','The final ascent','Nobody will believe us']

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
  {number:2,title:chapterTitles[1],first:'2a',rocks:8,card:'ch2_cavern'},
  {number:3,title:chapterTitles[2],first:'3a',rocks:8,card:'ch3_forest'},
  {number:4,title:chapterTitles[3],first:'4a',rocks:8,card:'ch4_town'},
  {number:5,title:chapterTitles[4],first:'5a',rocks:8,card:'ch5_streets'},
  {number:6,title:chapterTitles[5],first:'6a',rocks:8,card:'ch6_temple'},
  {number:7,title:chapterTitles[6],first:'7a',rocks:8,card:'ch7_geothermal'},
  {number:EPILOGUE,title:chapterTitles[7],first:'8a',rocks:0,card:'surface_sunrise'},
]
export function chapterInfo(n:number) { return chapters.find(c => c.number === n) }

function playground() {
  const area = new Trailhead()
  area.enter = async c => { await c.bubble(1,'Last one across gets the wet socks!') }
  return area
}
/**
 * Every place a session can start, by id. A chapter is one continuous world; its ids are the
 * stages a save can continue from (the chapter's first id starts it from the beginning).
 */
export const areas: Record<string, () => Kit> = {
  trailhead: playground,
  '1a': () => new Chapter1('1a'),
  '1b': () => new Chapter1('1b'),
  '1c': () => new Chapter1('1c'),
  '2a': () => new Chapter2('2a'),
  '2b': () => new Chapter2('2b'),
  '2c': () => new Chapter2('2c'),
  '3a': () => new Chapter3('3a'),
  '3b': () => new Chapter3('3b'),
  '3c': () => new Chapter3('3c'),
  '4a': () => new Chapter4('4a'),
  '4b': () => new Chapter4('4b'),
  '4c': () => new Chapter4('4c'),
  '5a': () => new Chapter5('5a'),
  '5b': () => new Chapter5('5b'),
  '5c': () => new Chapter5('5c'),
  '6a': () => new Chapter6('6a'),
  '6b': () => new Chapter6('6b'),
  '6c': () => new Chapter6('6c'),
  '7a': () => new Chapter7('7a'),
  '7b': () => new Chapter7('7b'),
  '7c': () => new Chapter7('7c'),
  '7d': () => new Chapter7('7d'),
  '8a': () => new Epilogue(),
}
