import { create } from 'zustand'
import { api } from '@/api/api'
import type { FflagView, NilaiFlag, PresetFlag } from '@/api/types'
import { beriTahu, tanya } from '@/stores/cam'

export type Flags = Record<string, NilaiFlag>

export type DialogPreset = { jenis: 'baru' } | { jenis: 'salin' } | { jenis: 'ganti'; id: string }

interface StateFlag {
  view: FflagView | null
  status: 'memuat' | 'siap' | 'galat'
  galat: string
  pilih: string
  kerja: Flags
  ganti: number
  sibuk: boolean
  dialog: DialogPreset | null
}

export const useFlag = create<StateFlag>(() => ({ view: null, status: 'memuat', galat: '', pilih: '', kerja: {}, ganti: 0, sibuk: false, dialog: null }))
const set = useFlag.setState
const get = useFlag.getState

const urut = (o: Flags) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]))
export const samaFlag = (a: Flags, b: Flags) => urut(a) === urut(b)
export const presetDari = (v: FflagView | null, id: string): PresetFlag | undefined => v?.preset.find((p) => p.id === id)
export const namaPreset = (id: string) => presetDari(get().view, id)?.nama ?? id

export function adaUbahan(s: Pick<StateFlag, 'view' | 'pilih' | 'kerja'> = get()) {
  const p = presetDari(s.view, s.pilih)
  return !!p && !samaFlag(s.kerja, p.flags)
}

function terima(v: FflagView, pilih?: string, jaga = false) {
  const s = get()
  const id = pilih ?? s.pilih
  const ada = v.preset.some((p) => p.id === id) ? id : v.dipakai
  const p = v.preset.find((x) => x.id === ada)
  const tetap = jaga && ada === s.pilih
  set({
    view: v,
    status: 'siap',
    galat: '',
    pilih: ada,
    kerja: tetap ? s.kerja : { ...(p?.flags ?? {}) },
    ganti: ada !== s.pilih && s.pilih !== '' ? s.ganti + 1 : s.ganti,
  })
}

export async function muatFlag() {
  if (!get().view) set({ status: 'memuat' })
  try {
    terima(await api.fflagDaftar(), undefined, true)
  } catch (e) {
    if (!get().view) set({ status: 'galat', galat: String(e) })
    beriTahu(`Couldn’t load Fast Flags: ${e}`, 'salah')
  }
}

async function jalan<T>(f: () => Promise<T>): Promise<T | undefined> {
  set({ sibuk: true })
  try {
    return await f()
  } catch (e) {
    beriTahu(String(e), 'salah')
    void muatFlag()
    return undefined
  } finally {
    set({ sibuk: false })
  }
}

async function bolehBuang() {
  const s = get()
  if (!adaUbahan(s)) return true
  return tanya({ judul: 'Discard unsaved changes?', pesan: `Your changes to ${namaPreset(s.pilih)} aren’t saved.`, labelYa: 'Discard', bahaya: true })
}

export async function bukaPreset(id: string) {
  const s = get()
  if (id === s.pilih || !s.view) return
  if (!(await bolehBuang())) return
  const p = presetDari(get().view, id)
  if (p) set({ pilih: id, kerja: { ...p.flags }, ganti: get().ganti + 1 })
}

export function setNilai(k: string, v: NilaiFlag | undefined) {
  const kerja = { ...get().kerja }
  if (v === undefined) delete kerja[k]
  else kerja[k] = v
  set({ kerja })
}
export const setKerja = (kerja: Flags) => set({ kerja })
export const batalUbahan = () => set({ kerja: { ...(presetDari(get().view, get().pilih)?.flags ?? {}) } })
export const bukaDialog = (dialog: DialogPreset | null) => set({ dialog })

export async function bukaPresetBaru() {
  if (await bolehBuang()) bukaDialog({ jenis: 'baru' })
}

export const namaSalinan = (nama: string, akhiran: string) => `${nama.slice(0, 40 - akhiran.length).trimEnd()}${akhiran}`

export async function pakaiPreset(id: string) {
  const mati = get().view?.terapkan === false
  const v = await jalan(() => api.fflagPakai(id))
  if (!v) return
  terima(v, undefined, true)
  beriTahu(`${namaPreset(id)} is used from the next launch.${mati ? ' Fast Flags are on again.' : ''}`, 'benar')
}

export async function setTerapkan(aktif: boolean) {
  const v = await jalan(() => api.fflagTerapkan(aktif))
  if (!v) return
  terima(v, undefined, true)
  beriTahu(aktif ? `Fast Flags on: ${namaPreset(v.dipakai)} is written before the next launch.` : 'Fast Flags off. The flags CAM wrote were removed from the Roblox client.', 'benar')
}

export async function simpanPreset() {
  const s = get()
  const p = presetDari(s.view, s.pilih)
  if (!p || p.bawaan) return
  const v = await jalan(() => api.fflagPresetSimpan(p.id, p.nama, s.kerja, false))
  if (!v) return
  terima(v, p.id)
  beriTahu(v.dipakai === p.id && v.terapkan ? `Saved ${p.nama}. Written to the Roblox client.` : `Saved ${p.nama}.`, 'benar')
}

export async function presetBaru(nama: string, flags: Flags, pakai: boolean) {
  const v = await jalan(() => api.fflagPresetSimpan(null, nama, flags, pakai))
  if (!v) return false
  const baru = v.preset.find((p) => !p.bawaan && p.nama.toLowerCase() === nama.trim().toLowerCase())
  terima(v, baru?.id)
  beriTahu(pakai ? `Saved ${nama.trim()}. It is used from the next launch.` : `Saved ${nama.trim()}.`, 'benar')
  return true
}

export async function gantiNama(id: string, nama: string) {
  const p = presetDari(get().view, id)
  if (!p || p.bawaan) return false
  const v = await jalan(() => api.fflagPresetSimpan(id, nama, p.flags, false))
  if (!v) return false
  terima(v, undefined, true)
  return true
}

export async function duplikat(id: string) {
  const s = get()
  const p = presetDari(s.view, id)
  if (!p || !s.view) return
  const dipakai = new Set(s.view.preset.map((x) => x.nama.toLowerCase()))
  let nama = namaSalinan(p.nama, ' (copy)')
  for (let n = 2; dipakai.has(nama.toLowerCase()); n++) nama = namaSalinan(p.nama, ` (copy ${n})`)
  if (!(await bolehBuang())) return
  await presetBaru(nama, { ...p.flags }, false)
}

export async function hapusPreset(id: string) {
  const s = get()
  const p = presetDari(s.view, id)
  if (!p || p.bawaan || !s.view) return
  const dipakai = s.view.dipakai === id
  const ok = await tanya({
    judul: `Delete ${p.nama}?`,
    pesan: dipakai ? 'It is used for launches. Launches will use Lowest allowed instead.' : 'This can’t be undone.',
    labelYa: 'Delete',
    bahaya: true,
  })
  if (!ok) return
  const v = await jalan(() => api.fflagPresetHapus(id))
  if (!v) return
  terima(v, s.pilih === id ? v.dipakai : undefined, s.pilih !== id)
  beriTahu(`Deleted ${p.nama}.`, 'benar')
}

export async function salinJson(flags: Flags) {
  try {
    await api.salinTeks(JSON.stringify(flags, null, 2))
    beriTahu('Copied the flags as JSON.', 'benar')
  } catch (e) {
    beriTahu(String(e), 'salah')
  }
}
