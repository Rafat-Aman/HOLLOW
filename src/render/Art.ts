import * as T from 'three'
import { images } from '../assets/manifest'
import { down, Group, type Physics } from '../physics/World'

export type Brush = (ctx: CanvasRenderingContext2D, w: number, h: number) => void
export function canvas(w: number, h: number, paint: Brush) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!,w,h)
  return c
}

// Keep the canvas stable so materials and cloned atlas views survive late loads.
export function paintAsset(key: string, target: HTMLCanvasElement, ready?: () => void, failed?: () => void) {
  const asset = images.find(a => a.key === key)
  if (!asset) return failed?.()
  const img = new Image()
  img.onload = () => {
    const ctx = target.getContext('2d')!
    ctx.clearRect(0,0,target.width,target.height)
    ctx.drawImage(img,0,0,target.width,target.height)
    ready?.()
  }
  img.onerror = () => failed?.()
  img.src = 'assets/' + asset.path
}
const noise: Brush = (c,w,h) => {
  c.fillStyle = '#dacdb5'
  c.fillRect(0,0,w,h)
  for (let i=0;i<6000;i++) {
    c.fillStyle = i%2 ? '#503f2530' : '#ffffff38'
    c.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*8,2+Math.random()*4)
  }
}
export const halo: Brush = (c,w,h) => {
  const g = c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
  g.addColorStop(0,'white')
  g.addColorStop(.45,'#ffffff99')
  g.addColorStop(1,'#ffffff00')
  c.fillStyle = g
  c.fillRect(0,0,w,h)
}
export function texture(key: string, paint = noise, width = 256, height = width) {
  const c = canvas(width,height,paint)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  if (key) paintAsset(key,c,() => { map.needsUpdate = true })
  return map
}
export class Art {
  private ramp = new T.DataTexture(new Uint8Array([92,174,255]),3,1,T.RedFormat)
  private tiles = new Map<string,T.CanvasTexture>()
  readonly glow = texture('',halo,64)
  readonly shade = new T.MeshBasicMaterial({map:this.glow,color:0x17232c,transparent:true,depthWrite:false,opacity:.65})
  readonly ink = new T.MeshBasicMaterial({side:T.BackSide,color:0x302437})
  readonly enamel: T.MeshToonMaterial
  constructor() {
    this.ramp.needsUpdate = true
    this.enamel = this.toon(0xffffff)
    this.enamel.vertexColors = true
    this.ink.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>','vec3 transformed = position + normal * .011;')
    }
  }
  tile(key: string) {
    let map = this.tiles.get(key)
    if (!map) {
      map = texture(key,noise,512)
      map.wrapS = map.wrapT = T.RepeatWrapping
      this.tiles.set(key,map)
    }
    return map
  }
  toon(color: T.ColorRepresentation, key?: string) {
    return new T.MeshToonMaterial({color, map:key ? this.tile(key) : null, gradientMap:this.ramp})
  }
  outlined(geometry: T.BufferGeometry, material: T.Material = this.enamel) {
    const mesh = new T.Mesh(geometry,material)
    mesh.add(new T.Mesh(geometry,this.ink))
    return mesh
  }
  light(color: number, size: number) {
    const sprite = new T.Sprite(new T.SpriteMaterial({color,map:this.glow,blending:T.AdditiveBlending,depthWrite:false}))
    sprite.scale.setScalar(size)
    return sprite
  }
  blob(scene: T.Scene, physics: Physics, size: number) {
    const plane = new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),this.shade)
    const up = new T.Vector3(0,1,0)
    scene.add(plane)
    return (at: T.Vector3) => {
      const hit = physics.ray(at,down,12,Group.world)
      plane.visible = !!hit
      if (!hit) return
      plane.position.copy(at)
      plane.position.y -= hit.timeOfImpact - .025
      plane.quaternion.setFromUnitVectors(up,hit.normal as T.Vector3)
      plane.scale.setScalar(size / (1 + hit.timeOfImpact*.11))
    }
  }
}

export function disposeScene(scene: T.Scene) {
  const materials = new Set<T.Material>()
  const textures = new Set<T.Texture>()
  scene.traverse(o => {
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Sprite || o instanceof T.InstancedMesh) {
      if (o instanceof T.InstancedMesh) o.dispose()
      o.geometry.dispose()
      if (Array.isArray(o.material)) o.material.forEach(m => materials.add(m))
      else materials.add(o.material)
    }
    if (o instanceof T.Light) o.dispose()
  })
  for (const m of materials) {
    for (const v of Object.values(m)) if (v instanceof T.Texture) textures.add(v)
    m.dispose()
  }
  for (const t of textures) t.dispose()
}
