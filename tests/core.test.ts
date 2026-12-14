import { describe, expect, it } from 'vitest'
import { parseMap } from '../src/game/map'
import { defaults, readSave } from '../src/game/systems/Save'
import { images, resolveAsset } from '../src/assets/manifest'
import { ScriptRunner, WorldEvents, type ScriptContext, type WorldEvent } from '../src/game/systems/Script'
import { ch1 } from '../src/chapters/ch1'

describe('ASCII geometry', () => {
  it('merges equal rectangles across rows without crossing holes and locates feet', () => {
    const map = parseMap(['S..H','##.H','##.#','####'])
    expect(map.anchors.S).toEqual({ x:.5,y:1 })
    expect(map.blocks).toEqual([
      {tile:'H',x:3,y:0,w:1,h:2},
      {tile:'#',x:0,y:1,w:2,h:3},
      {tile:'#',x:3,y:2,w:1,h:2},
      {tile:'#',x:2,y:3,w:1,h:1},
    ])
  })
  it('keeps thin platforms separate and rejects malformed layouts', () => {
    expect(parseMap(['--~~!!','--~~!!']).blocks.map(r => r.tile)).toEqual(['-','~','!','-'])
    expect(() => parseMap(['#','##'])).toThrow('rectangular')
    expect(() => parseMap(['SS'])).toThrow('Duplicate')
  })
})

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

describe('Chapter 1', () => {
  it('has valid links, anchors, art references, exits, five stones and two shots', () => {
    const ids = new Set<string>()
    for (const area of ch1.areas) {
      const {anchors,height,width} = parseMap(area.map)
      expect(height).toBe(15)
      expect(width%24).toBe(0)
      expect(anchors.S).toBeDefined()
      expect(area.entities.some(e => e.kind === 'exit')).toBe(true)
      for (const entity of area.entities) {
        expect(ids.has(entity.id)).toBe(false)
        ids.add(entity.id)
        if (typeof entity.at === 'string') expect(anchors[entity.at]).toBeDefined()
        if (entity.image) expect(images.some(i => i.key === entity.image)).toBe(true)
        if (entity.kind === 'exit' && entity.to) expect(ch1.areas.some(a => a.id === entity.to)).toBe(true)
      }
    }
    const all = ch1.areas.flatMap(a => a.entities)
    expect(all.filter(e => e.kind === 'photo')).toHaveLength(2)
    expect(all.filter(e => e.kind === 'collectible')).toHaveLength(5)
  })
})

it('seals the return route and moves the checkpoint before releasing the party', async () => {
  const wall = ch1.areas.find(area => area.id === '1c')!
  const collapse = wall.triggers.find(t => 'interact' in t && t.interact === 'wall')!
  const calls: WorldEvent[] = []
  const trace = new Proxy({} as ScriptContext, {
    get: (_, type) => async (...args: unknown[]) => { calls.push({type,args} as WorldEvent) },
  })
  await collapse.run(trace)
  expect(calls[0]).toEqual({type:'lock',args:[true]})
  expect(calls[1].type).toBe('gather')
  expect(calls.filter(e => e.type === 'shake').map(e => e.args[1])).toEqual([.003,.018])
  expect(calls.find(e => e.type === 'panel')?.args[0]).toBe('collapse')
  const changes = calls.filter(e => ['fade','spawn','remove','checkpoint','setObjective','setFlag'].includes(e.type))
  expect(changes.map(e => e.type)).toEqual([
    'fade','spawn','spawn','remove','checkpoint','fade','setObjective','setFlag',
  ])
  expect(changes[1].args[0]).toMatchObject({kind:'solid',rubble:true})
  expect(changes[3].args[0]).toBe('floor')
  expect(changes[6].args[0]).toBe('Find another way out')
  expect(wall.entities.find(e => e.kind === 'exit')).toMatchObject({requires:changes[7].args[0]})
  expect(calls.at(-1)).toEqual({type:'lock',args:[false]})
})
