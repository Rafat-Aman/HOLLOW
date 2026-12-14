import { COLORS, FRIENDS } from '../config'
import type { Asset } from './manifest'

type Context = CanvasRenderingContext2D

function box(c: Context, color: string, x: number, y: number, w: number, h: number, radius: number) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, w, h, radius)
  c.fill()
}

function cavern(c: Context, key: string) {
  const day = key === 'ch1_entrance'
  const glow = day ? '#ffda95' : '#72dace'
  const sky = c.createLinearGradient(0, 0, 0, 1024)
  sky.addColorStop(0, '#0a1722')
  sky.addColorStop(.6, day ? '#628780' : '#285264')
  sky.addColorStop(1, '#0a1920')
  c.fillStyle = sky
  c.fillRect(0, 0, 1536, 1024)
  for (let i = 0; i < 7; i++) {
    const x = 960 + 270 * Math.sin(i * 5), y = 470 + 130 * Math.cos(i * 3)
    const light = c.createRadialGradient(x, y, 0, x, y, 530)
    light.addColorStop(0, glow + '6a')
    light.addColorStop(1, glow + '00')
    c.fillStyle = light
    c.fillRect(0, 0, 1536, 1024)
  }
  for (let i = 0; i < 4; i++) {
    c.fillStyle = ['#24425277','#19303eee','#102532','#0a171f'][i]
    for (const top of [true, false]) {
      c.beginPath()
      c.moveTo(0, top ? 0 : 1024)
      for (let x = 0; x <= 1600; x += 40) {
        const edge = Math.abs(x - 960) * .46
        const noise = 55 * Math.sin(x * .012 + i) + 65 * Math.sin(x * .09 + i * 2)
        c.lineTo(x, top ? 260 - 110*i + edge + noise : 758 + 95*i - edge*.61 + noise*.6)
      }
      c.lineTo(1600, top ? 0 : 1024)
      c.fill()
    }
  }
  if (key === 'collapse') {
    for (let i = 0; i < 41; i++) {
      const x = (i * 317) % 1536, y = 60 + (i*i*89) % 670
      const size = 16 + i*1.6
      c.fillStyle = i%2 ? '#20343c' : '#3b5256'
      c.beginPath()
      c.moveTo(x-size,y)
      c.lineTo(x,y-size)
      c.lineTo(x+size,y-size*.3)
      c.lineTo(x+size*.5,y+size)
      c.fill()
    }
    for (let i = 0; i < 4; i++) {
      c.save()
      c.translate(490+i*126,620+Math.sin(i)*40)
      figure(c,COLORS[i])
      c.restore()
    }
  }
  for (let i = 0; i < 230; i++) {
    const r = 1 + i % 3
    box(c, i % 2 ? '#ffe5a380' : '#81f2e67a', Math.random()*1536, Math.random()*1024, r, r, r)
  }
}

function figure(c: Context, color: string) {
  box(c, '#12202b', 23, 69, 44, 66, 14)
  box(c, '#1d3141', 41, 105, 20, 55, 8)
  box(c, '#1d3141', 70, 105, 20, 55, 8)
  box(c, color, 36, 63, 62, 65, 17)
  box(c, '#00000040', 41, 75, 22, 46, 12)
  box(c, '#2c2324', 32, 13, 70, 61, 29)
  box(c, '#e8ad83', 52, 31, 48, 39, 17)
  box(c, '#15212b', 84, 43, 6, 10, 3)
  box(c, color, 33, 22, 69, 10, 4)
  c.shadowColor = '#ffe693'
  c.shadowBlur = 18
  box(c, '#fff7d3', 88, 15, 21, 21, 10)
}

const glyphs = [
  'M33 61L64 30L95 61M64 33V99',
  'M38 61V39Q45 27 52 39V61V27Q59 15 66 27V61V33Q73 21 80 33V63V45Q87 33 94 45V79Q88 109 57 102L25 72Q18 59 38 66Z',
  'M22 46H43L51 33H77L85 46H106V96H22ZM82 70A18 18 0 1 1 46 70A18 18 0 1 1 82 70',
  'M38 99L60 78H88L72 55L46 69M69 37A10 10 0 1 1 49 37A10 10 0 1 1 69 37M64 78L88 99',
  'M22 86Q53 19 101 43M85 22L104 44L79 56',
  'M49 36V92M79 36V92',
  'M64 104Q7 39 64 25Q121 39 64 104M69 52A5 5 0 1 1 59 52A5 5 0 1 1 69 52',
  'M22 58L45 32H83L106 58L64 102ZM22 58H106M45 32L64 102L83 32',
]

export function placeholder(a: Asset) {
  const canvas = document.createElement('canvas')
  canvas.width = a.width * (a.frames ?? 1)
  canvas.height = a.height
  const c = canvas.getContext('2d')!
  const w = a.width, h = a.height
  switch (a.category) {
    case 'bg': case 'story':
      c.scale(w / 1536, h / 1024)
      cavern(c, a.key)
      break
    case 'chars':
      c.scale(w / 128, h / 160)
      figure(c, COLORS[FRIENDS.findIndex(key => key === a.key)] ?? '#75b9a7')
      break
    case 'tiles':
      c.fillStyle = a.key === 'wood' ? '#624533' : '#283941'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 2500; i++) {
        c.fillStyle = i % 2 ? '#000b1425' : '#badacf0f'
        c.fillRect(Math.random()*w, Math.random()*h, Math.random()*16, Math.random()*6)
      }
      break
    case 'props':
      box(c, '#1c2a30', 0, 0, w, h, w/5)
      box(c, a.key.startsWith('rock') ? '#ad7947' : '#486164', 4, 4, w-8, h-10, w/5)
      c.fillStyle = '#fff1bd'
      c.textAlign = 'center'
      c.font = '700 ' + Math.round(Math.min(w,h)*.21) + 'px Nunito'
      c.fillText(a.key.replaceAll('_',' '), w/2, h*.56, w*.85)
      break
    case 'ui':
      if (a.key === 'app_icon') {
        c.scale(w/1536,h/1024)
        cavern(c,a.key)
        break
      }
      c.scale(w/128, h/128)
      c.strokeStyle = '#fff9df'
      c.lineCap = c.lineJoin = 'round'
      c.lineWidth = 9
      for (const glyph of glyphs) {
        c.stroke(new Path2D(glyph))
        c.translate(128, 0)
      }
  }
  return canvas
}
