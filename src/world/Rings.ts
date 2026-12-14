/** Ring indices from the centre out. Cranks A, B and C are numbered 0, 1 and 2. */
export const CRANKS=[[0,1],[1,2],[2]] as const

/** Return a fresh state, so the old angles can still drive the turn animation. */
export function turn(state:readonly number[],crank:number) {
  const next=state.slice()
  for(const ring of CRANKS[crank]) next[ring]=(next[ring]+1)%4
  return next
}

export function solved(state:readonly number[]) {
  return state.every(angle=>angle===0)
}

/** Each crank is the last one that can correct its corresponding ring. */
export function presses(state:readonly number[]) {
  const a=(4-state[0])%4
  const b=(8-state[1]-a)%4
  const c=(8-state[2]-b)%4
  return [a,b,c]
}
