import { create } from 'zustand'
import type { ModeServer } from '@/logic/luncur'
import type { Antrean } from '@/stores/cam'

const KUNCI_MODE = 'cam.modeServerGame'
const bacaMode = (): Record<string, ModeServer> => {
  try {
    const v = JSON.parse(localStorage.getItem(KUNCI_MODE) || '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}
export const useModeGame = create<{ mode: Record<string, ModeServer> }>(() => ({ mode: bacaMode() }))
export const setModeGame = (place: string, m: ModeServer) => {
  useModeGame.setState((s) => ({ mode: { ...s.mode, [place]: m } }))
  try { localStorage.setItem(KUNCI_MODE, JSON.stringify(useModeGame.getState().mode)) } catch {  }
}

export type AsalRencana = 'bilah' | 'pil' | 'hasil' | null
export type PesawatBilah = 'pergi' | 'kembali' | null

export const useRencana = create<{
  buka: boolean
  ids: string[] | null
  instan: boolean
  asal: AsalRencana
  menyiapkan: boolean
  pesawat: PesawatBilah
  hasilAkhir: Antrean['item'] | null
}>(() => ({ buka: false, ids: null, instan: false, asal: null, menyiapkan: false, pesawat: null, hasilAkhir: null }))

export const bukaRencana = (ids: string[] | null = null, instan = false, asal: AsalRencana = null) => useRencana.setState({ buka: true, ids, instan, asal })
export const tutupRencana = () => useRencana.setState({ buka: false, ids: null, asal: null, menyiapkan: false })

let pewaktuKembali = 0
export function setPesawatBilah(p: PesawatBilah) {
  window.clearTimeout(pewaktuKembali)
  useRencana.setState({ pesawat: p })
  if (p === 'kembali') pewaktuKembali = window.setTimeout(() => { if (useRencana.getState().pesawat === 'kembali') useRencana.setState({ pesawat: null }) }, 340)
}

export const usePilihKlik = create<{ aktif: boolean }>(() => ({ aktif: false }))
export const setPilihKlik = (aktif: boolean) => usePilihKlik.setState({ aktif })

let animasiHapus: ((ids: string[]) => Promise<void>) | null = null
export const pasangAnimasiHapus = (f: typeof animasiHapus) => {
  animasiHapus = f
}
export const jalankanAnimasiHapus = (ids: string[]) => (animasiHapus ? animasiHapus(ids).catch(() => undefined) : Promise.resolve())
