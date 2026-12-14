// Headless Chrome driver for visual and gameplay checks (needs google-chrome and the dev server).
// Usage: SIZE=960,432 [TOUCH=1] node tools/test/drive.mjs <url> <steps.json> <outdir>
// steps: [{click:[x,y,'left'|'right']} | {drag:[x,y,dx,dy,n]} | {wait:ms} | {down:"KeyD"} | {up:"KeyD"} | {tap:"KeyE"} | {shot:"name"} | {eval:"js"}]
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire('/home/rafat/Storage/PERSONALPROJECTS/Hollow/server/package.json')
const WebSocket = require('ws')
const [url, stepsFile, out] = process.argv.slice(2)
const steps = JSON.parse(readFileSync(stepsFile, 'utf8'))
mkdirSync(out, { recursive: true })
const port = 9333
const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=' + (process.env.SIZE || '1600,720'),
  '--user-data-dir=' + out + '/profile', '--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--no-first-run', 'about:blank'], { stdio: 'ignore' })
const sleep = ms => new Promise(r => setTimeout(r, ms))
let target
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200)
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page') } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise(r => ws.on('open', r))
let id = 0; const pending = new Map(); const logs = []
ws.on('message', m => {
  const d = JSON.parse(m)
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) }
  if (d.method === 'Runtime.consoleAPICalled') logs.push(d.params.type + ': ' + d.params.args.map(a => a.value ?? a.description).join(' '))
  if (d.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION: ' + JSON.stringify(d.params.exceptionDetails).slice(0, 600))
})
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
await send('Runtime.enable'); await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', { width: +(process.env.SIZE || '1600,720').split(',')[0], height: +(process.env.SIZE || '1600,720').split(',')[1], deviceScaleFactor: 1, mobile: false })
if (process.env.TOUCH) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
await send('Page.navigate', { url })
const codes = { KeyF: [70, 'f'], KeyG: [71, 'g'], KeyH: [72, 'h'], ShiftLeft: [16, 'Shift'], Digit1: [49, '1'], Digit2: [50, '2'], Digit3: [51, '3'], Digit4: [52, '4'], Digit5: [53, '5'], Digit6: [54, '6'], KeyD: [68, 'd'], KeyA: [65, 'a'], KeyW: [87, 'w'], KeyS: [83, 's'], KeyE: [69, 'e'], KeyQ: [81, 'q'], KeyC: [67, 'c'], KeyN: [78, 'n'], Space: [32, ' '], Escape: [27, 'Escape'], F1: [112, 'F1'] }
const key = (type, code) => send('Input.dispatchKeyEvent', { type, code, key: codes[code][1], windowsVirtualKeyCode: codes[code][0] })
for (const s of steps) {
  if (s.wait) await sleep(s.wait)
  if (s.down) await key('keyDown', s.down)
  if (s.up) await key('keyUp', s.up)
  if (s.tap) { await key('keyDown', s.tap); await sleep(80); await key('keyUp', s.tap) }
  if (s.eval) { const r = await send('Runtime.evaluate', { expression: s.eval, returnByValue: true, awaitPromise: true }); logs.push('EVAL ' + JSON.stringify(r.result?.result?.value ?? r.result)) }
  if (s.click) { const [x, y, b = 'left'] = s.click; await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: b, buttons: b === 'left' ? 1 : 2, clickCount: 1 }); await sleep(60); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: b, buttons: 0, clickCount: 1 }) }
  if (s.drag) { const [x, y, dx, dy, n = 10] = s.drag; await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); for (let i = 1; i <= n; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + dx * i / n, y: y + dy * i / n, button: 'left', buttons: 1 }); await sleep(30) } await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + dx, y: y + dy, button: 'left', buttons: 0, clickCount: 1 }) }
  if (s.touch) { const [type, pts] = s.touch; await send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) }) }
  if (s.shot) { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${out}/${s.shot}.png`, Buffer.from(r.result.data, 'base64')) }
}
console.log(logs.filter(l => !/\[vite\]/.test(l)).slice(-40).join('\n'))
ws.close(); chrome.kill()
