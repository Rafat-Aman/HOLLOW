import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { audio } from '../../assets/manifest'
import { save } from './Save'

export function impact(strong = false) {
  if (save.settings.haptics && Capacitor.getPlatform() === 'android') {
    void Haptics.impact({ style: strong ? ImpactStyle.Heavy : ImpactStyle.Light }).catch(() => {})
  }
}

type Channel = 'music' | 'ambient'
interface Track {
  key: string
  gain?: GainNode
  source?: AudioBufferSourceNode
}
class Soundscape {
  private context?: AudioContext
  private buffers = new Map<string, Promise<AudioBuffer | undefined>>()
  private tracks: Record<Channel, Track> = { music: { key: '' }, ambient: { key: '' } }

  unlock() {
    if (!window.AudioContext) return
    if (!this.context) {
      this.context = new AudioContext()
      for (const channel of ['music','ambient'] as const) void this.start(channel)
    }
    void this.context.resume()
  }

  private buffer(path: string) {
    let load = this.buffers.get(path)
    if (!load) {
      const ctx = this.context!
      load = fetch('assets/' + path).then(async response => {
        if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return
        return ctx.decodeAudioData(await response.arrayBuffer())
      }).catch(() => undefined)
      this.buffers.set(path, load)
    }
    return load
  }

  private volume(channel: Channel) {
    return channel === 'music' ? save.settings.music : save.settings.sfx * .5
  }

  refresh() {
    for (const channel of ['music','ambient'] as const) {
      this.tracks[channel].gain?.gain.setTargetAtTime(this.volume(channel), this.context!.currentTime, .05)
    }
  }

  private async start(channel: Channel, fade = 1.2) {
    const ctx = this.context, track = this.tracks[channel]
    if (!ctx || !track.key) return
    const buffer = await this.buffer(audio[channel][track.key])
    if (!buffer || this.tracks[channel] !== track) return
    const source = track.source = ctx.createBufferSource()
    const gain = track.gain = ctx.createGain()
    source.buffer = buffer
    source.loop = true
    gain.gain.setValueAtTime(0, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(this.volume(channel), ctx.currentTime + fade)
    source.connect(gain).connect(ctx.destination)
    source.start()
  }

  loop(channel: Channel, key = '', fade = 1.2) {
    const old = this.tracks[channel]
    if (old.key === key) return
    if (this.context && old.gain && old.source) {
      const t = this.context.currentTime
      const volume = old.gain.gain.value
      old.gain.gain.cancelScheduledValues(t)
      old.gain.gain.setValueAtTime(volume,t)
      old.gain.gain.linearRampToValueAtTime(0, t + fade)
      old.source.stop(t + fade)
    }
    this.tracks[channel] = { key }
    void this.start(channel, fade)
  }

  async sfx(key: string) {
    const ctx = this.context
    if (!ctx || !save.settings.sfx) return
    const buffer = await this.buffer(audio.sfx[key])
    if (!buffer) return
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = buffer
    source.playbackRate.value = .95 + Math.random() * .1
    gain.gain.value = save.settings.sfx
    source.connect(gain).connect(ctx.destination)
    source.start()
  }

  pause(paused: boolean) {
    if (paused) void this.context?.suspend()
    else void this.context?.resume()
  }
}
export const sound = new Soundscape()
