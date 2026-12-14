import { MAX_STEPS, STEP } from '../config'

export class Loop {
  private last = 0
  private debt = 0
  private frame = 0
  constructor(private tick: () => void, private draw: (alpha: number, dt: number) => void) {}
  start() {
    this.stop()
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.update)
  }
  stop() {
    cancelAnimationFrame(this.frame)
    this.debt = 0
  }
  private failures = 0
  private update = (now: number) => {
    // Schedule first: one bad frame must not freeze the game for good.
    this.frame = requestAnimationFrame(this.update)
    const dt = Math.max(0, Math.min(STEP * MAX_STEPS, (now - this.last) / 1000))
    this.last = now
    this.debt += dt
    try {
      while (this.debt >= STEP) {
        this.debt -= STEP
        this.tick()
      }
      this.draw(this.debt / STEP, dt)
    } catch (error) {
      this.debt = 0
      if (this.failures++ < 3) console.error(error)
    }
  }
}
