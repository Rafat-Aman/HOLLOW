export const SAVE_KEY = 'hollow.save.v1'
export function defaults() {
  return {
    unlocked: [1],
    collectibles: {} as Record<string, string[]>,
    photos: [] as string[],
    seenControls: false,
    chapter: 1,
    area: '',
    settings: { quality: 'Medium' as 'Low' | 'Medium' | 'High', sensitivity: 1, invertY: false, music: .65, sfx: .8, controlSize: 1, haptics: true, autoCamera: true, nickname: 'Mira', serverURL: 'ws://localhost:8787' },
  }
}
type Save = ReturnType<typeof defaults>
function ids(input: unknown): string[] {
  return Array.isArray(input) ? [...new Set(input.filter(v => typeof v === 'string'))] : []
}

export function readSave(raw: string | null): Save {
  const data = defaults()
  if (!raw) return data
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed.unlocked)) {
      for (const n of parsed.unlocked) {
        if (Number.isSafeInteger(n) && n > 0 && !data.unlocked.includes(n)) data.unlocked.push(n)
      }
    }
    data.photos = ids(parsed.photos)
    for (const [key, list] of Object.entries(parsed.collectibles ?? {})) {
      if (/^[1-9]\d*$/.test(key)) data.collectibles[key] = ids(list)
    }
    data.seenControls = parsed.seenControls === true
    if (Number.isSafeInteger(parsed.chapter) && parsed.chapter >= 1 && parsed.chapter <= 9) data.chapter = parsed.chapter
    if (typeof parsed.area === 'string' && /^[0-9a-z-]{1,16}$/.test(parsed.area)) data.area = parsed.area
    const s = parsed.settings
    if (s) {
      const target = data.settings
      for (const k of ['music', 'sfx', 'controlSize'] as const) {
        const control = k === 'controlSize'
        if (Number.isFinite(s[k])) target[k] = Math.max(control ? .7 : 0, Math.min(control ? 1.4 : 1, s[k]))
      }
      if (['Low','Medium','High'].includes(s.quality)) target.quality = s.quality
      if (Number.isFinite(s.sensitivity)) target.sensitivity = Math.max(.25, Math.min(3, s.sensitivity))
      target.invertY = s.invertY === true
      if (typeof s.haptics === 'boolean') target.haptics = s.haptics
      if (typeof s.autoCamera === 'boolean') target.autoCamera = s.autoCamera
      if (typeof s.nickname === 'string' && s.nickname.trim()) target.nickname = s.nickname.trim().slice(0, 20)
      if (typeof s.serverURL === 'string') target.serverURL = s.serverURL.slice(0, 256)
    }
    return data
  } catch { return defaults() }
}

export const save = (() => {
  try { return readSave(localStorage.getItem(SAVE_KEY)) } catch { return defaults() }
})()

export function rocksFound() {
  return Object.values(save.collectibles).reduce((sum, ids) => sum + ids.length, 0)
}

export function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)) } catch { /* Session-only storage. */ }
}

export function remember(list: string[], id: string) {
  if (!list.includes(id)) {
    list.push(id)
    persist()
  }
}
