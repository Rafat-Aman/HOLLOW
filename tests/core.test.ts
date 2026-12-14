import { describe, expect, it } from 'vitest'
import { chapterLabel } from '../src/chapters'
import { defaults, readSave } from '../src/game/systems/Save'
import { images, resolveAsset } from '../src/assets/manifest'
import { ScriptRunner, WorldEvents, type ScriptContext, type WorldEvent } from '../src/game/systems/Script'
describe('save recovery', () => {
  it.each([null, 'null', '{', '42', '{}'])('recovers %s', raw => {
    expect(readSave(raw)).toEqual(defaults())
  })
  it('repairs partial saves without losing progress', () => {
    const save = readSave(JSON.stringify({unlocked:[2,2,'4',-1],photos:[2,'A','A'],
      collectibles:{1:['b',null]},settings:{nickname:'   ',sfx:10,music:-1,controlSize:0,haptics:false}}))
    expect(save).toMatchObject({unlocked:[1,2],photos:['A'],collectibles:{1:['b']},
      settings:{nickname:'Mira',sfx:1,music:0,controlSize:.7,haptics:false}})
  })
})

describe('manifest and placeholders', () => {
  it('keeps frame defaults, honors actual counts, and supplies procedural friends on failure', () => {
    const red = images.find(a => a.key === 'friend_red')!
    expect(resolveAsset(red,{})).toMatchObject({frames:8,width:128,height:160})
    const actual = {'chars/friend_red.png':{frames:3,frameWidth:128,frameHeight:160}}
    expect(resolveAsset(red,actual).frames).toBe(3)
    expect(resolveAsset(red,actual,true).frames).toBe(1)
    expect(resolveAsset(images.find(a => a.key === 'icons')!,{},true).frames).toBe(8)
  })
  it('keeps portrait dimensions, repairs invalid metadata and has unique keys', () => {
    const shaft = images.find(a => a.key === 'ch7_shaft')!
    expect(resolveAsset(shaft,{'bg/ch7_shaft.jpg':{width:-1}},true)).toMatchObject({width:1024,height:1536})
    expect(new Set(images.map(a => a.key)).size).toBe(images.length)
  })
})

describe('script dispatch', () => {
  it('serializes triggers, emits before applying and ignores calls after shutdown', async () => {
    const order: string[] = []
    let release!: () => void
    const gate = new Promise<void>(done => { release = done })
    // Only these two handlers are reachable in this fixture.
    const events = new WorldEvents({
      caption: async () => { await gate; order.push('read') },
      setFlag: async () => { order.push('set') },
    } as unknown as ScriptContext)
    events.subscribe((event: WorldEvent) => order.push(event.type))
    const runner = new ScriptRunner(events)
    const first = runner.run(c => c.caption('hello'))
    const second = runner.run(c => c.setFlag('done'))
    await Promise.resolve()
    expect(order).toEqual(['caption'])
    release()
    await Promise.all([first,second])
    events.close()
    await runner.run(c => c.caption('stale'))
    expect(order).toEqual(['caption','read','setFlag','set'])
    expect(runner.busy).toBe(false)
  })
})


describe('story progress in saves', () => {
  it('labels the epilogue and keeps progress after its end card', () => {
    expect(chapterLabel(7)).toBe('Chapter 7')
    expect(chapterLabel(8)).toBe('Epilogue')
    expect(readSave(JSON.stringify({chapter:9})).chapter).toBe(9)
  })
  it('keeps a valid chapter and area and rejects junk', () => {
    expect(readSave(JSON.stringify({chapter:2,area:'1b'}))).toMatchObject({chapter:2,area:'1b'})
    expect(readSave(JSON.stringify({chapter:99,area:'../x'}))).toMatchObject({chapter:1,area:''})
  })
})
