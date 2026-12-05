import type { NilaiFlag } from '@/api/types'

export type JenisFlag = 'int' | 'bool' | 'pilih'
export interface FlagIzin {
  k: string
  g: 'Rendering' | 'Geometry' | 'User interface'
  n: string
  j: JenisFlag
  min?: number
  max?: number
  o?: [number, string][]
  r: NilaiFlag | null
  d?: string
}

export const IZIN: FlagIzin[] = [
  { k: 'DFIntDebugFRMQualityLevelOverride', g: 'Rendering', n: 'Graphics quality level', j: 'int', min: 1, max: 21, r: 1, d: 'Forces Roblox’s graphics level. 1 is the lowest.' },
  { k: 'DFFlagTextureQualityOverrideEnabled', g: 'Rendering', n: 'Override texture quality', j: 'bool', r: true, d: 'Needed for Texture quality below.' },
  { k: 'DFIntTextureQualityOverride', g: 'Rendering', n: 'Texture quality', j: 'pilih', o: [[0, 'Lowest'], [1, 'Low'], [2, 'Medium'], [3, 'High']], r: 0 },
  { k: 'FIntDebugForceMSAASamples', g: 'Rendering', n: 'Anti-aliasing (MSAA)', j: 'pilih', o: [[0, 'Off'], [1, '1×'], [2, '2×'], [4, '4×'], [8, '8×']], r: 0 },
  { k: 'FIntFRMMinGrassDistance', g: 'Rendering', n: 'Grass start distance', j: 'int', min: 0, max: 10000, r: 0 },
  { k: 'FIntFRMMaxGrassDistance', g: 'Rendering', n: 'Grass end distance', j: 'int', min: 0, max: 10000, r: 0, d: '0 removes grass.' },
  { k: 'DFFlagDebugPauseVoxelizer', g: 'Rendering', n: 'Pause lighting updates', j: 'bool', r: true, d: 'Lighting stops updating once the map has loaded.' },
  { k: 'FFlagDebugSkyGray', g: 'Rendering', n: 'Plain grey sky', j: 'bool', r: true },
  { k: 'FFlagDebugGraphicsPreferD3D11', g: 'Rendering', n: 'Prefer Direct3D 11', j: 'bool', r: null },
  { k: 'FFlagDebugGraphicsPreferVulkan', g: 'Rendering', n: 'Prefer Vulkan', j: 'bool', r: null, d: 'Tested in CAM: no gain.' },
  { k: 'FFlagDebugGraphicsPreferOpenGL', g: 'Rendering', n: 'Prefer OpenGL', j: 'bool', r: null },
  { k: 'DFFlagDisableDPIScale', g: 'Rendering', n: 'Ignore Windows display scaling', j: 'bool', r: null, d: 'Full resolution on scaled displays: sharper, but heavier.' },
  { k: 'FFlagHandleAltEnterFullscreenManually', g: 'Rendering', n: 'Roblox handles Alt+Enter', j: 'bool', r: null },
  { k: 'DFIntCSGLevelOfDetailSwitchingDistance', g: 'Geometry', n: 'Union detail distance', j: 'int', min: 0, max: 10000, r: null },
  { k: 'DFIntCSGLevelOfDetailSwitchingDistanceL12', g: 'Geometry', n: 'Union detail distance, level 1 to 2', j: 'int', min: 0, max: 10000, r: null },
  { k: 'DFIntCSGLevelOfDetailSwitchingDistanceL23', g: 'Geometry', n: 'Union detail distance, level 2 to 3', j: 'int', min: 0, max: 10000, r: null },
  { k: 'DFIntCSGLevelOfDetailSwitchingDistanceL34', g: 'Geometry', n: 'Union detail distance, level 3 to 4', j: 'int', min: 0, max: 10000, r: null },
  { k: 'FIntGrassMovementReducedMotionFactor', g: 'User interface', n: 'Grass movement', j: 'int', min: 0, max: 100, r: 0, d: '0 stops grass from swaying.' },
]

export const PER_IZIN: Record<string, FlagIzin> = Object.fromEntries(IZIN.map((f) => [f.k, f]))

export const GRUP: { g: FlagIzin['g']; ket: string }[] = [
  { g: 'Rendering', ket: 'Graphics level, textures, anti-aliasing, grass, lighting and the graphics API.' },
  { g: 'Geometry', ket: 'Tested in CAM: no gain, and more memory with Deep AFK. Not in Lowest allowed.' },
  { g: 'User interface', ket: 'Motion in the world.' },
]

export function tampilNilai(f: FlagIzin, v: NilaiFlag): string {
  if (f.j === 'bool') return v ? 'On' : 'Off'
  if (f.j === 'pilih') return f.o?.find(([x]) => x === v)?.[1] ?? String(v)
  return String(v)
}

export const NAMA_SAH = /^[A-Za-z][A-Za-z0-9_]{0,199}$/

function jenisNama(nama: string) {
  const m = /^(?:D|S)?F(Flag|Int|String|Log)/.exec(nama)
  return m ? m[1] : ''
}
export function uraiNilai(nama: string, teks: string): NilaiFlag {
  const t = String(teks).trim()
  const j = jenisNama(nama)
  if (j === 'Flag' && /^(true|false)$/i.test(t)) return t.toLowerCase() === 'true'
  if ((j === 'Int' || j === 'Log') && /^-?\d+$/.test(t)) return Number(t)
  return String(teks)
}
export const teksNilai = (v: NilaiFlag) => (typeof v === 'string' ? v : JSON.stringify(v))

export function normalNilai(f: FlagIzin, v: NilaiFlag | undefined): NilaiFlag | undefined {
  if (typeof v !== 'string') return v
  const t = v.trim()
  if (f.j === 'bool') return /^(true|false)$/i.test(t) ? t.toLowerCase() === 'true' : v
  return /^-?\d+$/.test(t) ? Number(t) : v
}

export function saringFlags(obj: Record<string, unknown>): { flags: Record<string, NilaiFlag>; buruk: string[] } {
  const flags: Record<string, NilaiFlag> = {}
  const buruk: string[] = []
  for (const [k, v] of Object.entries(obj)) {
    if (!NAMA_SAH.test(k) || !['string', 'number', 'boolean'].includes(typeof v)) {
      buruk.push(k)
      continue
    }
    const f = PER_IZIN[k]
    flags[k] = f ? (normalNilai(f, v as NilaiFlag) as NilaiFlag) : (v as NilaiFlag)
  }
  return { flags, buruk }
}
