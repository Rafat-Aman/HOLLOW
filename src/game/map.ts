export interface Point { x: number, y: number }
export interface Rect extends Point { w: number, h: number }
export type Block = Rect & { tile: string }

const tiles = '#v-H~!'

export function parseMap(rows: readonly string[]) {
  const width = rows[0]?.length, height = rows.length
  if (!width || rows.some(row => row.length !== width)) throw Error('Expected a nonempty rectangular map')
  const anchors: Record<string, Point> = {}
  const blocks: Block[] = []
  const used = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = rows[y][x]
      if (tile === '.' || tile === ' ' || used[y*width+x]) continue
      if (!tiles.includes(tile)) {
        if (anchors[tile]) throw Error('Duplicate anchor ' + tile)
        anchors[tile] = { x: x + .5, y: y + 1 }
        continue
      }
      let w = 1, h = 1
      while (x+w < width && rows[y][x+w] === tile && !used[y*width+x+w]) w++
      outer: while (y+h < height && tile !== 'v' && tile !== '-') {
        for (let i = 0; i < w; i++) {
          if (rows[y+h][x+i] !== tile || used[(y+h)*width+x+i]) break outer
        }
        h++
      }
      for (let i = y; i < y+h; i++) used.fill(1, i*width+x, i*width+x+w)
      blocks.push({ tile, x, y, w, h })
    }
  }
  return { anchors, blocks, width, height }
}
