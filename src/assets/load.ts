import type Phaser from 'phaser'
import { images, optionalJSON, resolveAsset, type Asset, type Metadata } from './manifest'
import { placeholder } from './placeholder'

let metadata: Metadata = {}
export async function readManifest() {
  metadata = await optionalJSON('images/manifest.json', {})
}

async function load(textures: Phaser.Textures.TextureManager, spec: Asset) {
  const image = new Image()
  image.src = 'assets/' + spec.path
  let a = resolveAsset(spec, metadata)
  let texture: Phaser.Textures.Texture | null
  try {
    await image.decode()
    texture = textures.addImage(a.key, image)
  } catch {
    a = resolveAsset(spec, metadata, true)
    texture = textures.addCanvas(a.key, placeholder(a))
  }
  if (!texture || !a.frames) return
  const count = Math.min(a.frames, Math.floor(texture.source[0].width / a.width))
  for (let i = 0; i < count; i++) texture.add(i, 0, i * a.width, 0, a.width, a.height)
}

export async function loadChapter(textures: Phaser.Textures.TextureManager, chapter: number,
  progress?: (fraction: number) => void) {
  const pending = []
  for (const a of images) {
    if (a.chapter === chapter && !textures.exists(a.key)) pending.push(a)
    if (a.chapter && a.chapter !== chapter && textures.exists(a.key)) textures.remove(a.key)
  }
  let done = 0
  await Promise.all(pending.map(async asset => {
    await load(textures, asset)
    progress?.(++done / pending.length)
  }))
}
