// Small deterministic value noise for terrain and rock shapes (no dependencies).

function hash(x:number,y:number,z:number) {
  let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,1440662683)
  h=Math.imul(h^(h>>>13),1274126177)
  return ((h^(h>>>16))>>>0)/4294967296
}
const fade=(t:number)=>t*t*(3-2*t)
const mix=(a:number,b:number,t:number)=>a+(b-a)*t

/** Smooth value noise in [-1, 1]. */
export function noise3(x:number,y:number,z:number) {
  const xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z)
  const u=fade(x-xi),v=fade(y-yi),w=fade(z-zi)
  const c=(i:number,j:number,k:number)=>hash(xi+i,yi+j,zi+k)
  const a=mix(mix(c(0,0,0),c(1,0,0),u),mix(c(0,1,0),c(1,1,0),u),v)
  const b=mix(mix(c(0,0,1),c(1,0,1),u),mix(c(0,1,1),c(1,1,1),u),v)
  return mix(a,b,w)*2-1
}
export function noise2(x:number,y:number) { return noise3(x,y,.5) }

/** Fractal noise: a few octaves of `noise3`, roughly in [-1, 1]. */
export function fbm(x:number,y:number,z:number,octaves=3) {
  let sum=0,amp=.5,f=1,norm=0
  for(let i=0;i<octaves;i++) {
    sum+=amp*noise3(x*f,y*f,z*f)
    norm+=amp
    amp*=.5
    f*=2.03
  }
  return sum/norm
}

/** Stepped cliffs: flat ledges every `step` metres with steep faces between. */
export function terrace(h:number,step:number,sharp=.6) {
  const k=Math.floor(h/step),f=h/step-k
  const t=f<sharp?0:fade((f-sharp)/(1-sharp))
  return (k+t)*step
}
