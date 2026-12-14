import type Phaser from 'phaser'

// Draw fractured strata once, with a repeatable silhouette for each client.
export function rubble(scene: Phaser.Scene, x: number, y: number, width: number, height: number) {
  const g = scene.add.graphics({x,y}).setDepth(1)
  let seed = 192
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let row = 0; row < height; row += 56) {
    for (let col = 0; col < width; col += 68) {
      const left = col - rand()*14, top = row - rand()*13
      const w = Math.min(84,width-col+15), h = 49 + rand()*24
      g.fillStyle(0x101f29)
      g.beginPath().moveTo(left,top+21).lineTo(left+13,top).lineTo(left+w,top+7)
        .lineTo(left+w-5,top+h).lineTo(left+9,top+h-3).closePath().fillPath()
      g.fillStyle(rand() > .5 ? 0x566067 : 0x414a51)
      g.fillTriangle(left,top+21,left+13,top,left+w,top+7)
      g.fillStyle(0x353f48)
      g.fillTriangle(left,top+21,left+w,top+7,left+12,top+h-7)
      g.fillStyle(0x93918a)
      g.fillTriangle(left,top+21,left+13,top,left+31,top+3)
    }
  }
  return g
}
