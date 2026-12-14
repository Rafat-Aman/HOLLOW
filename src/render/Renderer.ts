import * as T from 'three'
import { QUALITY } from '../config'
import { save } from '../game/systems/Save'
import type { Physics } from '../physics/World'

export class Renderer {
  private high = false
  gl!: T.WebGLRenderer
  constructor() { this.resize() }
  resize() {
    const quality = save.settings.quality
    const high = quality === 'High'
    if (!this.gl || high !== this.high) {
      this.gl?.dispose()
      this.gl?.forceContextLoss()
      this.high = high
      this.gl = new T.WebGLRenderer({antialias:high, powerPreference:'high-performance'})
      this.gl.outputColorSpace = T.SRGBColorSpace
      this.gl.toneMapping = T.NeutralToneMapping
      this.gl.shadowMap.enabled = false
      document.querySelector('#game')!.replaceChildren(this.gl.domElement)
    }
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1,QUALITY[quality]))
    this.gl.setSize(innerWidth,innerHeight)
  }
}
export class Debug {
  private elapsed = 0
  private frames = 0
  private lines = new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x7bffde,depthTest:false}))
  constructor(private el: HTMLElement, scene: T.Scene) {
    this.lines.visible = false
    this.lines.frustumCulled = false
    this.lines.renderOrder = 99
    scene.add(this.lines)
  }
  toggle() { this.lines.visible = !this.lines.visible }
  update(dt: number, physics: Physics, gl: T.WebGLRenderer) {
    if (this.lines.visible) {
      const {vertices} = physics.world.debugRender()
      this.lines.geometry.dispose()
      this.lines.geometry = new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(vertices,3))
    }
    this.frames++
    this.elapsed += dt
    if (this.elapsed < .5) return
    let active = 0
    physics.world.forEachActiveRigidBody(() => active++)
    const {calls,triangles} = gl.info.render
    this.el.textContent = Math.round(this.frames / this.elapsed) + ' fps · ' + calls + ' calls · ' + triangles + ' tris · ' + active + ' active'
    this.elapsed = this.frames = 0
  }
}
