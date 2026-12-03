const JALUR_PESAWAT =
  'M6.428 1.151C6.708.591 7.213 0 8 0s1.292.592 1.572 1.151C9.861 1.73 10 2.431 10 3v3.691l5.17 2.585a1.5 1.5 0 0 1 .83 1.342V12a.5.5 0 0 1-.582.493l-5.507-.918-.375 2.253 1.318 1.318A.5.5 0 0 1 10.5 16h-5a.5.5 0 0 1-.354-.854l1.319-1.318-.376-2.253-5.507.918A.5.5 0 0 1 0 12v-1.382a1.5 1.5 0 0 1 .83-1.342L6 6.691V3c0-.568.14-1.271.428-1.849Z'

export const tanpaGerak = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches

interface Titik { x: number; y: number }
interface Kotak { left: number; top: number; right: number; bottom: number; width: number; height: number; cx: number; cy: number }
const kotak = (el: Element): Kotak => {
  const r = el.getBoundingClientRect()
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }
}

export function titikPesawat(tombol: HTMLElement): Titik {
  const k = kotak(tombol.querySelector('.uv-plane') ?? tombol)
  return { x: k.cx, y: k.cy }
}

let awalBuka: Titik | null = null
export const catatAwalBuka = (t: Titik | null) => {
  awalBuka = t
}
export const ambilAwalBuka = () => {
  const t = awalBuka
  awalBuka = null
  return t
}

export function lapisDari(panel: HTMLElement): HTMLElement | null {
  for (let el = panel.previousElementSibling; el; el = el.previousElementSibling) if (el.matches('.dialog-overlay')) return el as HTMLElement
  return [...document.querySelectorAll<HTMLElement>('.dialog-overlay')].at(-1) ?? null
}

interface Jejak { x: number; y: number; lahir: number; umur: number; w?: number; a?: number }
interface Asap { x: number; y: number; vx: number; vy: number; r0: number; r1: number; lahir: number; umur: number; alpha: number }
interface Percik { x: number; y: number; vx: number; vy: number; r: number; lahir: number; umur: number; warna: string }
interface Cincin { x: number; y: number; r0: number; r1: number; lahir: number; umur: number; warna: string }
interface Debu { x0: number; y0: number; sasaran: Titik; putar: number; r: number; lahir: number; umur: number }
interface Arus { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; alpha: number; lebar: number }
interface Bayang { x: number; y: number; sudut: number; skala: number; alt: number; alpha: number }
interface Kilau { left: number; width: number; y: number; xPesawat: number; alpha: number }

const terang = () => document.documentElement.dataset.mode === 'terang'
const PALET = {
  gelap: { jejak: '220, 236, 255', aJejak: 0.62, aSayap: 0.3, asap: '205, 220, 242', arus: '185, 222, 255', debu: '205, 232, 255', aDebu: 0.82, kilau: '185, 220, 255', aBayang: 0.3, aCincin: 0.52, aPercik: 0.85 },
  terang: { jejak: '24, 82, 148', aJejak: 0.44, aSayap: 0.22, asap: '82, 114, 152', arus: '24, 88, 162', debu: '28, 92, 168', aDebu: 0.6, kilau: '30, 96, 172', aBayang: 0.16, aCincin: 0.36, aPercik: 0.62 },
}

const fx = {
  asap: [] as Asap[],
  percik: [] as Percik[],
  cincin: [] as Cincin[],
  debu: [] as Debu[],
  arus: [] as Arus[],
  kilau: null as Kilau | null,
  pita: [] as (Jejak | null)[],
  sayapKiri: [] as (Jejak | null)[],
  sayapKanan: [] as (Jejak | null)[],
  bayang: null as Bayang | null,
  pitaAkhir: null as Titik | null,
  asapAkhir: null as Titik | null,
  raf: 0,
}
let kanvas: HTMLCanvasElement | null = null
let ctx: CanvasRenderingContext2D | null = null

function ukurKanvas() {
  if (!kanvas || !ctx) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  kanvas.width = Math.max(1, Math.round(innerWidth * dpr))
  kanvas.height = Math.max(1, Math.round(innerHeight * dpr))
  kanvas.style.width = `${innerWidth}px`
  kanvas.style.height = `${innerHeight}px`
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}
function pasangKanvas() {
  if (kanvas) return
  kanvas = document.createElement('canvas')
  kanvas.className = 'pesawat-kanvas'
  kanvas.setAttribute('aria-hidden', 'true')
  ctx = kanvas.getContext('2d')
  document.body.appendChild(kanvas)
  ukurKanvas()
  addEventListener('resize', ukurKanvas)
}
function lepasKanvas() {
  removeEventListener('resize', ukurKanvas)
  kanvas?.remove()
  kanvas = null
  ctx = null
}
function mulaiLoop() {
  pasangKanvas()
  if (!fx.raf) fx.raf = requestAnimationFrame(gambar)
}

function putusPita() {
  fx.pita.push(null)
  fx.sayapKiri.push(null)
  fx.sayapKanan.push(null)
  fx.pitaAkhir = null
  fx.asapAkhir = null
}

function semburan(x: number, y: number, tx: number, ty: number, bank: number, dorong: number) {
  const kini = performance.now()
  const px = -ty
  const py = tx
  const bentang = 6.2 * Math.cos(bank * 0.72)
  const ekorX = x - tx * 7.8
  const ekorY = y - ty * 7.8
  const dPita = fx.pitaAkhir ? Math.hypot(ekorX - fx.pitaAkhir.x, ekorY - fx.pitaAkhir.y) : 999
  if (dPita >= 3.2 && dorong > 0.12) {
    fx.pitaAkhir = { x: ekorX, y: ekorY }
    fx.pita.push({ x: ekorX, y: ekorY, lahir: kini, umur: 430, w: 1.95 * Math.min(1.15, dorong) })
    const pusar = Math.min(1, Math.abs(bank) * 1.15 + Math.max(0, dorong - 0.55) * 0.65)
    if (pusar > 0.25) {
      fx.sayapKiri.push({ x: x - tx * 1.5 + px * bentang, y: y - ty * 1.5 + py * bentang, lahir: kini, umur: 340, a: pusar })
      fx.sayapKanan.push({ x: x - tx * 1.5 - px * bentang, y: y - ty * 1.5 - py * bentang, lahir: kini, umur: 340, a: pusar })
    } else {
      if (fx.sayapKiri.length && fx.sayapKiri[fx.sayapKiri.length - 1] !== null) fx.sayapKiri.push(null)
      if (fx.sayapKanan.length && fx.sayapKanan[fx.sayapKanan.length - 1] !== null) fx.sayapKanan.push(null)
    }
  }
  const dAsap = fx.asapAkhir ? Math.hypot(ekorX - fx.asapAkhir.x, ekorY - fx.asapAkhir.y) : 999
  if (dAsap >= 9 && dorong > 0.18) {
    fx.asapAkhir = { x: ekorX, y: ekorY }
    const hanyut = (Math.random() - 0.5) * 0.22
    fx.asap.push({
      x: ekorX + px * (Math.random() - 0.5) * 1.8,
      y: ekorY + py * (Math.random() - 0.5) * 1.8,
      vx: -tx * (0.14 + Math.random() * 0.18) + px * hanyut,
      vy: -ty * (0.14 + Math.random() * 0.18) + py * hanyut,
      r0: 1.8 + Math.random() * 1.0,
      r1: 6.8 + Math.random() * 4.2,
      lahir: kini,
      umur: 440 + Math.random() * 180,
      alpha: (0.19 + Math.random() * 0.08) * Math.min(1.1, dorong),
    })
  }
  mulaiLoop()
}

function cincin(x: number, y: number, r1: number, warna: string, r0: number, umur: number) {
  fx.cincin.push({ x, y, r0, r1, lahir: performance.now(), umur, warna })
  mulaiLoop()
}

function percikan(x: number, y: number, n: number, warna: string) {
  const kini = performance.now()
  for (let i = 0; i < n; i++) {
    const sudut = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.35
    const laju = 0.8 + Math.random() * 1.6
    fx.percik.push({ x, y, vx: Math.cos(sudut) * laju, vy: Math.sin(sudut) * laju, r: 1.2 + Math.random() * 1.2, lahir: kini, umur: 260 + Math.random() * 140, warna })
  }
  mulaiLoop()
}

function pitaHalus(c: CanvasRenderingContext2D, daftar: (Jejak | null)[], rgb: string, alphaMaks: number, lebarDasar: number, kini: number) {
  let seg: Jejak[] = []
  const tuntas = () => {
    for (let i = 1; i < seg.length; i++) {
      const p0 = seg[i - 1]
      const p1 = seg[i]
      const umur = (kini - p1.lahir) / p1.umur
      if (umur >= 1) continue
      const mx = i < seg.length - 1 ? (p1.x + seg[i + 1].x) * 0.5 : p1.x
      const my = i < seg.length - 1 ? (p1.y + seg[i + 1].y) * 0.5 : p1.y
      const mx0 = i > 1 ? (p0.x + p1.x) * 0.5 : p0.x
      const my0 = i > 1 ? (p0.y + p1.y) * 0.5 : p0.y
      const t = 1 - umur
      c.beginPath()
      c.moveTo(mx0, my0)
      c.quadraticCurveTo(p1.x, p1.y, mx, my)
      c.strokeStyle = `rgba(${rgb}, ${(Math.pow(t, 2.1) * alphaMaks * (p1.a ?? 1)).toFixed(3)})`
      c.lineWidth = Math.max(0.45, (p1.w || lebarDasar) * Math.pow(t, 0.85))
      c.lineCap = 'round'
      c.stroke()
    }
    seg = []
  }
  for (const p of daftar) {
    if (p === null) tuntas()
    else seg.push(p)
  }
  tuntas()
}

type Efek = Omit<typeof fx, 'raf'>

function lukis(c: CanvasRenderingContext2D, f: Efek, kini: number) {
  const pal = terang() ? PALET.terang : PALET.gelap
  c.clearRect(0, 0, innerWidth, innerHeight)

  const s = f.bayang
  if (s && s.alpha > 0.01) {
    const rX = (5.5 + s.alt * 3.5) * s.skala
    const rY = (7.2 + s.alt * 3.0) * s.skala
    const r = Math.max(rX, rY)
    const a = pal.aBayang * s.alpha * (1 - s.alt * 0.35)
    c.save()
    c.translate(s.x + s.alt * 8, s.y + s.alt * 13)
    c.rotate((s.sudut * Math.PI) / 180)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, `rgba(0, 0, 0, ${a.toFixed(3)})`)
    g.addColorStop(1, 'rgba(0, 0, 0, 0)')
    c.fillStyle = g
    c.scale(rX / r, rY / r)
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }

  const hidup = (p: Jejak | null) => p === null || kini - p.lahir < p.umur
  f.pita = f.pita.filter(hidup)
  f.sayapKiri = f.sayapKiri.filter(hidup)
  f.sayapKanan = f.sayapKanan.filter(hidup)
  while (f.pita[0] === null) f.pita.shift()
  while (f.sayapKiri[0] === null) f.sayapKiri.shift()
  while (f.sayapKanan[0] === null) f.sayapKanan.shift()

  f.asap = f.asap.filter((p) => {
    const umur = (kini - p.lahir) / p.umur
    if (umur >= 1) return false
    p.x += p.vx
    p.y += p.vy
    const r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - umur, 2))
    const a = p.alpha * Math.pow(1 - umur, 2.2)
    const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
    g.addColorStop(0, `rgba(${pal.asap}, ${a.toFixed(3)})`)
    g.addColorStop(1, `rgba(${pal.asap}, 0)`)
    c.fillStyle = g
    c.beginPath()
    c.arc(p.x, p.y, r, 0, Math.PI * 2)
    c.fill()
    return true
  })

  const w = f.kilau
  if (w && w.alpha > 0.01) {
    const g = c.createLinearGradient(w.left, w.y, w.left + w.width, w.y)
    const rel = Math.max(0.12, Math.min(0.88, (w.xPesawat - w.left) / Math.max(1, w.width)))
    g.addColorStop(0, `rgba(${pal.kilau}, 0)`)
    g.addColorStop(Math.max(0.02, rel - 0.34), `rgba(${pal.kilau}, ${(w.alpha * 0.14).toFixed(3)})`)
    g.addColorStop(rel, `rgba(${pal.kilau}, ${(w.alpha * 0.46).toFixed(3)})`)
    g.addColorStop(Math.min(0.98, rel + 0.34), `rgba(${pal.kilau}, ${(w.alpha * 0.14).toFixed(3)})`)
    g.addColorStop(1, `rgba(${pal.kilau}, 0)`)
    c.strokeStyle = g
    c.lineWidth = 3.2
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(w.left + 8, w.y)
    c.lineTo(w.left + w.width - 8, w.y)
    c.stroke()
  }

  for (const st of f.arus) {
    const g = c.createLinearGradient(st.x0, st.y0, st.x1, st.y1)
    g.addColorStop(0, `rgba(${pal.arus}, 0)`)
    g.addColorStop(0.35, `rgba(${pal.arus}, ${(st.alpha * 0.42).toFixed(3)})`)
    g.addColorStop(1, `rgba(${pal.arus}, ${(st.alpha * 0.85).toFixed(3)})`)
    c.beginPath()
    c.moveTo(st.x0, st.y0)
    c.quadraticCurveTo(st.cx, st.cy, st.x1, st.y1)
    c.strokeStyle = g
    c.lineWidth = st.lebar
    c.lineCap = 'round'
    c.stroke()
  }

  f.debu = f.debu.filter((m) => {
    const umur = (kini - m.lahir) / m.umur
    if (umur >= 1) return false
    const dx = m.sasaran.x - m.x0
    const dy = m.sasaran.y - m.y0
    const len = Math.hypot(dx, dy) || 1
    const px = -dy / len
    const py = dx / len
    const pos = (u: number) => {
      const t = Math.pow(u, 1.75)
      const pt = Math.sin(u * Math.PI) * m.putar
      return { x: m.x0 + dx * t + px * pt, y: m.y0 + dy * t + py * pt }
    }
    const a = Math.sin(umur * Math.PI) * pal.aDebu
    const p = pos(umur)
    const p0 = pos(Math.max(0, umur - 0.08))
    c.beginPath()
    c.moveTo(p0.x, p0.y)
    c.lineTo(p.x, p.y)
    c.strokeStyle = `rgba(${pal.debu}, ${a.toFixed(3)})`
    c.lineWidth = m.r * (1.2 - 0.65 * umur)
    c.lineCap = 'round'
    c.stroke()
    c.fillStyle = `rgba(${pal.debu}, ${Math.min(1, a * 1.1).toFixed(3)})`
    c.beginPath()
    c.arc(p.x, p.y, m.r * (0.95 - 0.55 * umur), 0, Math.PI * 2)
    c.fill()
    return true
  })

  pitaHalus(c, f.sayapKiri, pal.jejak, pal.aSayap, 0.95, kini)
  pitaHalus(c, f.sayapKanan, pal.jejak, pal.aSayap, 0.95, kini)
  pitaHalus(c, f.pita, pal.jejak, pal.aJejak, 1.95, kini)

  f.cincin = f.cincin.filter((rg) => {
    const umur = (kini - rg.lahir) / rg.umur
    if (umur >= 1) return false
    const r = Math.max(0.5, rg.r0 + (rg.r1 - rg.r0) * (1 - Math.pow(1 - umur, 3)))
    c.beginPath()
    c.arc(rg.x, rg.y, r, 0, Math.PI * 2)
    c.strokeStyle = `rgba(${rg.warna}, ${((1 - umur) * pal.aCincin).toFixed(3)})`
    c.lineWidth = Math.max(0.6, 1.9 * (1 - umur))
    c.stroke()
    return true
  })

  f.percik = f.percik.filter((p) => {
    const umur = (kini - p.lahir) / p.umur
    if (umur >= 1) return false
    p.x += p.vx
    p.y += p.vy
    p.vx *= 0.93
    p.vy *= 0.93
    c.fillStyle = `rgba(${p.warna}, ${((1 - umur) * pal.aPercik).toFixed(3)})`
    c.beginPath()
    c.arc(p.x, p.y, p.r * (1 - umur * 0.55), 0, Math.PI * 2)
    c.fill()
    return true
  })

  return !!(f.bayang || f.kilau || f.arus.length || f.debu.length || f.asap.length || f.percik.length || f.cincin.length || f.pita.length || f.sayapKiri.length || f.sayapKanan.length)
}

function gambar() {
  fx.raf = 0
  if (!ctx || !kanvas) return
  if (lukis(ctx, fx, performance.now())) fx.raf = requestAnimationFrame(gambar)
  else lepasKanvas()
}

interface Sampel { x: number; y: number; len: number }
interface Jalur { sampel: Sampel[]; panjang: number; fraksi: number[] }

const lerp = (a: Titik, b: Titik, t: number): Titik => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

function titikSegmen(p0: Titik, p1: Titik, p2: Titik, p3: Titik, u: number): Titik {
  const t1 = Math.sqrt(Math.max(1e-3, Math.hypot(p1.x - p0.x, p1.y - p0.y)))
  const t2 = t1 + Math.sqrt(Math.max(1e-3, Math.hypot(p2.x - p1.x, p2.y - p1.y)))
  const t3 = t2 + Math.sqrt(Math.max(1e-3, Math.hypot(p3.x - p2.x, p3.y - p2.y)))
  const t = t1 + u * (t2 - t1)
  const a1 = lerp(p0, p1, t / t1)
  const a2 = lerp(p1, p2, (t - t1) / (t2 - t1))
  const a3 = lerp(p2, p3, (t - t2) / (t3 - t2))
  const b1 = lerp(a1, a2, t / t2)
  const b2 = lerp(a2, a3, (t - t1) / (t3 - t1))
  return lerp(b1, b2, (t - t1) / (t2 - t1))
}

function buatJalur(titik: Titik[], hantuAwal: Titik, hantuAkhir: Titik, perSegmen = 48): Jalur {
  const pts = [hantuAwal, ...titik, hantuAkhir]
  const sampel: Sampel[] = [{ x: titik[0].x, y: titik[0].y, len: 0 }]
  const panjangWp = [0]
  let total = 0
  let lalu = titik[0]
  for (let i = 0; i < titik.length - 1; i++) {
    for (let k = 1; k <= perSegmen; k++) {
      const p = titikSegmen(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], k / perSegmen)
      total += Math.hypot(p.x - lalu.x, p.y - lalu.y)
      sampel.push({ x: p.x, y: p.y, len: total })
      lalu = p
    }
    panjangWp.push(total)
  }
  const aman = Math.max(1e-3, total)
  return { sampel, panjang: aman, fraksi: panjangWp.map((l) => l / aman) }
}

function posisi(j: Jalur, s: number): Titik {
  const sasaran = Math.max(0, Math.min(1, s)) * j.panjang
  const a = j.sampel
  let lo = 0
  let hi = a.length - 1
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (a[mid].len <= sasaran) lo = mid
    else hi = mid
  }
  const t = (sasaran - a[lo].len) / Math.max(1e-5, a[hi].len - a[lo].len)
  return { x: a[lo].x + (a[hi].x - a[lo].x) * t, y: a[lo].y + (a[hi].y - a[lo].y) * t }
}

function bingkai(j: Jalur, s: number) {
  const ds = 0.004
  const p = posisi(j, s)
  const pM = posisi(j, Math.max(0, s - ds))
  const pP = posisi(j, Math.min(1, s + ds))
  const tl = Math.hypot(pP.x - pM.x, pP.y - pM.y) || 1
  const tx = (pP.x - pM.x) / tl
  const ty = (pP.y - pM.y) / tl
  const pM2 = posisi(j, Math.max(0, s - ds * 2.5))
  const pP2 = posisi(j, Math.min(1, s + ds * 2.5))
  const l1 = Math.hypot(p.x - pM2.x, p.y - pM2.y) || 1
  const l2 = Math.hypot(pP2.x - p.x, pP2.y - p.y) || 1
  const silang = ((p.x - pM2.x) / l1) * ((pP2.y - p.y) / l2) - ((p.y - pM2.y) / l1) * ((pP2.x - p.x) / l2)
  return { x: p.x, y: p.y, tx, ty, lengkung: silang / Math.max(4, ds * 2.5 * j.panjang) }
}

function petaLaju(v: (u: number) => number, langkah = 200) {
  const kum = new Float64Array(langkah + 1)
  const vel = new Float64Array(langkah + 1)
  vel[0] = Math.max(0.02, v(0))
  for (let i = 1; i <= langkah; i++) {
    vel[i] = Math.max(0.02, v(i / langkah))
    kum[i] = kum[i - 1] + (0.5 * (vel[i - 1] + vel[i])) / langkah
  }
  const total = kum[langkah] || 1
  for (let i = 0; i <= langkah; i++) kum[i] /= total
  return (u: number) => {
    const c = Math.max(0, Math.min(1, u)) * langkah
    const i = Math.min(langkah - 1, Math.floor(c))
    const f = c - i
    return { s: kum[i] + (kum[i + 1] - kum[i]) * f, v: vel[i] + (vel[i + 1] - vel[i]) * f }
  }
}

function bukaSudut(sasaran: number, lalu: number) {
  let a = sasaran
  while (a - lalu > 180) a -= 360
  while (a - lalu < -180) a += 360
  return a
}

function buatPesawat(x: number, y: number, sudut: number): HTMLElement {
  const el = document.createElement('div')
  el.className = 'pesawat-terbang'
  el.setAttribute('aria-hidden', 'true')
  el.style.color = terang() ? '#141820' : '#f5f5f5'
  el.innerHTML = `<span class="pesawat-mesin"></span><svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="${JALUR_PESAWAT}"/></svg>`
  el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${sudut.toFixed(2)}deg)`
  document.body.appendChild(el)
  return el
}

let pemilikFx: HTMLElement | null = null

function posePesawat(el: HTMLElement, x: number, y: number, sudut: number, bank: number, skala: number, alpha: number, dorong: number, alt: number) {
  const pipih = Math.max(0.76, 1 - Math.abs(bank) * 0.24)
  el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${sudut.toFixed(2)}deg) scale(${(skala * pipih).toFixed(3)}, ${skala.toFixed(3)})`
  el.style.opacity = alpha.toFixed(3)
  el.style.setProperty('--dorong', (0.35 + dorong * 0.75).toFixed(2))
  el.style.setProperty('--dorong-alpha', Math.min(0.95, dorong * 0.85 * alpha).toFixed(2))
  fx.bayang = { x, y, sudut, skala: skala * pipih, alt, alpha }
  pemilikFx = el
  mulaiLoop()
}

function lepasFx(el: HTMLElement) {
  if (pemilikFx !== el) return
  pemilikFx = null
  fx.bayang = null
  fx.kilau = null
  fx.arus = []
  putusPita()
}

function hapusPesawat(el: HTMLElement) {
  el.remove()
  lepasFx(el)
}

function pudarkanPesawat(el: HTMLElement) {
  lepasFx(el)
  el.dataset.pergi = ''
  const a = el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' })
  a.onfinish = () => el.remove()
  a.oncancel = () => el.remove()
}

const redam = (bank: number, sasaran: number, dt: number) => bank + (sasaran - bank) * Math.min(1, dt * 14)
const sudutDari = (tx: number, ty: number) => (Math.atan2(ty, tx) * 180) / Math.PI + 90

const potret = new WeakMap<HTMLElement, Map<string, readonly [string, string]>>()
function ingat(el: HTMLElement, sifat: string) {
  let lama = potret.get(el)
  if (!lama) potret.set(el, (lama = new Map()))
  if (!lama.has(sifat)) lama.set(sifat, [el.style.getPropertyValue(sifat), el.style.getPropertyPriority(sifat)])
}
function atur(el: HTMLElement, sifat: string, nilai: string) {
  ingat(el, sifat)
  if (nilai) el.style.setProperty(sifat, nilai)
  else el.style.removeProperty(sifat)
}
function aturMasker(el: HTMLElement, nilai: string) {
  ingat(el, 'mask-image')
  ingat(el, '-webkit-mask-image')
  atur(el, 'mask-image', nilai)
  atur(el, '-webkit-mask-image', nilai)
}
function kembalikan(el: HTMLElement) {
  const lama = potret.get(el)
  if (!lama) return
  potret.delete(el)
  for (const [sifat, [nilai, prioritas]] of lama) {
    if (nilai) el.style.setProperty(sifat, nilai, prioritas)
    else el.style.removeProperty(sifat)
  }
}

function pulihkanPanel(panel: HTMLElement) {
  kembalikan(panel)
  for (const anak of Array.from(panel.children) as HTMLElement[]) kembalikan(anak)
  panel.dataset.pesawatUsai = ''
  delete panel.dataset.pesawat
}
function pulihkanLapis(lapis: HTMLElement | null) {
  if (!lapis) return
  kembalikan(lapis)
  lapis.dataset.pesawatUsai = ''
  delete lapis.dataset.pesawat
}
function pudarkanLapis(lapis: HTMLElement | null) {
  if (!lapis) return
  lapis.dataset.pesawat = ''
  atur(lapis, 'transition', 'opacity 220ms ease')
  atur(lapis, 'opacity', '0')
}

function rigSedot(panel: HTMLElement, k: Kotak) {
  const sasaran = { x: k.cx, y: k.cy }
  const hw = k.width * 0.5
  const hh = k.height * 0.5
  const jangkar = [
    { x: -hw, y: -hh, belok: -1 },
    { x: hw, y: -hh, belok: 1 },
    { x: hw, y: hh, belok: -1 },
    { x: -hw, y: hh, belok: 1 },
    { x: -hw, y: 0, belok: -0.7 },
    { x: hw, y: 0, belok: 0.7 },
  ]
  const isi = Array.from(panel.children) as HTMLElement[]
  let theta = -Math.PI * 0.5
  let debuBerikut = 0.05
  let selesai = false
  let diserapPada = 0
  const ubah = (lx: number, ly: number, cx: number, cy: number, cos: number, sin: number, sx: number, sy: number): Titik => {
    const u = (lx * cos + ly * sin) * sx
    const v = (-lx * sin + ly * cos) * sy
    return { x: cx + u * cos - v * sin, y: cy + u * sin + v * cos }
  }
  return {
    get selesai() {
      return selesai
    },
    lonjakan(kini: number) {
      if (!diserapPada) return 0
      const u = (kini - diserapPada) / 180
      return u >= 1 ? 0 : Math.sin(u * Math.PI)
    },
    perbarui(su: number, px: number, py: number, kini: number) {
      sasaran.x = px
      sasaran.y = py
      if (selesai) return
      const c = Math.max(0, Math.min(1, su))
      const sp = Math.pow(c, 1.85) * (1.72 - 0.72 * c)
      const cx = k.cx + (px - k.cx) * sp
      const cy = k.cy + (py - k.cy) * sp
      if (Math.hypot(px - cx, py - cy) > 2.5) theta = Math.atan2(py - cy, px - cx)
      const cos = Math.cos(theta)
      const sin = Math.sin(theta)
      const corong = Math.sin(Math.pow(c, 0.85) * Math.PI)
      const dasar = Math.max(0.03, 1 - 0.97 * sp)
      const panjang = dasar * (1 + 0.46 * corong)
      const jepit = dasar * (1 - 0.38 * corong)
      const deg = (theta * 180) / Math.PI
      const rim = Math.sin(c * Math.PI) * 0.65
      atur(panel, 'transform', `translate3d(calc(-50% + ${(cx - k.cx).toFixed(1)}px), calc(-50% + ${(cy - k.cy).toFixed(1)}px), 0) rotate(${deg.toFixed(2)}deg) scale(${panjang.toFixed(3)}, ${jepit.toFixed(3)}) rotate(${(-deg).toFixed(2)}deg)`)
      atur(panel, 'border-radius', `${(12 + 58 * sp).toFixed(1)}px`)
      atur(panel, 'opacity', (c < 0.76 ? 1 : Math.max(0, 1 - (c - 0.76) / 0.24)).toFixed(3))
      atur(panel, 'border-color', `rgba(155, 205, 255, ${(0.22 + rim).toFixed(3)})`)
      atur(panel, 'box-shadow', `0 0 ${(18 + 26 * corong).toFixed(0)}px rgba(135, 192, 255, ${(rim * 0.55).toFixed(3)})`)
      const aIsi = (c < 0.25 ? 1 : Math.max(0, 1 - (c - 0.25) / 0.48)).toFixed(3)
      for (const el of isi) atur(el, 'opacity', aIsi)
      const aArus = Math.sin(c * Math.PI) * 0.72
      fx.arus = aArus > 0.03
        ? jangkar.map((j) => {
          const w = ubah(j.x, j.y, cx, cy, cos, sin, panjang, jepit)
          const vx = px - w.x
          const vy = py - w.y
          const vl = Math.hypot(vx, vy) || 1
          const tekuk = j.belok * Math.min(26, vl * 0.22) * (1 - sp * 0.5)
          return { x0: w.x, y0: w.y, cx: (w.x + px) * 0.5 + (-vy / vl) * tekuk, cy: (w.y + py) * 0.5 + (vx / vl) * tekuk, x1: px, y1: py, alpha: aArus, lebar: Math.max(0.6, 1.35 * (1 - sp * 0.4)) }
        })
        : []
      while (debuBerikut <= c && debuBerikut <= 0.86) {
        const sisi = Math.floor(Math.random() * 4)
        const r = Math.random() * 2 - 1
        const lx = sisi === 0 || sisi === 2 ? r * hw : sisi === 1 ? hw : -hw
        const ly = sisi === 1 || sisi === 3 ? r * hh : sisi === 0 ? -hh : hh
        const w = ubah(lx, ly, cx, cy, cos, sin, panjang, jepit)
        fx.debu.push({ x0: w.x, y0: w.y, sasaran, putar: (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 18) * (1 - sp * 0.4), r: 1.3 + Math.random() * 1.1, lahir: kini, umur: 220 + Math.random() * 110 })
        debuBerikut += 0.036
      }
      mulaiLoop()
    },
    serap(px: number, py: number, kini: number) {
      if (selesai) return
      selesai = true
      diserapPada = kini
      sasaran.x = px
      sasaran.y = py
      fx.arus = []
      atur(panel, 'opacity', '0')
      cincin(px, py, 2, '205, 232, 255', 22, 180)
      cincin(px, py, 28, '175, 215, 255', 4, 300)
      percikan(px, py, 10, '195, 226, 255')
    },
  }
}

export interface Penerbangan {
  readonly jenis: 'buka' | 'tutup' | 'luncur' | 'pudar'
  readonly terserap: boolean
  batal(): void
  lepas(): void
}

const diLangit = new Set<Penerbangan>()
function terbangkanSatu(p: Penerbangan) {
  gladiSudah = true 
  hentiGladi?.() 
  for (const lain of Array.from(diLangit)) if (lain !== p) lain.lepas()
  diLangit.add(p)
  return p
}
export function kosongkanLangit() {
  for (const p of Array.from(diLangit)) p.lepas()
}

let langit: Titik | null = null
const jepit = (p: Titik): Titik => ({ x: Math.max(18, Math.min(innerWidth - 18, p.x)), y: Math.max(18, Math.min(innerHeight - 12, p.y)) })

function putar(langkah: (kini: number, dt: number) => boolean) {
  let raf = 0
  let berhenti = false
  let lalu = performance.now()
  const f = (kini: number) => {
    if (berhenti) return
    const dt = Math.min(0.05, (kini - lalu) / 1000)
    lalu = kini
    const lagi = langkah(kini, dt)
    raf = lagi && !berhenti ? requestAnimationFrame(f) : 0
  }
  raf = requestAnimationFrame(f)
  return () => {
    berhenti = true
    cancelAnimationFrame(raf)
  }
}

const PRA_GULUNG = 3
const SAMAR = '0.004'
const TAHAN_PERTAMA_MS = 110
const TENANG = 4
const pertamaKali = { buka: true, tutup: true, luncur: true }

function penahan(jenis: keyof typeof pertamaKali) {
  const pertama = pertamaKali[jenis]
  let tahan = PRA_GULUNG
  let mulai = 0
  let lalu = 0
  let selaMin = Infinity
  let tenang = 0
  let t0: number | null = null
  return (kini: number): number | null => {
    if (t0 !== null) return t0
    if (!mulai) mulai = kini
    else {
      const sela = kini - lalu
      selaMin = Math.min(selaMin, sela)
      tenang = sela <= selaMin * 1.5 ? tenang + 1 : 0
    }
    lalu = kini
    tahan = Math.max(0, tahan - 1)
    const lama = kini - mulai
    if (tahan > 0 || (pertama && lama < 400 && (lama < TAHAN_PERTAMA_MS || tenang < TENANG))) return null
    pertamaKali[jenis] = false
    t0 = kini - Math.min(selaMin, 17)
    return t0
  }
}

function siapkanSedot(panel: HTMLElement) {
  atur(panel, 'transform', 'translate3d(-50%, -50%, 0) rotate(0.01deg) scale(0.9999) rotate(-0.01deg)')
  atur(panel, 'opacity', '0.999')
  for (const anak of Array.from(panel.children) as HTMLElement[]) atur(anak, 'opacity', '0.999')
}

export function terbangBuka(awal: Titik, panel: HTMLElement, lapis: HTMLElement | null, selesai: () => void): Penerbangan {
  const k = kotak(panel)
  panel.dataset.pesawat = ''
  atur(panel, 'opacity', '1')
  aturMasker(panel, `linear-gradient(to bottom, transparent ${(k.height + 24).toFixed(1)}px, black ${(k.height + 80).toFixed(1)}px)`)
  if (lapis) {
    lapis.dataset.pesawat = ''
    atur(lapis, 'opacity', SAMAR)
  }
  langit = { x: k.cx + 46, y: Math.max(18, k.top - 42) }
  const sx = awal.x
  const sy = awal.y
  const jalur = buatJalur(
    [{ x: sx, y: sy }, { x: sx, y: sy - 38 }, { x: sx + (k.cx - sx) * 0.68, y: k.bottom + 8 }, { x: k.cx, y: k.cy }, { x: k.cx + 16, y: k.top - 22 }, langit].map(jepit),
    { x: sx, y: sy + 28 },
    { x: langit.x + 26, y: langit.y - 22 },
  )
  const laju = petaLaju((u) => (u < 0.14 ? 0.3 + 0.85 * Math.sin((u / 0.14) * Math.PI * 0.5) : u < 0.78 ? 1.15 - 0.12 * ((u - 0.14) / 0.64) : 1.03 - 0.25 * ((u - 0.78) / 0.22)))
  const pesawat = buatPesawat(sx, sy, 0)
  putusPita()
  const tunggu = penahan('buka')
  let sudutLalu = 0
  let bank = 0
  let lapisNyala = false
  const bulu = 56
  const akhiri = () => {
    hapusPesawat(pesawat)
    pulihkanPanel(panel)
    pulihkanLapis(lapis)
  }
  const henti = putar((kini, dt) => {
    const t0 = tunggu(kini)
    if (t0 === null) {
      posePesawat(pesawat, sx, sy, 0, 0, 1, 1, laju(0).v * 0.95, 0)
      return true
    }
    const u = Math.min(1, (kini - t0) / 540)
    const { s, v } = laju(u)
    const f = bingkai(jalur, s)
    const sudut = bukaSudut(sudutDari(f.tx, f.ty), sudutLalu)
    bank = redam(bank, Math.max(-1, Math.min(1, f.lengkung * 135)), dt)
    const alpha = u < 0.78 ? 1 : Math.max(0, 1 - (u - 0.78) / 0.22)
    if (u > 0.02 && u < 0.92) semburan(f.x, f.y, f.tx, f.ty, bank, v * alpha)
    posePesawat(pesawat, f.x, f.y, sudut, bank, 1 + 0.16 * Math.sin(Math.min(1, s * 1.12) * Math.PI), alpha, v * 0.95, Math.min(1, s * 1.4))
    const ekor = f.y + 8 - k.top
    if (ekor < k.height + 16) {
      if (!lapisNyala && lapis) {
        lapisNyala = true
        atur(lapis, 'transition', 'opacity 220ms ease')
        atur(lapis, 'opacity', '1')
      }
      const pudar = ekor - bulu * 0.45
      const penuh = ekor + bulu * 0.55
      const bangun = Math.max(0, Math.min(1, (k.height - ekor) / (k.height + bulu * 0.6)))
      atur(panel, 'opacity', '1')
      atur(panel, 'transform', `translate3d(-50%, calc(-50% + ${((1 - Math.pow(bangun, 0.75)) * 7).toFixed(2)}px), 0) scale(${(0.986 + 0.014 * bangun).toFixed(4)})`)
      if (pudar <= -8) {
        aturMasker(panel, '')
        fx.kilau = null
      } else {
        const g = `linear-gradient(to bottom, transparent ${pudar.toFixed(1)}px, black ${penuh.toFixed(1)}px)`
        aturMasker(panel, g)
        const y = f.y + 8
        const tepi = y >= k.top - 4 && y <= k.bottom + 4 ? Math.sin(Math.max(0, Math.min(1, (y - k.top) / k.height)) * Math.PI) : 0
        fx.kilau = tepi > 0.04 ? { left: k.left, width: k.width, y, xPesawat: f.x, alpha: tepi * 0.85 } : null
      }
    }
    sudutLalu = sudut
    if (u < 1) return true
    diLangit.delete(h)
    akhiri()
    selesai()
    return false
  })
  const h: Penerbangan = {
    jenis: 'buka',
    terserap: false,
    batal() {
      diLangit.delete(h)
      henti()
      akhiri()
    },
    lepas() {
      h.batal()
    },
  }
  return terbangkanSatu(h)
}

export function terbangTutup(panel: HTMLElement, lapis: HTMLElement | null, tombol: HTMLElement | null, cb: { serap: () => void; selesai: () => void }): Penerbangan {
  const k = kotak(panel)
  panel.dataset.pesawat = ''
  atur(panel, 'pointer-events', 'none')
  pudarkanLapis(lapis)
  const sky = jepit(langit ?? { x: k.cx + 46, y: Math.max(18, k.top - 42) })
  let titik: Titik[]
  let akhirHantu: Titik
  let mendarat = false
  if (tombol) {
    const b = kotak(tombol)
    const restX = tombol.matches(':hover') ? b.cx : b.left + 22
    const restY = b.cy
    const R = Math.min(25, Math.max(15, innerHeight - restY - 10))
    const kiri = Math.max(20, restX - 2 * R)
    titik = [sky, { x: k.cx + 22, y: k.top + k.height * 0.24 }, { x: k.cx - 12, y: k.cy + 34 }, { x: Math.max(22, kiri - 10), y: restY - 22 }, { x: kiri, y: restY }, { x: restX - R, y: restY + R }, { x: restX - R * 0.28, y: restY + R * 0.7 }].map(jepit)
    titik.push({ x: restX, y: restY })
    akhirHantu = { x: restX, y: restY - 28 }
    mendarat = true
  } else {
    titik = [sky, { x: k.cx + 22, y: k.top + k.height * 0.24 }, { x: k.cx - 12, y: k.cy + 34 }, { x: k.cx - k.width * 0.32, y: k.top + 8 }, { x: k.left - 10, y: k.top - 70 }].map(jepit)
    akhirHantu = { x: titik[4].x - 24, y: titik[4].y - 30 }
  }
  const jalur = buatJalur(titik, { x: sky.x + 24, y: sky.y - 24 }, akhirHantu)
  const mulaiSedot = jalur.fraksi[1] * 0.35
  const sAbsorb = jalur.fraksi[2]
  const laju = petaLaju((u) => {
    if (u < 0.42) return 0.96 + 0.14 * Math.sin((u / 0.42) * Math.PI)
    if (u < 0.62) return 1.12 - 0.1 * ((u - 0.42) / 0.2)
    const t = (u - 0.62) / 0.38
    return mendarat ? 1.02 * (1 - 0.85 * t * t) + 0.08 : 1.02 + 0.2 * t
  })
  const rig = rigSedot(panel, k)
  const f0 = bingkai(jalur, 0)
  let sudutLalu = sudutDari(f0.tx, f0.ty)
  const pesawat = buatPesawat(sky.x, sky.y, sudutLalu)
  pesawat.style.opacity = '0'
  putusPita()
  const tunggu = penahan('tutup')
  siapkanSedot(panel)
  let bank = 0
  let terserap = false
  let dibatalkan = false
  const serap = (x: number, y: number, kini: number) => {
    if (terserap || dibatalkan) return
    rig.serap(x, y, kini)
    terserap = true
    cb.serap()
  }
  const henti = putar((kini, dt) => {
    const t0 = tunggu(kini)
    if (t0 === null) return true
    const u = Math.min(1, (kini - t0) / 780)
    const { s, v } = laju(u)
    const f = bingkai(jalur, s)
    let sudut = bukaSudut(sudutDari(f.tx, f.ty), sudutLalu)
    if (mendarat && u > 0.87) {
      const c = (u - 0.87) / 0.13
      const nol = Math.round(sudut / 360) * 360
      sudut += (nol - sudut) * c * c
    }
    bank = redam(bank, Math.max(-1, Math.min(1, f.lengkung * 115)) * (mendarat && u > 0.83 ? Math.max(0, 1 - (u - 0.83) / 0.17) : 1), dt)
    if (!rig.selesai) {
      if (s >= sAbsorb) serap(f.x, f.y, kini)
      else if (s >= mulaiSedot) rig.perbarui((s - mulaiSedot) / Math.max(0.05, sAbsorb - mulaiSedot), f.x, f.y, kini)
    }
    const lonjak = rig.lonjakan(kini)
    const alt = mendarat ? Math.max(0, 1 - Math.pow(s, 1.45)) : 0.85
    const alpha = u < 0.1 ? u / 0.1 : !mendarat && u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.28) : 1
    const dorong = Math.min(1.25, v * (mendarat && u > 0.8 ? Math.max(0.08, 1 - (u - 0.8) / 0.2) : 0.85) + 0.35 * lonjak)
    if (u > 0.03 && u < 0.86) semburan(f.x, f.y, f.tx, f.ty, bank, dorong * alpha)
    posePesawat(pesawat, f.x, f.y, sudut, bank, 1 + 0.12 * alt + 0.15 * lonjak, alpha, dorong, alt)
    sudutLalu = sudut
    if (u < 1) return true
    serap(f.x, f.y, kini)
    diLangit.delete(h)
    hapusPesawat(pesawat)
    cb.selesai()
    return false
  })
  const h: Penerbangan = {
    jenis: 'tutup',
    get terserap() {
      return terserap
    },
    batal() {
      diLangit.delete(h)
      dibatalkan = true
      henti()
      hapusPesawat(pesawat)
      if (!terserap) {
        pulihkanPanel(panel)
        pulihkanLapis(lapis)
      }
    },
    lepas() {
      if (!terserap) return h.batal()
      diLangit.delete(h)
      dibatalkan = true
      henti()
      pudarkanPesawat(pesawat)
    },
  }
  return terbangkanSatu(h)
}

export function terbangLuncur(awal: Titik, panel: HTMLElement, lapis: HTMLElement | null, pil: HTMLElement | null, cb: { serap: () => void; selesai: () => void }): Penerbangan {
  const k = kotak(panel)
  panel.dataset.pesawat = ''
  atur(panel, 'pointer-events', 'none')
  pudarkanLapis(lapis)
  const w0 = awal
  const w1 = { x: awal.x - 4, y: awal.y - 52 }
  const w2 = { x: k.cx + 12, y: k.top + k.height * 0.26 }
  let titik: Titik[]
  let akhirHantu: Titik
  let masuk = 2
  let keluar = 2
  const p = pil ? kotak(pil) : null
  if (p) {
    const w4x = Math.max(40, p.left - 80)
    const w3 = { x: Math.max(24, Math.min(k.left - 14, w4x - 42)), y: (k.cy + p.cy) * 0.48 }
    const w9 = { x: Math.min(innerWidth - 18, p.right + 56), y: p.cy - 22 }
    titik = [w0, w1, w2, w3, { x: w4x, y: p.cy - 26 }, { x: Math.max(18, p.left - 34), y: p.cy - 2 }, { x: p.left - 4, y: p.cy }, { x: p.cx, y: p.cy }, { x: p.right + 10, y: p.cy }, w9].map(jepit)
    akhirHantu = { x: w9.x + 28, y: w9.y - 16 }
    masuk = 6
    keluar = 8
  } else {
    titik = [w0, w1, w2, { x: k.cx - k.width * 0.3, y: k.top - 10 }, { x: k.left - 10, y: k.top - 80 }].map(jepit)
    akhirHantu = { x: titik[4].x - 24, y: titik[4].y - 30 }
  }
  const jalur = buatJalur(titik, { x: w0.x, y: w0.y + 30 }, akhirHantu)
  const sAbsorb = jalur.fraksi[2]
  const sMasuk = jalur.fraksi[masuk]
  const sKeluar = jalur.fraksi[keluar]
  const laju = petaLaju((u) => {
    if (u < 0.07) return 0.34 + 0.56 * Math.sin((u / 0.07) * Math.PI * 0.5)
    if (u < 0.28) return 0.9 + 0.12 * ((u - 0.07) / 0.21)
    if (u < 0.5) return 1.02 + 0.22 * Math.sin(((u - 0.28) / 0.22) * Math.PI)
    if (u < 0.66) return 1.02 - 0.2 * ((u - 0.5) / 0.16)
    if (u < 0.89) return 0.82 + 0.06 * ((u - 0.66) / 0.23)
    return 0.88 + 0.2 * ((u - 0.89) / 0.11)
  })
  const isiPil = pil?.querySelector<HTMLElement>('.pill-content') ?? null
  if (isiPil) isiPil.style.clipPath = 'inset(0 100% 0 0)'
  const cahaya = pil?.querySelector<HTMLElement>('.runway-glow') ?? null
  let bingkaiTahan = 0
  if (cahaya && pil) {
    cahaya.style.transition = 'none'
    pil.style.setProperty('--runway-x', '-60px')
  }
  const lepasCahaya = () => {
    cahaya?.style.removeProperty('opacity')
    cahaya?.style.removeProperty('transition')
  }
  const rig = rigSedot(panel, k)
  const pesawat = buatPesawat(w0.x, w0.y, 0)
  putusPita()
  const tunggu = penahan('luncur')
  siapkanSedot(panel)
  let sudutLalu = 0
  let bank = 0
  let terserap = false
  let dibatalkan = false
  let landasan = false
  const lepasPil = () => {
    lepasCahaya()
    if (isiPil) isiPil.style.removeProperty('clip-path')
    if (pil) delete pil.dataset.landasan
  }
  const serap = (x: number, y: number, kini: number) => {
    if (terserap || dibatalkan) return
    rig.serap(x, y, kini)
    terserap = true
    cb.serap()
  }
  const henti = putar((kini, dt) => {
    const t0 = tunggu(kini)
    if (t0 === null) {
      posePesawat(pesawat, w0.x, w0.y, 0, 0, 0.98, 1, laju(0).v * 0.9, 0)
      if (cahaya && pil && p) {
        cahaya.style.opacity = bingkaiTahan % 2 ? '1' : '0.5'
        pil.style.setProperty('--runway-x', (bingkaiTahan >> 1) % 2 ? `${(p.width + 60).toFixed(1)}px` : '-60px')
        bingkaiTahan++
      }
      return true
    }
    lepasCahaya()
    const u = Math.min(1, (kini - t0) / 1280)
    const { s, v } = laju(u)
    const f = bingkai(jalur, s)
    const sudut = bukaSudut(sudutDari(f.tx, f.ty), sudutLalu)
    bank = redam(bank, Math.max(-1, Math.min(1, f.lengkung * 130)), dt)
    if (!rig.selesai) {
      if (s >= sAbsorb) serap(f.x, f.y, kini)
      else if (s >= 0.015) rig.perbarui((s - 0.015) / Math.max(0.05, sAbsorb - 0.015), f.x, f.y, kini)
    }
    const lonjak = rig.lonjakan(kini)
    let alt = 0.85
    if (s < 0.12) alt = (s / 0.12) * 0.85
    else if (p && s >= sMasuk - 0.1 && s <= sKeluar) {
      const t = Math.max(0, Math.min(1, (s - (sMasuk - 0.1)) / 0.1))
      alt = 0.85 * (1 - t) + 0.1 * t
    } else if (p && s > sKeluar) alt = 0.1 + 0.75 * Math.min(1, (s - sKeluar) / Math.max(0.01, 1 - sKeluar))
    const alpha = p ? (u < 0.89 ? 1 : Math.max(0, 1 - (u - 0.89) / 0.11)) : u < 0.5 ? 1 : Math.max(0, 1 - (u - 0.5) / 0.35)
    const dorong = Math.min(1.3, v * 0.9 + 0.4 * lonjak)
    if (u > 0.02 && u < 0.94) semburan(f.x, f.y, f.tx, f.ty, bank, dorong * alpha)
    posePesawat(pesawat, f.x, f.y, sudut, bank, 0.98 + 0.16 * alt + 0.16 * lonjak, alpha, dorong, alt)
    if (p && pil && pil.isConnected) {
      if (s >= sMasuk - 0.02 && s <= sKeluar + 0.04) {
        if (!landasan) {
          landasan = true
          pil.dataset.landasan = ''
        }
        pil.style.setProperty('--runway-x', `${Math.max(-0.1 * p.width, Math.min(1.15 * p.width, f.x - p.left)).toFixed(1)}px`)
        const buka = Math.max(0, Math.min(1, (f.x - p.left - 4) / p.width))
        if (isiPil) isiPil.style.clipPath = `inset(0 ${((1 - buka) * 100).toFixed(1)}% 0 0)`
      } else if (s > sKeluar + 0.04 && landasan) {
        landasan = false
        lepasPil()
      }
    }
    sudutLalu = sudut
    if (u < 1) return true
    serap(f.x, f.y, kini)
    diLangit.delete(h)
    hapusPesawat(pesawat)
    lepasPil()
    cb.selesai()
    return false
  })
  const h: Penerbangan = {
    jenis: 'luncur',
    get terserap() {
      return terserap
    },
    batal() {
      diLangit.delete(h)
      dibatalkan = true
      henti()
      hapusPesawat(pesawat)
      lepasPil()
      if (!terserap) {
        pulihkanPanel(panel)
        pulihkanLapis(lapis)
      }
    },
    lepas() {
      if (!terserap) return h.batal()
      diLangit.delete(h)
      dibatalkan = true
      henti()
      lepasPil()
      pudarkanPesawat(pesawat)
    },
  }
  return terbangkanSatu(h)
}

export function pudarTutup(panel: HTMLElement, lapis: HTMLElement | null, selesai: () => void): Penerbangan {
  panel.dataset.pesawat = ''
  atur(panel, 'pointer-events', 'none')
  pudarkanLapis(lapis)
  const a = panel.animate(
    [{ opacity: 1, transform: 'translate3d(-50%, -50%, 0) scale(1)' }, { opacity: 0, transform: 'translate3d(-50%, calc(-50% + 12px), 0) scale(0.95)' }],
    { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' },
  )
  let selesaiSudah = false
  a.onfinish = () => {
    selesaiSudah = true
    selesai()
  }
  const h: Penerbangan = {
    jenis: 'pudar',
    get terserap() {
      return selesaiSudah
    },
    batal() {
      a.cancel()
      pulihkanPanel(panel)
      pulihkanLapis(lapis)
    },
    lepas() {
      if (!selesaiSudah) h.batal()
    },
  }
  return h
}

let gladiSudah = false
let hentiGladi: (() => void) | null = null
const MASUKAN = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const

export function jadwalkanGladi(): () => void {
  if (gladiSudah || tanpaGerak()) return () => {}
  let pewaktu = 0
  let idle = 0
  let berhenti = false
  let masukan = performance.now()
  const catat = () => {
    masukan = performance.now()
  }
  const opsi: AddEventListenerOptions = { capture: true, passive: true }
  for (const n of MASUKAN) addEventListener(n, catat, opsi)
  const lepasDengar = () => {
    for (const n of MASUKAN) removeEventListener(n, catat, opsi)
  }
  const coba = (ms: number) => {
    pewaktu = window.setTimeout(() => {
      idle = requestIdleCallback(jalan, { timeout: 1500 })
    }, ms)
  }
  const jalan = () => {
    if (berhenti) return
    if (gladiSudah || tanpaGerak()) return lepasDengar()
    const sibuk =
      document.documentElement.classList.contains('cam-intro') ||
      document.visibilityState !== 'visible' ||
      diLangit.size > 0 ||
      !!kanvas ||
      !!document.querySelector('.dialog-overlay') ||
      performance.now() - masukan < 900
    if (sibuk) return coba(700)
    gladiSudah = true
    lepasDengar()
    gladi()
  }
  coba(1200)
  return () => {
    berhenti = true
    window.clearTimeout(pewaktu)
    cancelIdleCallback(idle)
    lepasDengar()
    if (hentiGladi) {
      hentiGladi()
      gladiSudah = false 
    }
  }
}

function gladi() {
  const w = innerWidth
  const h = innerHeight
  const cx = w / 2
  const cy = h / 2
  const lapisan = document.createElement('div')
  lapisan.setAttribute('aria-hidden', 'true')
  lapisan.dataset.gladi = ''
  Object.assign(lapisan.style, { position: 'fixed', inset: '0', zIndex: '90', opacity: SAMAR, pointerEvents: 'none', overflow: 'hidden' })
  const buat = (tag: string, kelas: string, gaya: Partial<CSSStyleDeclaration> = {}) => {
    const el = document.createElement(tag)
    el.className = kelas
    Object.assign(el.style, gaya)
    lapisan.appendChild(el)
    return el
  }
  buat('div', 'fixed inset-0 z-[90] bg-black/60 backdrop-blur-[2px]')
  buat('div', 'fixed inset-0 z-[90] bg-black/60 backdrop-blur-[2px]', { opacity: '0.5' })
  const kelasPanel = 'fixed left-1/2 top-1/2 z-[91] flex flex-col overflow-hidden rounded-lg border border-line-strong/80 bg-surface-1 shadow-overlay w-[min(680px,calc(100vw-32px))]'
  const isiPanel =
    '<div class="border-b border-line-subtle px-5 py-4 text-md font-semibold">Launch plan</div>' +
    '<div class="min-h-0 flex-1 overflow-y-auto border-t border-line-subtle px-2.5 text-sm"><div style="height:120px;padding:8px"><span style="display:inline-block;width:26px;height:26px;border-radius:99px;background:currentColor;will-change:transform"></span> <span class="flex size-7 items-center justify-center rounded-md text-[11px] font-bold text-white/90" style="background:linear-gradient(135deg, rgb(126, 62, 48), rgb(79, 64, 34))">VD</span> <span class="inline-flex size-[26px] items-center justify-center rounded-full text-[10px]" style="background-color:rgb(56, 56, 56);color:rgb(230, 230, 230)">A</span> <span class="truncate">Account</span></div></div>' +
    '<div class="flex shrink-0 items-center gap-2 border-t border-line-subtle py-2.5 pl-[18px] pr-3.5 text-xs text-content-muted">Launch<span style="display:block;width:16px;height:16px;border-radius:3px;background:currentColor;will-change:transform,opacity"></span></div>'
  const buka = buat('div', kelasPanel, {
    height: '420px',
    transform: 'translate3d(-50%, calc(-50% + 3px), 0) scale(0.993)',
    maskImage: 'linear-gradient(to bottom, transparent 120px, black 176px)',
    webkitMaskImage: 'linear-gradient(to bottom, transparent 120px, black 176px)',
  })
  buka.innerHTML = isiPanel
  const sedot = buat('div', kelasPanel, {
    height: '420px',
    transform: 'translate3d(calc(-50% + 40px), calc(-50% + 30px), 0) rotate(-24deg) scale(0.62, 0.41) rotate(24deg)',
    borderRadius: '42px',
    opacity: '0.6',
    borderColor: 'rgba(155, 205, 255, 0.6)',
    boxShadow: '0 0 34px rgba(135, 192, 255, 0.3)',
  })
  sedot.innerHTML = isiPanel
  for (const a of Array.from(sedot.children) as HTMLElement[]) a.style.opacity = '0.5'
  const bilah = buat('div', 'selbar')
  bilah.innerHTML =
    '<span class="sb-item" style="position:relative;z-index:1;flex:none;display:inline-flex"><span class="sb-pill" style="--runway-x:60px">' +
    '<span class="runway-glow"></span><span class="pill-content" style="clip-path:inset(0 40% 0 0)">' +
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="animate-spin"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>' +
    '<span>Launching 1 of 1</span></span><span class="bar" style="width:40%"></span></span></span>' +
    '<span class="sb-pill done-flash"><span class="pill-content"><span>1 launched</span></span><span class="bar" style="width:100%"></span></span>' +
    '<span class="sb-pill fail-flash"><span class="pill-content"><span>1 failed</span></span><span class="bar" style="width:100%"></span></span>'
  const pesawat = buat('div', 'pesawat-gladi', { color: terang() ? '#141820' : '#f5f5f5', transform: `translate3d(${cx}px, ${cy}px, 0) rotate(30deg) scale(1.08, 1.16)` })
  pesawat.style.setProperty('--dorong', '0.9')
  pesawat.style.setProperty('--dorong-alpha', '0.6')
  pesawat.innerHTML = `<span class="pesawat-mesin"></span><svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="${JALUR_PESAWAT}"/></svg>`
  const pudar = pesawat.cloneNode(true) as HTMLElement
  pudar.style.transform = `translate3d(${cx + 60}px, ${cy - 40}px, 0) rotate(-20deg)`
  pudar.style.opacity = '0.5'
  lapisan.appendChild(pudar)
  const kn = buat('canvas', '', { position: 'fixed', inset: '0', zIndex: '240', width: `${w}px`, height: `${h}px` }) as HTMLCanvasElement
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  kn.width = Math.max(1, Math.round(w * dpr))
  kn.height = Math.max(1, Math.round(h * dpr))
  const c = kn.getContext('2d')
  c?.setTransform(dpr, 0, 0, dpr, 0, 0)
  const lama = 60000
  const lahir = performance.now() - lama * 0.3
  const jejak = (dx: number, dy: number, a?: number): Jejak => ({ x: cx + dx, y: cy + dy, lahir, umur: lama, w: 1.9, a })
  const contoh: Efek = {
    asap: [{ x: cx - 40, y: cy + 30, vx: 0, vy: 0, r0: 2.4, r1: 9, lahir, umur: lama, alpha: 0.24 }],
    percik: [{ x: cx + 24, y: cy - 6, vx: 0, vy: 0, r: 1.8, lahir, umur: lama, warna: '195, 226, 255' }],
    cincin: [{ x: cx + 24, y: cy - 6, r0: 4, r1: 22, lahir, umur: lama, warna: '175, 215, 255' }],
    debu: [{ x0: cx - 120, y0: cy - 80, sasaran: { x: cx, y: cy }, putar: 14, r: 1.8, lahir, umur: lama }],
    arus: [{ x0: cx - 160, y0: cy - 100, cx: cx - 60, cy: cy - 90, x1: cx, y1: cy, alpha: 0.6, lebar: 1.3 }],
    kilau: { left: cx - 220, width: 440, y: cy + 40, xPesawat: cx, alpha: 0.8 },
    pita: [jejak(-60, 50), jejak(-30, 28), jejak(-6, 12)],
    sayapKiri: [jejak(-50, 60, 0.6), jejak(-24, 38, 0.6), jejak(-4, 22, 0.6)],
    sayapKanan: [],
    bayang: { x: cx, y: cy, sudut: 30, skala: 1.1, alt: 0.5, alpha: 1 },
    pitaAkhir: null,
    asapAkhir: null,
  }
  document.body.appendChild(lapisan)
  const landasan = bilah.querySelector<HTMLElement>('.sb-pill')
  let bingkai = 0
  let raf = 0
  const t0 = performance.now()
  const selesai = () => {
    cancelAnimationFrame(raf)
    lapisan.remove()
    hentiGladi = null
  }
  const langkah = () => {
    if (c) lukis(c, contoh, performance.now())
    if (landasan && bingkai >= 1) {
      landasan.dataset.landasan = ''
      landasan.style.setProperty('--runway-x', `${40 + bingkai * 12}px`)
    }
    if (++bingkai < 6 || performance.now() - t0 < 360) raf = requestAnimationFrame(langkah)
    else selesai()
  }
  hentiGladi = selesai
  langkah()
}
