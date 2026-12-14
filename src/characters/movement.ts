import { MOVE, STEP } from '../config'

export function steer(speed:number, target:number, grounded:boolean, dt=STEP) {
  const rate = !grounded ? MOVE.air : target===0 ? MOVE.braking : MOVE.acceleration
  return speed + Math.max(-rate*dt,Math.min(rate*dt,target-speed))
}

export class Jump {
  grace=0
  buffer=0
  rising=false
  update(grounded:boolean,pressed:boolean,held:boolean,vy:number,dt=STEP) {
    this.grace=grounded ? MOVE.coyote : Math.max(0,this.grace-dt)
    this.buffer=pressed ? MOVE.buffer : Math.max(0,this.buffer-dt)
    if(this.grace>0 && this.buffer>0) {
      this.grace=this.buffer=0
      this.rising=true
      return MOVE.jump
    }
    if (this.rising && (!held || vy<=0)) {
      this.rising=false
      return vy>0 ? vy*.48 : vy
    }
    return vy
  }
}
