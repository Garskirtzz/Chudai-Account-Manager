import { ambilAccessCode, ambilLinkCode, ambilShareCode, api, tidur } from '@/api/api'
import type { Akun, CekLive, KemajuanUnduh, ParamLuncur, PilihanBersama, PribadiAkun, SiapPribadi } from '@/api/types'
import { beriTahu, minta, muatRiwayat, nyalakanMulti, pakaiServerTersimpan, tanya, useCam, type Antrean, type StatusItem } from '@/stores/cam'

const get = () => useCam.getState()
const set = useCam.setState

let sesiAktif: { batal: boolean } | null = null
let pemicu: Element | null = null

export const sedangLuncur = () => !!sesiAktif

export type ModeServer = '' | 'sepi' | 'sendiri' | 'pilih'

interface Opsi {
  nyalakanDulu?: boolean
  target?: { placeId: number | string; jobId?: string; gameName?: string } | null
  lewatAnggaran?: boolean
  mode?: Record<string, ModeServer> | null
  ganti?: boolean
}

type PL = ParamLuncur & { followUserId?: number }

function paramDari(t: { placeId: string | number; jobId: string; linkCode: string; gameName?: string; gameIcon?: string }): PL {
  return {
    placeId: Number(String(t.placeId).replace(/\D/g, '')) || 0,
    jobId: t.jobId,
    linkCode: ambilShareCode(t.linkCode) || ambilAccessCode(t.linkCode) ? '' : ambilLinkCode(t.linkCode),
    accessCode: ambilAccessCode(t.linkCode),
    shareCode: ambilShareCode(t.linkCode),
    gameName: t.gameName,
    gameIcon: t.gameIcon,
  }
}
const paramLuncur = () => paramDari(get().param)

export function paramSendiri(a: Akun): PL | null {
  const t = a.target_sendiri
  if (!t || t.ikuti || t.ikuti_akun || (!t.place_id && !t.link_code)) return null
  return paramDari({ placeId: t.place_id, jobId: t.job_id, linkCode: t.link_code, gameName: t.game_name, gameIcon: t.game_icon })
}

async function serverSiap(p: ParamLuncur, acuan: Akun | undefined) {
  if (!p.jobId || !p.placeId || p.followUserId) return { ok: true as const }
  if (!acuan) return { ok: true as const }
  try {
    const h = await api.periksaServer(acuan.id, Number(p.placeId), p.jobId)
    if (!h.bisa) return { ok: false as const, pesan: h.pesan, status: h.status }
    if (h.versi) {
      const terbaru = await api.versiPlaceTerbaru(acuan.id, Number(p.placeId)).catch(() => 0)
      if (terbaru && h.versi < terbaru) beriTahu(`Server ${p.jobId.slice(0, 8)}… still runs version ${h.versi} (latest ${terbaru}). Roblox may move the accounts to another server.`, 'salah')
    }
    return { ok: true as const }
  } catch {
    return { ok: true as const }
  }
}

async function siapkanSendiri(pg: PL, ag: Akun[], akses: Record<string, string>, gagal: Map<string, string>, status: (s: string) => void, sesi: object) {
  status('Checking each account’s own private server…')
  let siap: SiapPribadi
  try {
    siap = await api.siapkanPribadiSendiri(Number(pg.placeId), ag.map((a) => a.id))
  } catch (e) {
    for (const a of ag) gagal.set(a.id, `Own private server: ${e}`)
    return
  }
  const per = new Map<string, PribadiAkun>(siap.akun.map((x) => [x.akun_id, x]))
  const dengan = (st: PribadiAkun['status']) => ag.filter((a) => per.get(a.id)?.status === st)
  const gratis = siap.info.harga === 0 && siap.info.diizinkan !== false
  const buat = gratis ? dengan('tidak_ada') : []
  const mati = dengan('mati').filter((a) => per.get(a.id)?.harga === 0)
  if (buat.length || mati.length) {
    const baris = [
      ...(buat.length ? [`Create a free private server (0 Robux) for: ${buat.map((a) => a.alias).join(', ')}.`] : []),
      ...(mati.length ? [`Turn on the inactive private server of: ${mati.map((a) => a.alias).join(', ')}.`] : []),
    ]
    const ya = await tanya({ judul: 'Own private servers', pesan: `${baris.join('\n')}\n\nNothing is bought: CAM only creates private servers that cost 0 Robux.`, labelYa: 'Continue and launch', pemilik: sesi })
    for (const a of [...buat, ...mati]) {
      if (!ya) {
        gagal.set(a.id, 'Own private server: not created or turned on (you chose Cancel).')
        continue
      }
      try {
        if (buat.includes(a)) {
          const h = await api.buatServerGratis(a.id, siap.universe_id, Number(pg.placeId), `CAM ${a.alias}`)
          per.set(a.id, h)
          beriTahu(`${a.alias}: free private server created.`, 'benar')
        } else {
          await api.ubahServerPribadi(a.id, per.get(a.id)!.vip_id, { aktif: true })
          const ulang = await api.siapkanPribadiSendiri(Number(pg.placeId), [a.id])
          if (ulang.akun[0]) per.set(a.id, ulang.akun[0])
          beriTahu(`${a.alias}: private server turned on.`, 'benar')
        }
      } catch (e) {
        gagal.set(a.id, `Own private server: ${e}`)
      }
    }
  }
  for (const a of ag) {
    if (gagal.has(a.id)) continue
    const x = per.get(a.id)
    if (x?.status === 'siap') {
      akses[a.id] = x.access_code ? `accessCode=${x.access_code}` : x.link
      continue
    }
    gagal.set(a.id,
      x?.status === 'galat' ? `Own private server: ${x.pesan}`
        : siap.info.diizinkan === false ? 'Own private server: this game has no private servers.'
          : siap.info.harga ? `Own private server: none yet, and one costs ${siap.info.harga} Robux in this game. CAM never buys them.`
            : x?.status === 'mati' && x.harga !== 0 ? 'Own private server: it is turned off and is not free. Turn it on yourself in Servers › Private servers.'
              : x?.status === 'mati' ? 'Own private server: it is turned off.'
              : 'Own private server: none yet, and Roblox did not say what one costs.')
  }
}

const pendekJob = (j: string) => `${j.slice(0, 8)}…`

export function pesanBersama(r: PilihanBersama, n: number): string {
  const sisa = n - r.slot
  if (r.alasan === 'kapasitas_kecil' && (!r.job_id || r.slot < n)) {
    return r.job_id
      ? `All together: this game's public servers hold ${r.kapasitas} players, so ${n} accounts can't all join one public server. ${r.slot} join server ${pendekJob(r.job_id)} together and Roblox places the rest (${sisa}). Use a private server to keep all of them together.`
      : `All together: this game's public servers hold ${r.kapasitas} players, so ${n} accounts can't all join one public server, and no server had room for two of them right now. Roblox places each account. Use a private server to keep all of them together.`
  }
  if (!r.job_id) return `All together: no public server has room for two or more of the ${n} accounts right now, so Roblox places each account.`
  if (r.slot < n) return `All together: no public server has room for all ${n} accounts right now, so ${r.slot} join server ${pendekJob(r.job_id)} together and Roblox places the rest (${sisa}).`
  return `All together: all ${n} accounts join server ${pendekJob(r.job_id)}, the emptiest public server with room for them.`
}

async function idIkuti(acuan: Akun | undefined, nama = String(get().param.ikuti || '')): Promise<{ id: number; galat?: string; nama?: string; game?: string; placeId?: number }> {
  const teks = nama.trim()
  if (!teks) return { id: 0 }
  if (!acuan) return { id: 0, galat: 'Add an account first.' }
  try {
    const u = await api.cariUser(teks, acuan.id)
    if (!u.place_id) return { id: 0, galat: `${u.username || teks} is not in a game right now.` }
    return { id: u.user_id, nama: u.username, game: u.game_name, placeId: u.place_id }
  } catch (e) {
    return { id: 0, galat: String(e) }
  }
}

const mb = (b: number) => Math.round((b || 0) / 1e6)

async function siapkanLive(sesi: { batal: boolean }, status: (s: string) => void): Promise<boolean> {
  let cek: CekLive
  try {
    cek = await api.cekVersiLive()
  } catch {
    return true
  }
  if (sesi.batal) return false
  if (cek.aksi === 'lewati') return true
  const nama = cek.versi || cek.live
  if (cek.aksi === 'tolak') {
    beriTahu(`Launch not started: Roblox has an update (${nama}), but ${cek.unduhan} is still downloading. Launch again when it has finished.`, 'salah')
    return false
  }
  const lengkapi = cek.aksi === 'lengkapi'
  const milik = cek.aksi !== 'tunggu'
  if (milik) {
    try {
      await api.unduhVersiRoblox(cek.live)
    } catch (e) {
      if (lengkapi) return true
      beriTahu(`Launch not started: ${e}`, 'salah')
      return false
    }
  }
  status(lengkapi ? `Adding Roblox's installer to ${nama}: 0%` : `Downloading the Roblox update ${nama}: 0%`)
  for (let gagalBaca = 0; ; ) {
    await tidur(700)
    if (sesi.batal) {
      if (milik) {
        await api.batalUnduhRoblox().catch(() => undefined)
        beriTahu(lengkapi ? 'Launch cancelled.' : `Launch cancelled. The Roblox update (${nama}) wasn't downloaded.`)
      }
      return false
    }
    let k: KemajuanUnduh
    try {
      k = await api.statusUnduhRoblox()
      gagalBaca = 0
    } catch {
      if (++gagalBaca >= 10) return true
      continue
    }
    if (k.versi.toLowerCase() !== cek.live.toLowerCase()) return true
    if (k.aktif) {
      const persen = k.byte_total ? Math.min(100, Math.round((k.byte_selesai / k.byte_total) * 100)) : 0
      status(lengkapi ? `Adding Roblox's installer to ${nama}: ${persen}%` : `Downloading the Roblox update ${nama}: ${persen}% (${mb(k.byte_selesai)} of ${mb(k.byte_total)} MB)`)
      continue
    }
    if (k.hasil) return true
    if (lengkapi) {
      beriTahu(`Couldn't add Roblox's installer to ${nama} (${k.galat || 'unknown error'}); launching anyway.`, 'salah')
      return true
    }
    beriTahu(`Launch not started: the Roblox update (${nama}) couldn't be downloaded: ${k.galat || 'unknown error'}`, 'salah')
    return false
  }
}

export function tanyaMultiDulu(n: number, lanjut: () => void): boolean {
  if (n < 2 || get().multiAktif) return false
  minta({
    judul: 'Multi-instance is off',
    pesan:
      `You are launching ${n} accounts, but only one Roblox client can run while multi-instance is off.\n\n` +
      "Enabling it holds Roblox's own single-instance lock. Roblox's anti-cheat vendor has said running multiple clients may be treated as suspicious behaviour. It stays on until you turn it off or close this app.",
    labelYa: 'Enable and launch',
    aksi: lanjut,
  })
  return true
}

export async function luncurkanDaftar(daftar: Akun[], sumber: Antrean['sumber'], { nyalakanDulu = false, target = null, lewatAnggaran = false, mode = null, ganti = false }: Opsi = {}): Promise<void> {
  if (sesiAktif || !daftar.length) return

  if (!nyalakanDulu && tanyaMultiDulu(daftar.length, () => void luncurkanDaftar(daftar, sumber, { nyalakanDulu: true, target, lewatAnggaran, mode }))) return

  const sesi = { batal: false }
  sesiAktif = sesi
  api.setAntreanLuncur(true).catch(() => undefined)
  pemicu = document.activeElement
  const hasil = new Map<string, { status: StatusItem; pesan: string }>(daftar.map((a) => [a.id, { status: 'queued', pesan: '' }]))
  set({
    antrean: { sesi, sumber, fase: 'preparing', batal: false, item: daftar.map((a) => ({ id: a.id, alias: a.alias, status: 'queued', pesan: '' })) },
    statusLuncur: 'Preparing…',
  })

  const ubah = (f: (q: Antrean) => Antrean) => set((s) => ({ antrean: s.antrean && s.antrean.sesi === sesi ? f(s.antrean) : s.antrean }))
  const tandai = (a: Akun, status: StatusItem, pesan = '') => {
    hasil.set(a.id, { status, pesan })
    ubah((q) => ({ ...q, item: q.item.map((x) => (x.id === a.id ? { ...x, status, pesan } : x)) }))
  }
  const status = (s: string) => {
    if (sesiAktif === sesi) set({ statusLuncur: s })
  }
  const aman = async <X>(fn: () => Promise<X>, cadangan: X): Promise<X> => {
    try {
      return await fn()
    } catch {
      return cadangan
    }
  }

  let mulaiJalan = false
  set({ gagalTerakhir: [] })
  try {
    const anggaran = lewatAnggaran ? null : await aman(() => api.cekAnggaran(daftar.map((a) => a.id)), null)
    if (anggaran?.lewat) {
      const gb = (mb: number | null) => ((mb ?? 0) / 1024).toFixed(1)
      minta({
        judul: 'Over the RAM budget',
        pesan: `This launch needs about ${gb(anggaran.tambahan_mb)} GB. Roblox clients already use about ${gb(anggaran.dipakai_mb)} GB of your ${gb(anggaran.anggaran_mb)} GB budget. These figures are estimates.`,
        labelYa: 'Launch anyway',
        aksi: () => luncurkanDaftar(daftar, sumber, { nyalakanDulu, target, lewatAnggaran: true, mode }),
      })
      return
    }
    if (!nyalakanDulu && !ganti && daftar.length === 1 && !get().multiAktif) {
      const a = daftar[0]
      const klien = await aman(() => api.klienAkun(), [])
      if (sesi.batal) return
      const lain = klien.some((k) => k.akun_id === a.id) ? [] : klien.filter((k) => k.akun_id !== a.id)
      if (lain.length) {
        const nama = [...new Set(lain.map((k) => k.alias || 'opened outside CAM'))].join(', ')
        minta({
          judul: 'Another Roblox client is open',
          pesan:
            `A Roblox client is already open (${nama}). With multi-instance off, launching ${a.alias} closes it.\n\n` +
            "Enable multi-instance to keep both: it holds Roblox's own single-instance lock. Roblox's anti-cheat vendor has said running multiple clients may be treated as suspicious behaviour. It stays on until you turn it off or close this app.\n\n" +
            `Replace it closes the open client and launches ${a.alias} instead.`,
          labelYa: 'Enable and launch',
          aksi: () => luncurkanDaftar(daftar, sumber, { nyalakanDulu: true, target, lewatAnggaran: true, mode }),
          labelLain: 'Replace it',
          aksiLain: () => luncurkanDaftar(daftar, sumber, { ganti: true, target, lewatAnggaran: true, mode }),
        })
        return
      }
    }
    if (nyalakanDulu && !(await nyalakanMulti(() => luncurkanDaftar(daftar, sumber, { target, lewatAnggaran: true, mode })))) return
    if (!(await siapkanLive(sesi, status))) return
    status('Preparing…')
    const dasar: PL = target
      ? { placeId: target.placeId, jobId: target.jobId || '', linkCode: '', accessCode: '', shareCode: '', gameName: target.gameName || '', gameIcon: '' }
      : paramLuncur()
    const sendiri = new Map<string, PL>()
    if (!target) for (const a of daftar) { const ps = paramSendiri(a); if (ps) sendiri.set(a.id, ps) }
    const gagalIkuti = new Map<string, string>()
    if (!target) {
      const perNama = new Map<string, Akun[]>()
      for (const a of daftar) {
        const n = a.target_sendiri?.ikuti?.trim()
        if (n) perNama.set(n.toLowerCase(), [...(perNama.get(n.toLowerCase()) ?? []), a])
      }
      for (const ag of perNama.values()) {
        const u = await idIkuti(ag[0], ag[0].target_sendiri!.ikuti)
        for (const a of ag) {
          if (u.galat || !u.id) gagalIkuti.set(a.id, `Own target: ${u.galat || 'that player could not be found.'}`)
          else sendiri.set(a.id, { placeId: u.placeId || 0, jobId: '', linkCode: '', accessCode: '', shareCode: '', gameName: u.game || '', gameIcon: '', followUserId: u.id })
        }
      }
      for (const a of daftar) {
        const t = a.target_sendiri
        const id = t?.ikuti_akun
        if (!t || !id) continue
        const lain = get().akun.find((x) => x.id === id)
        const sv = lain ? await aman(() => api.serverAkunKini(id), null) : null
        if (sv && !sv.pribadi && sv.job_id && sv.place_id) {
          const samaGame = String(sv.place_id) === String(t.place_id)
          sendiri.set(a.id, { placeId: sv.place_id, jobId: sv.job_id, linkCode: '', accessCode: '', shareCode: '', gameName: sv.game_name || (samaGame ? t.game_name : ''), gameIcon: samaGame ? t.game_icon : '' })
          beriTahu(`${a.alias} follows ${lain!.alias} into server ${pendekJob(sv.job_id)}.`)
          continue
        }
        const place = Number(String(t.place_id || '').replace(/\D/g, '')) || 0
        if (!place) {
          gagalIkuti.set(a.id, lain ? `Own target: ${lain.alias} is not in a game right now.` : 'Own target: the account it followed was removed.')
          continue
        }
        const game = t.game_name || `Place ${place}`
        beriTahu(!lain ? `${a.alias}: the account it followed was removed, so it joins ${game}.`
          : sv?.pribadi ? `${a.alias}: ${lain.alias} is in a private server, so ${a.alias} joins ${game}.`
            : `${a.alias}: ${lain.alias} is not in a game right now, so ${a.alias} joins ${game}.`, 'salah')
        sendiri.set(a.id, { placeId: place, jobId: '', linkCode: '', accessCode: '', shareCode: '', gameName: t.game_name || '', gameIcon: t.game_icon || '' })
      }
    }
    const keUtama = daftar.filter((a) => !sendiri.has(a.id) && !gagalIkuti.has(a.id))
    const acuan = daftar[0]
    const ik = target || !keUtama.length ? { id: 0 } : await idIkuti(acuan)
    if ('galat' in ik && ik.galat) return void beriTahu(`Launch not started: ${ik.galat}`, 'salah')
    dasar.followUserId = ik.id
    if (ik.id && 'placeId' in ik) {
      dasar.placeId = ik.placeId || 0
      dasar.gameName = ik.game || ''
      dasar.gameIcon = ''
    }
    if (keUtama.length && !dasar.placeId && !dasar.shareCode && !dasar.followUserId) {
      return void beriTahu(sendiri.size ? 'Launch not started: no game selected for the accounts without their own target.' : 'Launch not started: no game selected.', 'salah')
    }
    if (dasar.followUserId && 'nama' in ik) beriTahu(`Following ${ik.nama} into ${ik.game}.`)
    const param = get().param
    const jeda = Math.max(0, Number(param.jeda) || 0)
    const fpsSekali = null
    const kunci = (x: PL) => [x.placeId, x.jobId, x.linkCode, x.accessCode, x.shareCode, x.followUserId || 0].join('|')
    const grup = new Map<string, PL>()
    const pAkun = new Map<string, PL>()
    for (const a of daftar) {
      if (gagalIkuti.has(a.id)) continue
      const asal = sendiri.get(a.id) ?? dasar
      const k = kunci(asal)
      if (!grup.has(k)) grup.set(k, { ...asal, fpsSekali })
      pAkun.set(a.id, grup.get(k)!)
    }
    const anggota = (pg: PL) => daftar.filter((a) => pAkun.get(a.id) === pg)
    if (sendiri.size) beriTahu(`Own targets: ${sendiri.size} of ${daftar.length} accounts launch into their own game or server.`)
    const gagalSendiri = new Map<string, string>(gagalIkuti)
    for (const pg of grup.values()) {
      const ag = anggota(pg)
      const cek = await serverSiap(pg, ag[0])
      if (cek.ok) continue
      if (cek.status === 5 || cek.status === 6 || cek.status === 22) {
        const game = pg.gameName || `Place ${pg.placeId}`
        const siapa = ag.length === 1 ? `${ag[0].alias} joins` : `${ag.length} accounts join`
        beriTahu(`Server ${pendekJob(pg.jobId)} ${cek.status === 5 ? 'no longer exists' : 'is full'}, so ${siapa} ${game} on another server.`, 'salah')
        pg.jobId = ''
        continue
      }
      if (ag.some((a) => !sendiri.has(a.id))) return void beriTahu(`Launch not started: ${cek.pesan}`, 'salah')
      for (const a of ag) gagalSendiri.set(a.id, `Own target: ${cek.pesan}`)
    }
    const grupAkhir = new Map<string, PL>()
    for (const a of daftar) {
      if (gagalSendiri.has(a.id)) continue
      const pg = pAkun.get(a.id)!
      const k = kunci(pg)
      const ada = grupAkhir.get(k)
      if (!ada) { grupAkhir.set(k, pg); continue }
      if (ada === pg) continue
      if (!ada.gameName && pg.gameName) { ada.gameName = pg.gameName; ada.gameIcon = pg.gameIcon || ada.gameIcon }
      pAkun.set(a.id, ada)
    }
    const jobSepi: Record<string, string> = {}
    const aksesSendiri: Record<string, string> = {}
    const ikutiGrup = new Set<PL>()
    const grupBersama = new Map<PL, { job: string; placeId: number; mulai: boolean; diganti: boolean }>()
    const ikutBersama = new Set<string>()
    for (const pg of grupAkhir.values()) {
      if (sesi.batal) break
      const ag = anggota(pg).filter((a) => !gagalSendiri.has(a.id))
      const umum = !target && !pg.jobId && !pg.linkCode && !pg.accessCode && !pg.shareCode && !pg.followUserId
      if (!umum || !ag.length) continue
      const sama: string = mode ? (mode[String(pg.placeId)] ?? '') : param.sama
      if (sama === 'sepi') {
        status('Finding the emptiest servers…')
        try {
          const job = await api.serverSepi(Number(pg.placeId), ag.length)
          const dapatGrup: string[] = []
          ag.forEach((a, i) => { if (job[i]) { jobSepi[a.id] = job[i]; dapatGrup.push(job[i]) } })
          const beda = new Set(dapatGrup).size
          beriTahu(
            !dapatGrup.length ? 'Emptiest servers: no public server with room was listed, so Roblox picks the servers.'
              : ag.length === 1 ? `Emptiest server: ${ag[0].alias} joins server ${dapatGrup[0].slice(0, 8)}….`
                : beda === ag.length ? `Emptiest servers: each of the ${ag.length} accounts joins its own server, fewest players first.`
                  : `Emptiest servers: only ${beda} servers had room, so some of the ${ag.length} accounts share one.`,
          )
        } catch (e) {
          beriTahu(`Emptiest servers: the server list couldn't be read (${e}), so Roblox picks the servers.`, 'salah')
        }
      } else if (ag.length > 1 && sama === 'pilih') {
        status('Finding the emptiest server with room for everyone…')
        try {
          const r = await api.pilihServerBersama(ag[0].id, Number(pg.placeId), ag.length)
          if (r.job_id) {
            grupBersama.set(pg, { job: r.job_id, placeId: Number(pg.placeId), mulai: false, diganti: false })
            for (const a of ag.slice(0, r.slot)) ikutBersama.add(a.id)
          }
          beriTahu(pesanBersama(r, ag.length), r.job_id && r.slot >= ag.length ? 'info' : 'salah')
          if (r.job_id && !r.terverifikasi) beriTahu(`All together: server ${pendekJob(r.job_id)} couldn't be checked first (Roblox didn't answer).`, 'salah')
        } catch (e) {
          ikutiGrup.add(pg)
          beriTahu(`Same server: the server list couldn't be read (${e}), so the rest follow the first account's server.`, 'salah')
        }
      } else if (ag.length > 1 && sama === 'ikuti') {
        ikutiGrup.add(pg)
      } else if (sama === 'sendiri') {
        await siapkanSendiri(pg, ag, aksesSendiri, gagalSendiri, status, sesi)
      }
    }
    const pemimpin = new Set<PL>()

    mulaiJalan = true
    ubah((q) => ({ ...q, fase: 'running' }))

    const pace = { total: 0, beruntun: 0, diulang: new Set<string>() }
    const jedaPace = () => Math.min(120, Math.max(jeda, pace.total ? 5 : 0) * 2 ** pace.total)
    for (let i = 0; i < daftar.length; i++) {
      const a = daftar[i]
      if (sesi.batal) break
      const terakhir = i === daftar.length - 1
      const p = pAkun.get(a.id)!
      const gagalTarget = gagalSendiri.get(a.id)
      if (gagalTarget) {
        tandai(a, 'failed', gagalTarget)
        continue
      }
      const gbAwal = ikutBersama.has(a.id) ? grupBersama.get(p) : undefined
      if (gbAwal?.mulai && !sesi.batal) {
        status(`Checking the shared server for ${a.alias}…`)
        const h = await aman(() => api.periksaServer(a.id, gbAwal.placeId, gbAwal.job), null)
        if (sesi.batal) break
        if (h && !h.bisa && h.status !== -1) {
          const lama = pendekJob(gbAwal.job)
          const sisa = daftar.slice(i).filter((x) => ikutBersama.has(x.id) && pAkun.get(x.id) === p)
          const ganti = sisa.length >= 2 && !gbAwal.diganti
          const r = ganti ? await aman(() => api.pilihServerBersama(a.id, gbAwal.placeId, sisa.length, [gbAwal.job]), null) : null
          if (sesi.batal) break
          gbAwal.diganti = gbAwal.diganti || ganti
          if (r?.job_id) {
            gbAwal.job = r.job_id
            gbAwal.mulai = false
            for (const x of sisa.slice(r.slot)) ikutBersama.delete(x.id)
            beriTahu(r.slot >= sisa.length
              ? `All together: server ${lama} can't take more accounts (${h.pesan}), so the remaining ${sisa.length} accounts move to server ${pendekJob(r.job_id)}.`
              : `All together: server ${lama} can't take more accounts (${h.pesan}), so ${r.slot} of the remaining ${sisa.length} accounts move to server ${pendekJob(r.job_id)} and Roblox places the rest (${sisa.length - r.slot}).`, 'salah')
            if (!r.terverifikasi) beriTahu(`All together: server ${pendekJob(r.job_id)} couldn't be checked first (Roblox didn't answer).`, 'salah')
          } else {
            for (const x of sisa) ikutBersama.delete(x.id)
            beriTahu(sisa.length === 1
              ? `All together: server ${lama} can't take more accounts (${h.pesan}), so ${a.alias} is placed by Roblox.`
              : `All together: server ${lama} can't take more accounts (${h.pesan}), so the remaining ${sisa.length} accounts are placed by Roblox.`, 'salah')
          }
        }
      }
      const gb = ikutBersama.has(a.id) ? grupBersama.get(p) : undefined
      tandai(a, 'starting')
      status(`Starting ${a.alias}…`)
      const sebelum = new Set((await aman(api.klienAkun, [])).map((k) => k.pid))
      const sejak = Math.floor(Date.now() / 1000)

      try {
        const pa: PL = aksesSendiri[a.id]
          ? { ...paramDari({ placeId: p.placeId, jobId: '', linkCode: aksesSendiri[a.id], gameName: p.gameName, gameIcon: p.gameIcon }), fpsSekali: p.fpsSekali }
          : gb ? { ...p, placeId: gb.placeId, jobId: gb.job }
            : jobSepi[a.id] ? { ...p, jobId: jobSepi[a.id] } : p
        const catatan = (await api.luncurkan(a.id, pa, ganti && daftar.length === 1)) || ''
        if (gb) gb.mulai = true
        if (catatan) beriTahu(`${a.alias}: ${catatan}`, /(^| )Warning: /.test(catatan) ? 'salah' : 'info')
      } catch (e) {
        tandai(a, 'failed', String(e))
        continue
      }

      const batasProses = Date.now() + 60000
      let muncul = false
      while (Date.now() < batasProses && !sesi.batal) {
        if ((await aman(api.klienAkun, [])).some((k) => !sebelum.has(k.pid))) {
          muncul = true
          break
        }
        await tidur(700)
      }
      if (sesi.batal && !muncul) {
        tandai(a, 'launched', 'Stopped waiting after cancel; the client keeps starting on its own.')
        break
      }
      if (!muncul) {
        tandai(a, 'failed', 'Client did not start within 60 seconds.')
        continue
      }

      tandai(a, 'joining')
      const mulaiJoin = Date.now()
      let join = false
      let masalah: string | null = null
      let hilangSejak = 0
      const tanyaMasalah = () => aman(() => api.masalahMasuk(a.id, sejak, hilangSejak ? Math.floor((Date.now() - hilangSejak) / 1000) : 0), null)
      while (Date.now() < mulaiJoin + 120000 && !sesi.batal) {
        if ((await aman(() => api.jumlahJoinSejak(sejak), 0)) > 0) {
          join = true
          break
        }
        masalah = await tanyaMasalah()
        if (masalah === 'hilang') {
          if (!hilangSejak) hilangSejak = Date.now()
          masalah = null
        } else if (masalah !== 'mati') hilangSejak = 0
        if (masalah) break
        status(`${a.alias} is joining… ${Math.round((Date.now() - mulaiJoin) / 1000)}s`)
        await tidur(1500)
      }
      if (masalah === 'verifikasi') {
        tandai(a, 'failed', 'Roblox wants a human check for this account.')
        beriTahu(`Launch stopped: Roblox wants a human check for ${a.alias}. Signing in to it again doesn't clear this check. Wait 15–30 minutes, then launch ${a.alias} on its own, and the rest after it.`, 'salah')
        break
      }
      if (masalah === 'tolak') {
        pace.total++
        pace.beruntun++
        if (pace.beruntun >= 2 || pace.diulang.has(a.id)) {
          tandai(a, 'failed', 'Roblox refused the sign-in (error 403).')
          beriTahu('Launch stopped: Roblox keeps refusing sign-ins (error 403). Wait a few minutes, then launch the rest.', 'salah')
          break
        }
        pace.diulang.add(a.id)
        const tunggu = jedaPace()
        tandai(a, 'queued', `Roblox refused the sign-in (error 403); trying again in ${tunggu} s.`)
        beriTahu(`Roblox refused ${a.alias} (error 403). Trying it once more, with ${tunggu} s between launches from now on.`, 'salah')
        for (let sisa = tunggu; sisa > 0 && !sesi.batal; sisa--) {
          status(`Waiting after a refused sign-in… ${sisa}s`)
          await tidur(1000)
        }
        i--
        continue
      }
      if (masalah === 'mati') {
        tandai(a, 'failed', 'The Roblox client closed before it joined.')
        continue
      }
      if (sesi.batal && !join) {
        const r = await tanyaMasalah()
        if (r === 'hilang' || r === 'mati') tandai(a, 'failed', 'The Roblox client closed before it joined.')
        else if (r === 'verifikasi') tandai(a, 'failed', 'Roblox wants a human check for this account.')
        else if (r === 'tolak') tandai(a, 'failed', 'Roblox refused the sign-in (error 403).')
        else tandai(a, 'launched', 'Stopped waiting after cancel; the client keeps joining on its own.')
        break
      }
      if (!join) {
        tandai(a, 'failed', 'Did not finish joining within 2 minutes.')
        continue
      }
      const salahAkun = await aman(() => api.periksaAkunJoin(a.id, sejak), null)
      if (salahAkun) {
        tandai(a, 'failed', salahAkun)
        beriTahu(salahAkun, 'salah')
        continue
      }
      tandai(a, 'launched')
      pace.beruntun = 0
      const sisaGrup = daftar.slice(i + 1).some((x) => pAkun.get(x.id) === p && !gagalSendiri.has(x.id))
      if (ikutiGrup.has(p) && !pemimpin.has(p) && sisaGrup) {
        pemimpin.add(p)
        status(`Reading ${a.alias}'s server…`)
        let srv = null
        for (let t = 0; t < 8 && !srv && !sesi.batal; t++) {
          srv = await aman(() => api.serverJoinAkun(a.id, sejak), null)
          if (!srv) await tidur(1500)
        }
        if (srv) {
          grupBersama.set(p, { job: srv.job_id, placeId: srv.place_id, mulai: true, diganti: false })
          for (const x of daftar.slice(i + 1)) if (pAkun.get(x.id) === p && !gagalSendiri.has(x.id)) ikutBersama.add(x.id)
          beriTahu(`Same server: the rest follow ${a.alias} into server ${srv.job_id.slice(0, 8)}….`)
        } else {
          beriTahu(`Same server: ${a.alias}'s server couldn't be read, so the rest are matched by Roblox on their own.`, 'salah')
        }
      }
      if ((a.hemat && a.hemat_minimize) || a.mulai_kecil) void aman(() => api.jendelaHemat(a.id), false)
      if (a.hemat) {
        void aman(async () => {
          const m = await api.periksaVersiHemat(a.id)
          if (m) beriTahu(m, 'salah')
        }, null)
      }

      if (!terakhir) {
        for (let sisa = jedaPace(); sisa > 0 && !sesi.batal; sisa--) {
          status(`Settling… ${sisa}s`)
          await tidur(1000)
        }
      }
    }
  } catch (e) {
    beriTahu(`Launch stopped: ${e}`, 'salah')
  } finally {
    for (const a of daftar) if (hasil.get(a.id)!.status === 'queued') hasil.set(a.id, { status: 'cancelled', pesan: '' })

    api.setAntreanLuncur(false).catch(() => undefined)
    const gagalIds = mulaiJalan && daftar.length > 1 ? daftar.filter((a) => hasil.get(a.id)!.status === 'failed').map((a) => a.id) : null
    if (sesiAktif === sesi) {
      sesiAktif = null
      set({ antrean: null, statusLuncur: '', ...(gagalIds ? { gagalTerakhir: gagalIds } : {}) })
      requestAnimationFrame(() => {
        const kini = document.activeElement
        if (kini && kini !== document.body && !kini.closest('[data-progres-luncur]')) return
        const p = pemicu
        if (p instanceof HTMLElement && p.isConnected && !(p as HTMLButtonElement).disabled) p.focus()
        else document.querySelector<HTMLElement>('[data-luncur-utama]')?.focus()
      })
    }

    if (mulaiJalan) {
      await muatRiwayat()
      const dengan = (s: StatusItem) => daftar.filter((a) => hasil.get(a.id)!.status === s)
      const naik = dengan('launched')
      const jatuh = dengan('failed')
      const batal = dengan('cancelled')
      if (daftar.length > 1) api.kabariBatch(daftar.length, naik.length, jatuh.length, batal.length > 0).catch(() => undefined)
      beriTahu(`Launch finished: Launched ${naik.length} · Failed ${jatuh.length} · Cancelled ${batal.length}`, jatuh.length ? 'salah' : 'benar')
      if (naik.length) beriTahu(`Launched: ${naik.map((a) => a.alias).join(', ')}`)
      for (const a of jatuh) beriTahu(`Failed: ${a.alias} — ${hasil.get(a.id)!.pesan}`, 'salah')
      if (batal.length) beriTahu(`Cancelled (not started): ${batal.map((a) => a.alias).join(', ')}`)
    }
  }
}

export const luncurTerpilih = () => {
  const { akun, dipilih, fokusId } = get()
  if (dipilih.length) return luncurkanDaftar(akun.filter((a) => dipilih.includes(a.id)), 'selection')
  const fokus = akun.find((a) => a.id === fokusId)
  return fokus ? luncurkanDaftar([fokus], 'single') : Promise.resolve()
}
export const luncurSatu = (a: Akun) => luncurkanDaftar([a], 'single')

export function luncurFolder(anggota: Akun[], label: string) {
  set({ dipilih: anggota.map((a) => a.id) })
  beriTahu(`Launching folder ${label} (${anggota.length} account${anggota.length === 1 ? '' : 's'}).`)
  return luncurkanDaftar(anggota, 'folder')
}

export function rejoinServer(a: Akun) {
  const st = a.server_terakhir
  if (st) return luncurkanDaftar([a], 'single', { target: { placeId: st.place_id, jobId: st.job_id, gameName: st.game_name } })
}

export function mainLagi(m: { akun_id: string; alias: string; place_id: number; game_name: string }) {
  const a = get().akun.find((x) => x.id === m.akun_id)
  if (!a) return beriTahu(`${m.alias} is no longer in the list.`, 'salah')
  return luncurkanDaftar([a], 'single', { target: { placeId: m.place_id, gameName: m.game_name } })
}

export function batalkanSisa() {
  const sesi = sesiAktif
  if (!sesi) return
  sesi.batal = true
  const k = get().konfirmasi
  if (k?.batal && k.pemilik === sesi) {
    set({ konfirmasi: null })
    void k.batal()
  }
  set((s) => ({
    antrean: s.antrean && s.antrean.sesi === sesi ? { ...s.antrean, batal: true } : s.antrean,
    statusLuncur: s.statusLuncur && 'Cancelling — finishing the current step…',
  }))
}

export function pilihGagal() {
  const { gagalTerakhir, akun } = get()
  set({ dipilih: gagalTerakhir.filter((id) => akun.some((a) => a.id === id)), gagalTerakhir: [] })
}

export function pasangTray(pindahKeAkun: () => void) {
  window.__camTray = (jenis, id) => {
    const { folder, akun, serverTersimpan } = get()
    if (jenis === 'folder') {
      const f = folder.find((x) => x.id === id)
      if (!f) return
      pindahKeAkun()
      void luncurFolder(akun.filter((a) => a.folder_id === id && folder.some((x) => x.id === a.folder_id)), f.nama)
    } else if (jenis === 'server') {
      const s = serverTersimpan.find((x) => x.id === id)
      if (!s) return
      pindahKeAkun()
      pakaiServerTersimpan(s)
    }
  }
  return () => {
    delete window.__camTray
  }
}
