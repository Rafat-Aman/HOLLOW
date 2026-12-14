import type { Area, Chapter, Entity, Trigger } from '../game/types'
import type { Script } from '../game/systems/Script'

// Join 24-column strips horizontally. Omitted rows are air above the floor and stone below.
function strip(floor: number, rows: Record<number,string>) {
  return Array.from({length:15},(_,i) => rows[i] ?? (i < floor ? '.' : '#').repeat(24))
}
function join(...strips: string[][]) {
  return strips[0].map((_,i) => strips.map(s => s[i]).join(''))
}
const at = (x: number, y = 11) => ({ x,y })
const enter = (x: number, run: Script): Trigger => ({enter:{x,y:0,w:4,h:15},run})
const rock = (id: string, anchor: string, suffix: string, text: string): Entity =>
  ({ kind:'collectible', id, at:anchor, item:'rock', size:48, image:'rock_'+suffix, text })
const light = (id: string,x: number,y: number,glow: number): Entity => ({ kind:'light',id,at:at(x,y),glow })
const shared = { start:'S', tile:'rock_cave', music:'explore' }
const entrance: Area = {
  ...shared,id:'1a',title:'Cave mouth',bg:'ch1_entrance',ambient:'forest',darkness:[.1,.5],
  objective:'Explore the cave',
  map:join(
    strip(11,{
      0:'#####..................#',
      1:'###.....................',
      10:'.....S...........P......',
    }),
    strip(11,{
      9:'...........####.........',
      10:'......##...####...##..a.',
    }),
    strip(11,{
      6:'..........H#############',
      7:'..........H#############',
      8:'..........H#############',
      9:'..........H#############',
      10:'..........H#############',
    }),
    strip(11,{
      6:'#########...............',
      7:'#########..----.........',
      8:'#########...............',
      9:'#########........---....',
      10:'#########...............',
    }),
    strip(11,{
      4:'...........########.....',
      5:'..........##########....',
      6:'.........###########....',
      7:'.........###########....',
      8:'.........###########....',
      9:'.........vvvvvvvvvvv....',
    }),
    strip(11,{
      7:'.................-------',
      8:'..........-----.........',
      9:'....####................',
      10:'....####................',
    }),
    strip(11,{
      5:'......b.................',
      6:'..-------...............',
      8:'...........------.......',
      10:'...................##...',
    }),
    strip(11,{
      0:'###....#################',
      1:'...........###########..',
      10:'......##.............X..',
    }),
  ),
  entities:[
    light('day',9,5,690),
    {kind:'photo',id:'weekend',at:'P',title:'Before we went in'},
    rock('sunstone','a','a','A little geode. There’s a whole cave inside it.'),
    rock('ribbon','b','b','Bands of red and honey, thin as paper.'),
    {kind:'checkpoint',id:'ledge',at:at(93)},
    {kind:'exit',id:'stream',at:'X',to:'1b'},
  ],
  triggers:[
    enter(4, async c => { await c.hint('Drag on the left to move   ·   A / D or arrow keys',5100) }),
    enter(12,async c => {
      await c.hint('At ◉, tap the camera or press Q for a group photo',5300)
    }),
    enter(22,async c => {
      await c.hint('Hold Jump or Space to jump higher',5400)
      await c.bubble(1,'Last chance to pretend we went hiking.')
    }),
    enter(40,async c => { await c.hint('At ✦, tap the hand or press E to collect a rock',5000) }),
    enter(51,async c => { await c.hint('On the ladder, drag up or hold W / ↑. Step right at the top.',5600) }),
    enter(67,async c => {
      await c.bubble(2,'The villagers say nobody’s mapped the bottom.')
      await c.bubble(3,'Did they try turning the map over?')
    }),
    enter(98,async c => { await c.hint('Tap Crouch or press C to duck. Tap again to stand.',6100) }),
    enter(124,async c => { await c.bubble(0,'Hang on. Something’s shining up there.') }),
    enter(161,async c => { await c.bubble(1,'Is that running water?') }),
  ],
}

const stream: Area = {
  ...shared,id:'1b',title:'Stream tunnels',bg:'ch1_cave',ambient:'water',darkness:.65,
  objective:'Follow the stream',
  map:join(
    strip(11,{
      10:'.....S..................',
      11:'############~~~~~~~~~~##',
    }),
    strip(11,{
      9:'.........##.............',
      10:'....##...##...##.....a..',
      11:'##~~##~~~##~~~##~~######',
    }),
    strip(11,{
      6:'......################..',
      7:'.....#################..',
      8:'.....#################..',
      9:'.....vvvvvvvvvvvvvvvvv..',
    }),
    strip(11,{
      8:'.................-------',
      9:'..........------........',
      10:'......##................',
      11:'########~~~~~~~~~~~~~~##',
    }),
    strip(11,{
      7:'.....b..................',
      8:'--------................',
      10:'.............P..........',
    }),
    strip(11,{
      9:'..............###.......',
      10:'...........##.###.##....',
      11:'#########~~##~###~##~###',
    }),
    strip(11,{
      10:'.......K................',
    }),
    strip(15,{
      10:'........###.......###...',
      11:'#######.###..###..###..#',
      12:'#######!!!!!!!!!!!!!!!!#',
      13:'#######!!!!!!!!!!!!!!!!#',
      14:'#######!!!!!!!!!!!!!!!!#',
    }),
    strip(11,{
      7:'........H###############',
      8:'........H###############',
      9:'........H###############',
      10:'........H###############',
    }),
    strip(11,{
      6:'......c.................',
      7:'########................',
      8:'########....---.........',
      9:'########................',
      10:'########.............X..',
    }),
  ),
  entities:[
    rock('river','a','b','The stream has polished this one smooth as glass.'),
    rock('shell','b','c','A shell in the rock. Was this all underwater once?'),
    rock('violet','c','a','A spark of violet in the middle.'),
    {kind:'photo',id:'reflection',at:'P',title:'Four lights in the water'},
    {kind:'checkpoint',id:'bank',at:'K'},
    {kind:'exit',id:'to-wall',at:'X',to:'1c'},
    light('pool',182,11,360),
  ],
  triggers:[
    enter(7,async c => { await c.bubble(3,'Cold. Very, very cold.') }),
    enter(42,async c => { await c.bubble(1,'My socks have given up.') }),
    enter(94,async c => { await c.bubble(2,'Look at our lights in the water!') }),
    enter(126,async c => { await c.bubble(0,'The stream just disappears under the rock.') }),
    enter(158,async c => { await c.hint('Deep water ahead. Jump between the stones.',6200) }),
    enter(215,async c => { await c.bubble(2,'Hey. Who cut that stone?') }),
  ],
}

const collapse: Script = async c => {
  await c.lock(true)
  await c.gather(at(87))
  await c.caption('Perfectly smooth. Except for these tiny carvings…')
  await c.sfx('rumble')
  await c.shake(2700,.003)
  await c.debris({x:79,y:1,w:11,h:2})
  await c.wait(900)
  await c.playMusic('',.08)
  await c.bubble(1,'Did the ground just...',1550)
  await c.shake(2000,.018)
  await c.sfx('collapse')
  await c.debris({x:73,y:-2,w:21,h:5},true)
  await c.wait(780)
  await c.panel('collapse',1550)
  await c.fade('out',280,0xfff4d9)
  await c.spawn({kind:'solid',id:'seal',at:at(73,0),w:5,h:11,rubble:true})
  await c.spawn({kind:'solid',id:'rubble',at:at(78,6),w:2,h:5,rubble:true})
  await c.remove('floor')
  await c.checkpoint(at(88))
  await c.debris({x:77,y:6,w:12,h:4})
  await c.fade('in',1900,0xfff4d9)
  await c.bubble(0,'Everyone okay?',1700)
  await c.bubble(3,'Yeah. But the way back…',2200)
  await c.panCamera(at(81,11),820)
  await c.bubble(2,'There’s a gap in the floor. It goes down.')
  await c.panCamera(null,680)
  await c.setObjective('Find another way out')
  await c.setFlag('collapsed')
  await c.lock(false)
}

const wall: Area = {
  ...shared,id:'1c',title:'The smooth wall',bg:'ch1_cave',ambient:'cave',darkness:.75,
  objective:'Examine the smooth wall',
  map:join(
    strip(11,{
      9:'..............###.......',
      10:'.....S........###..##...',
    }),
    strip(11,{
      4:'......##########........',
      5:'.....###########........',
      6:'.....###########........',
      7:'.....###########........',
      8:'.....###########........',
      9:'.....vvvvvvvvvvv........',
    }),
    strip(11,{
      8:'.............-----......',
      9:'......###...........##..',
      10:'......###...........##..',
    }),
    strip(15,{
      10:'................W.......',
      11:'########....############',
      12:'########....############',
      13:'########....############',
      14:'########....############',
    }),
  ),
  entities:[
    {kind:'solid',id:'floor',at:at(80),w:4,h:4},
    {kind:'examine',id:'wall',at:'W',image:'carved_wall',size:404,label:'Trace the carvings',radius:206,once:true},
    {kind:'exit',id:'below',at:at(82,14),requires:'collapsed',radius:100},
    light('carvings',88,8,310),
  ],
  triggers:[
    enter(10,async c => { await c.bubble(1,'It got really quiet in here.') }),
    enter(70,async c => { await c.bubble(0,'These marks go all the way up.') }),
    {interact:'wall',run:collapse},
    {flag:'collapsed',run:async c => { await c.hint('Drop through the gap to the left',5000) }},
  ],
}

export const ch1: Chapter = { number:1,title:'Just a weekend trip',areas:[entrance,stream,wall] }
