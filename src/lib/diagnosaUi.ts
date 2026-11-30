import { useCam } from '@/stores/cam'
import { usePasangUpdate } from '@/stores/pembaruan'
import { useModeGame } from '@/stores/rencanaLuncur'
import { useUIStore } from '@/stores/uiStore'

const baca = (k: string) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}

export function ringkasanUi(): string {
  const c = useCam.getState()
  const akar = document.documentElement
  const mode = useModeGame.getState().mode
  const hitung: Record<string, number> = {}
  for (const v of Object.values(mode)) {
    const nama = { '': 'Roblox picks', sepi: 'Emptiest', sendiri: 'Own private', pilih: 'All together' }[v] ?? v
    hitung[nama] = (hitung[nama] || 0) + 1
  }
  const pasang = usePasangUpdate.getState()
  const baris = [
    `Page: ${location.hash.split('?')[0] || '#/'} | window ${window.innerWidth}x${window.innerHeight} CSS px at ${window.devicePixelRatio}x | language: ${baca('cam.bahasa') || 'en'} | theme: ${akar.dataset.mode === 'terang' ? 'light' : 'dark'} | density: ${baca('cam.density') || 'default'} | sidebar folded: ${useUIStore.getState().sidebarCollapsed ? 'yes' : 'no'}`,
    `Launch plan server rule per game: ${Object.keys(mode).length ? Object.entries(hitung).map(([k, n]) => `${k} ${n}`).join(', ') : 'none set'}`,
    `Update: found at start ${c.updateAwal?.versi ?? 'none'} | install in this window: ${pasang.fase === 'diam' ? 'none running' : `${pasang.fase} ${pasang.versi}`}`,
    `Output (last 40 lines of this session, newest last; ${c.log.filter((l) => l.jenis === 'salah').length} errors among the ${c.log.length} kept):`,
    ...c.log.slice(-40).map((l) => `  ${l.jam} [${l.jenis === 'salah' ? 'error' : l.jenis === 'benar' ? 'ok' : 'info'}] ${l.pesan}`),
  ]
  return baris.join('\n')
}
