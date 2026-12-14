import type { Chapter } from '../game/types'
import { ch1 } from './ch1'

export const chapters = new Map<number, Chapter>([ch1].map(ch => [ch.number,ch]))
export const chapterTitles = ['Just a weekend trip','The descent','The world beneath','The hidden civilization',
  'Strangers in the streets','The forbidden temple','The final ascent']
