import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownToLine,
  ClipboardPaste,
  Copy,
  FileInput,
  FileJson,
  Flag,
  Info,
  Layers,
  Loader2,
  Lock,
  Monitor,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from '@/components/ikon'
import type { NilaiFlag } from '@/api/types'
import { beriTahu, tanya } from '@/stores/cam'
import {
  adaUbahan,
  batalUbahan,
  bukaDialog,
  duplikat,
  hapusPreset,
  muatFlag,
  pakaiPreset,
  presetDari,
  salinJson,
  setKerja,
  setNilai,
  setTerapkan,
  simpanPreset,
  useFlag,
  type Flags,
} from '@/stores/fflag'
import { cn } from '@/utils/cn'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/Controls'
import { EmptyState } from '@/components/ui/Feedback'
import { Tooltip } from '@/components/ui/Tooltip'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/Dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/DropdownMenu'
import { JudulDialog } from '@/components/dialog/kecil'
import { DialogPreset } from './NavFlag'
import { GRUP, IZIN, NAMA_SAH, PER_IZIN, normalNilai, saringFlags, tampilNilai, teksNilai, uraiNilai, type FlagIzin } from './izin'

const kelasInput = 'h-8 rounded-md border border-line bg-app/40 px-2.5 text-sm text-content-primary placeholder:text-content-muted focus:border-accent/60 focus:outline-none'
const IKON_GRUP = { Rendering: Monitor, Geometry: Layers, 'User interface': Sparkles } as const

export function FlagPage() {
  const { view, status, galat, pilih, kerja, ganti, sibuk } = useFlag()
  const [saring, setSaring] = useState<'semua' | 'set'>('semua')
  const [tempel, setTempel] = useState<string | null>(null)
  const [tutupLaporan, setTutupLaporan] = useState(0)
  const gulir = useRef<HTMLDivElement>(null)

  useEffect(() => { void muatFlag() }, [])
  useEffect(() => { gulir.current?.scrollTo({ top: 0 }) }, [ganti])

  if (status === 'memuat' || !view) {
    return (
      <div className="p-6">
        {status === 'galat' ? (
          <EmptyState icon={AlertTriangle} title="Couldn’t load Fast Flags" description={galat} action={<Button size="sm" variant="secondary" onClick={() => void muatFlag()}>Retry</Button>} compact />
        ) : (
          <EmptyState icon={Loader2} title="Loading Fast Flags…" compact />
        )}
      </div>
    )
  }

  const p = presetDari(view, pilih)
  if (!p) return null
  const ubah = adaUbahan({ view, pilih, kerja })
  const dipakai = presetDari(view, view.dipakai)
  const asing = Object.keys(kerja).filter((k) => !PER_IZIN[k])
  const dariBerkas = saringFlags(Object.fromEntries(Object.entries(view.di_berkas).filter(([k]) => !(k in kerja)))).flags
  const jumlah = Object.keys(kerja).length
  const laporan = view.ditolak && view.ditolak.nama.length && pilih === view.dipakai && view.terapkan && tutupLaporan !== view.ditolak.waktu ? view.ditolak : null

  const imporBerkas = () => {
    const n = Object.keys(dariBerkas).length
    if (!n) return beriTahu('The client’s file has no other flags to import.')
    setKerja({ ...kerja, ...dariBerkas })
    beriTahu(`Imported ${n} flag${n === 1 ? '' : 's'} from the client’s file. Save to keep them.`)
  }
  const imporTempel = () => {
    let obj: unknown
    try {
      obj = JSON.parse(tempel || '')
    } catch (e) {
      return beriTahu(`That is not valid JSON: ${(e as Error).message}`, 'salah')
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return beriTahu('Paste a JSON object, like {"FFlagExample": "True"}.', 'salah')
    const namaBuruk = Object.keys(obj).filter((k) => !NAMA_SAH.test(k))
    if (namaBuruk.length) return beriTahu(`Not a valid flag name: ${namaBuruk.slice(0, 3).join(', ')}`, 'salah')
    const { flags, buruk } = saringFlags(obj as Record<string, unknown>)
    if (buruk.length) return beriTahu(`Not a valid flag value (use text, a number or true/false): ${buruk.slice(0, 3).join(', ')}`, 'salah')
    const n = Object.keys(flags).length
    if (!n) return beriTahu('The JSON object has no flags.', 'salah')
    setKerja({ ...kerja, ...flags })
    setTempel(null)
    beriTahu(`Added ${n} flag${n === 1 ? '' : 's'}. Save to keep them.`)
  }
  const keRendah = () => {
    const b = { ...kerja }
    for (const f of IZIN) if (f.r !== null) b[f.k] = f.r
    setKerja(b)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={gulir} className="min-h-0 flex-1 overflow-y-auto">
        <div key={ganti} data-editor-flag className={cn('max-w-[57rem] px-9 pb-12 pt-7', ganti > 0 && 'animate-halaman')}>
          <div className="flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-2.5 text-xl font-semibold tracking-[-0.015em] text-content-primary">
                {p.bawaan ? <Lock className="h-[18px] w-[18px] shrink-0 text-content-muted" aria-label="Built in" /> : null}
                <span className="truncate" translate={p.bawaan ? undefined : 'no'}>{p.nama}</span>
                {ubah ? <span className="rounded bg-info/10 px-1.5 text-xs font-medium leading-5 text-info">Unsaved</span> : null}
              </h2>
              <p className="mt-0.5 text-sm text-content-muted">
                {p.id === 'rendah' ? 'The lowest graphics Roblox allows from this file. Built in: save a copy to change it.' : p.id === 'asli' ? 'No flags: Roblox uses its own settings. Built in: save a copy to change it.' : 'Saved preset. Changes are written at the next launch.'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
              {ubah ? <Button size="md" variant="ghost" onClick={batalUbahan}><RotateCcw className="h-4 w-4" />Revert</Button> : null}
              {ubah && !p.bawaan ? <Button size="md" variant="primary" disabled={sibuk} onClick={() => void simpanPreset()}><Save className="h-4 w-4" />Save</Button> : null}
              {ubah && p.bawaan ? <Button size="md" variant="primary" disabled={sibuk} onClick={() => bukaDialog({ jenis: 'salin' })}><Save className="h-4 w-4" />Save as preset…</Button> : null}
              <DropdownMenu>
                <Tooltip side="bottom" content="More">
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="secondary" aria-label="More preset actions"><MoreHorizontal className="h-4 w-4" /></Button>
                  </DropdownMenuTrigger>
                </Tooltip>
                <DropdownMenuContent align="end" className="w-[14rem]">
                  <DropdownMenuItem icon={<ArrowDownToLine className="h-3.5 w-3.5" />} onSelect={keRendah}>Set all to lowest</DropdownMenuItem>
                  <DropdownMenuItem icon={<RotateCcw className="h-3.5 w-3.5" />} onSelect={() => setKerja({})}>Set all to Default</DropdownMenuItem>
                  {!ubah || !p.bawaan ? <DropdownMenuItem icon={<Save className="h-3.5 w-3.5" />} onSelect={() => bukaDialog({ jenis: 'salin' })}>Save as preset…</DropdownMenuItem> : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem icon={<FileInput className="h-3.5 w-3.5" />} onSelect={imporBerkas}>Import from client</DropdownMenuItem>
                  <DropdownMenuItem icon={<ClipboardPaste className="h-3.5 w-3.5" />} onSelect={() => setTempel('')}>Paste JSON…</DropdownMenuItem>
                  <DropdownMenuItem icon={<FileJson className="h-3.5 w-3.5" />} onSelect={() => void salinJson(kerja)}>Copy as JSON</DropdownMenuItem>
                  {!p.bawaan ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem icon={<Pencil className="h-3.5 w-3.5" />} onSelect={() => bukaDialog({ jenis: 'ganti', id: p.id })}>Rename…</DropdownMenuItem>
                      <DropdownMenuItem icon={<Copy className="h-3.5 w-3.5" />} onSelect={() => void duplikat(p.id)}>Duplicate</DropdownMenuItem>
                      <DropdownMenuItem variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onSelect={() => void hapusPreset(p.id)}>Delete</DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <div className="mt-3.5 flex items-center gap-2.5" data-status-flag>
            {pilih === view.dipakai && view.terapkan ? (
              <>
                <span className="inline-flex h-[26px] items-center gap-2 rounded-full bg-success/10 px-2.5 text-sm font-medium text-success"><span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />In use for launches</span>
                <Button size="sm" variant="quiet" disabled={sibuk} onClick={() => void setTerapkan(false)}>Turn off Fast Flags</Button>
              </>
            ) : pilih === view.dipakai ? (
              <>
                <span className="inline-flex h-[26px] items-center gap-2 rounded-full bg-surface-3 px-2.5 text-sm font-medium text-content-secondary"><span className="h-1.5 w-1.5 rounded-full ring-[1.5px] ring-inset ring-content-muted" aria-hidden />Selected · Fast Flags are off</span>
                <Button size="sm" variant="secondary" disabled={sibuk} onClick={() => void setTerapkan(true)}>Turn on</Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="secondary" disabled={sibuk} onClick={() => void pakaiPreset(p.id)}><Flag className="h-3.5 w-3.5" />Use for launches</Button>
                <span className="text-sm text-content-muted">
                  {view.terapkan ? 'Launches use ' : 'Selected for launches: '}
                  <span translate={dipakai?.bawaan ? undefined : 'no'}>{dipakai?.nama}</span>
                  {view.terapkan ? '.' : ' (Fast Flags are off).'}
                </span>
              </>
            )}
          </div>

          {!view.terapkan ? (
            <Pesan ikon={<Info className="h-4 w-4 text-info" />}>
              <b className="font-semibold text-content-primary">Fast Flags are off.</b> CAM writes no flags at launch and removed the ones it wrote, so Roblox uses its own settings. Light graphics (Settings › Behavior) still adds its flags when it’s on.
            </Pesan>
          ) : null}
          {laporan ? (
            <Pesan nada="warn" ikon={<AlertTriangle className="h-4 w-4 text-warning" />} tutup={() => setTutupLaporan(laporan.waktu)}>
              <b className="font-semibold text-content-primary">Roblox ignored {laporan.nama.length} flag{laporan.nama.length === 1 ? '' : 's'} at the last launch</b> ({new Date(laporan.waktu * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}):{' '}
              <span className="font-mono text-xs text-content-primary" translate="no">{laporan.nama.join(', ')}</span>. They aren’t on its allow-list, so they had no effect.
            </Pesan>
          ) : null}
          {pilih === 'rendah' && view.terapkan ? (
            <Pesan ikon={<Info className="h-4 w-4 text-info" />}>
              <b className="font-semibold text-content-primary">As low as Roblox allows.</b> Roblox reads only 18 flags from this file and ignores the rest, so nothing here can go lower.
            </Pesan>
          ) : null}

          <div className="mt-6 flex items-center gap-3 border-b border-line-subtle pb-3.5">
            <SegmentedControl
              ariaLabel="Show"
              value={saring}
              onValueChange={setSaring}
              options={[{ value: 'semua', label: 'All allowed flags' }, { value: 'set', label: 'Set in this preset' }]}
            />
            <span className="ml-auto text-xs text-content-muted">
              {jumlah} flag{jumlah === 1 ? '' : 's'} set{asing.length ? `, ${asing.length} ignored by Roblox` : ''} · 18 allowed
            </span>
          </div>

          {GRUP.map(({ g, ket }) => {
            const semua = IZIN.filter((f) => f.g === g)
            const isi = semua.filter((f) => saring === 'semua' || f.k in kerja)
            if (!isi.length) return null
            const set = semua.filter((f) => f.k in kerja).length
            const Ikon = IKON_GRUP[g]
            return (
              <section key={g} className="mt-8" aria-label={g} data-grup-flag={g}>
                <JudulGrup ikon={<Ikon className="h-4 w-4" />} judul={g} jumlah={set ? `${set} of ${semua.length} set` : `${semua.length} flag${semua.length === 1 ? '' : 's'}`} ket={ket} />
                <div className="rounded-[10px] border border-line-subtle bg-surface-1/55">
                  {isi.map((f, i) => <BarisFlag key={f.k} f={f} v={kerja[f.k]} awal={p.flags[f.k]} rendahPreset={pilih === 'rendah'} garis={i > 0} />)}
                </div>
              </section>
            )
          })}
          {saring === 'set' && !jumlah ? <div className="mt-6 rounded-[10px] border border-line-subtle p-7 text-center text-sm text-content-muted">No flags set: Roblox uses its own settings.</div> : null}

          {asing.length ? (
            <section className="mt-8" aria-label="Not on Roblox’s allow-list" data-grup-flag="asing">
              <JudulGrup nada="warn" ikon={<AlertTriangle className="h-4 w-4" />} judul="Not on Roblox’s allow-list" jumlah={String(asing.length)} ket="Roblox ignores these at launch, so they can’t go lower than Lowest allowed." />
              <div className="rounded-[10px] border border-warning/25 bg-surface-1/55">
                {asing.map((k, i) => (
                  <div key={k} className={cn('flex items-center gap-6 py-3.5 pl-[18px] pr-4', i && 'border-t border-line-subtle')}>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2"><span className="truncate font-mono text-xs text-content-primary" translate="no" title={k}>{k}</span>{kerja[k] !== p.flags[k] ? <TitikUbah /> : null}</div>
                      <p className="mt-0.5 text-xs text-content-muted">Ignored by Roblox.</p>
                    </div>
                    <input className={cn(kelasInput, 'w-40 font-mono text-xs')} value={teksNilai(kerja[k])} onChange={(e) => setNilai(k, uraiNilai(k, e.target.value))} aria-label={`Value of ${k}`} spellCheck={false} translate="no" />
                    <Tooltip side="top" content="Remove">
                      <button type="button" aria-label={`Remove ${k}`} onClick={() => setNilai(k, undefined)} className="flex h-7 w-7 items-center justify-center rounded-md text-content-muted transition-colors hover:bg-surface-3 hover:text-content-primary"><X className="h-3.5 w-3.5" /></button>
                    </Tooltip>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <TambahFlag kerja={kerja} />

          <div className="mt-7 flex flex-col gap-1.5 border-t border-line-subtle pt-4 text-sm leading-relaxed text-content-muted">
            <p>Values on <b className="font-medium text-content-secondary">Default</b> aren’t written, so Roblox uses its own. <span className="text-success">Lowest</span> marks the lowest value Roblox allows. Flags from other tools in the client’s file are left alone.</p>
            <p>Written to <span className="select-text break-all font-mono text-xs" translate={view.berkas ? 'no' : undefined}>{view.berkas || 'no Roblox client found'}</span></p>
          </div>
        </div>
      </div>

      <DialogPreset />
      <Dialog open={tempel !== null} onOpenChange={(o) => { if (!o) setTempel(null) }}>
        <DialogContent size="md">
          <JudulDialog ikon={<ClipboardPaste className="h-4 w-4" />} judul="Paste flags as JSON" />
          <DialogBody className="space-y-2">
            <textarea value={tempel || ''} onChange={(e) => setTempel(e.target.value)} spellCheck={false} placeholder={'{\n  "FFlagExample": "True",\n  "DFIntExample": 10\n}'} className="h-48 w-full resize-none rounded-md border border-line bg-app/40 px-2.5 py-1.5 font-mono text-xs leading-5 text-content-primary placeholder:text-content-muted focus:border-accent/60 focus:outline-none" />
            <p className="text-sm text-content-muted">Flags with the same name replace the ones in this preset. Nothing is written until you save.</p>
          </DialogBody>
          <DialogFooter>
            <Button size="md" variant="ghost" onClick={() => setTempel(null)}>Cancel</Button>
            <Button size="md" variant="primary" onClick={imporTempel} disabled={!tempel?.trim()}>Add flags</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Pesan({ ikon, nada, tutup, children }: { ikon: React.ReactNode; nada?: 'warn'; tutup?: () => void; children: React.ReactNode }) {
  return (
    <div className={cn('mt-4 flex gap-2.5 rounded-lg border px-3 py-2.5 text-sm leading-[19px] text-content-secondary', nada === 'warn' ? 'border-warning/35 bg-warning/[0.06]' : 'border-line-subtle bg-surface-1')}>
      <span className="mt-0.5 shrink-0">{ikon}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {tutup ? (
        <button type="button" aria-label="Dismiss" onClick={tutup} className="-mr-1 -mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-content-muted hover:bg-surface-3 hover:text-content-primary"><X className="h-3.5 w-3.5" /></button>
      ) : null}
    </div>
  )
}

function JudulGrup({ ikon, judul, jumlah, ket, nada }: { ikon: React.ReactNode; judul: string; jumlah: string; ket: string; nada?: 'warn' }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border', nada === 'warn' ? 'border-warning/25 bg-warning/[0.08] text-warning' : 'border-line-subtle bg-surface-2 text-content-secondary')}>{ikon}</span>
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-[14.5px] font-semibold tracking-[-0.01em] text-content-primary">{judul}<span className="text-xs font-medium text-content-muted">{jumlah}</span></h3>
        <p className="text-sm leading-[18px] text-content-muted">{ket}</p>
      </div>
    </div>
  )
}

const TitikUbah = () => <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-info" title="Changed, not saved" aria-label="Changed, not saved" />

function BarisFlag({ f, v: mentah, awal: awalMentah, rendahPreset, garis }: { f: FlagIzin; v: NilaiFlag | undefined; awal: NilaiFlag | undefined; rendahPreset: boolean; garis: boolean }) {
  const v = normalNilai(f, mentah)
  const awal = normalNilai(f, awalMentah)
  const cocok = f.r !== null && v === f.r
  const salah = f.j === 'int' && typeof v === 'number' && (v < (f.min ?? -Infinity) || v > (f.max ?? Infinity))
  return (
    <div className={cn('flex min-h-16 items-center gap-6 py-3.5 pl-[18px] pr-4', garis && 'border-t border-line-subtle')} data-baris-flag={f.k}>
      <div className="min-w-0 flex-1">
        <div className={cn('flex items-center gap-2', v === undefined ? 'text-content-secondary' : 'font-medium text-content-primary')}>
          {f.n}
          {cocok && !rendahPreset ? <span className="rounded bg-success/10 px-1.5 text-xs font-medium leading-[18px] text-success">Lowest</span> : null}
          {v !== awal ? <TitikUbah /> : null}
        </div>
        <div className="mt-0.5 truncate font-mono text-xs text-content-muted" title={f.k}>
          <span translate="no">{f.k}</span>
          {f.j === 'int' ? <span className="font-sans"> · {f.min}–{f.max}</span> : null}
        </div>
        {salah ? (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-warning"><AlertTriangle className="h-3 w-3 shrink-0" /><span>Outside {f.min}–{f.max}. Roblox may treat it as unset.</span></p>
        ) : f.d ? (
          <p className="mt-0.5 text-xs text-content-muted">{f.d}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {f.j === 'int' ? <InputAngka f={f} v={v} salah={salah} /> : (
          <SegmentedControl
            size="sm"
            ariaLabel={f.n}
            value={v === undefined ? '' : String(v)}
            onValueChange={(x) => setNilai(f.k, x === '' ? undefined : f.j === 'bool' ? x === 'true' : Number(x))}
            options={[{ value: '', label: 'Default' }, ...(f.j === 'bool' ? [{ value: 'true', label: 'On' }, { value: 'false', label: 'Off' }] : (f.o ?? []).map(([x, l]) => ({ value: String(x), label: l })))]}
          />
        )}
        {f.r === null ? <span className="h-7 w-7" aria-hidden /> : (
          <Tooltip side="top" content={`Set to lowest (${tampilNilai(f, f.r)})`}>
            <button
              type="button"
              aria-label={`Set ${f.n} to lowest`}
              disabled={cocok}
              onClick={() => setNilai(f.k, f.r as NilaiFlag)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-content-muted transition-colors hover:bg-surface-3 hover:text-content-primary disabled:pointer-events-none disabled:opacity-25"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  )
}

function InputAngka({ f, v, salah }: { f: FlagIzin; v: NilaiFlag | undefined; salah: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  const [teks, setTeks] = useState(v === undefined ? '' : String(v))
  useEffect(() => {
    if (document.activeElement !== ref.current) setTeks(v === undefined ? '' : String(v))
  }, [v])
  return (
    <input
      ref={ref}
      type="number"
      min={f.min}
      max={f.max}
      step={1}
      value={teks}
      placeholder="Default"
      aria-label={f.n}
      onChange={(e) => {
        const t = e.target.value.trim()
        setTeks(e.target.value)
        if (t === '') {
          if (!e.target.validity.badInput) setNilai(f.k, undefined)
        } else if (/^-?\d+$/.test(t)) setNilai(f.k, Number(t))
      }}
      onBlur={() => setTeks(v === undefined ? '' : String(v))}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      className={cn(kelasInput, 'w-32', salah && 'border-warning/70')}
    />
  )
}

function TambahFlag({ kerja }: { kerja: Flags }) {
  const [nama, setNama] = useState('')
  const [nilai, setNilaiTeks] = useState('')
  const tambah = async () => {
    const n = nama.trim()
    if (!NAMA_SAH.test(n)) return beriTahu(`"${n}" is not a valid flag name. Use letters, digits and _ only.`, 'salah')
    const izin = PER_IZIN[n]
    if (izin) {
      setNilai(n, nilai.trim() === '' ? (izin.r ?? (izin.j === 'bool' ? true : izin.min ?? 0)) : uraiNilai(n, nilai))
      beriTahu(`${izin.n} is on the allow-list: set it in its group.`)
    } else {
      const ok = n in kerja || (await tanya({
        judul: 'Roblox will ignore this flag',
        pesan: `${n} isn’t on Roblox’s allow-list. Roblox skips it when the client starts, so it can’t make graphics lower than Lowest allowed. You can still add it, for example if Roblox allows it again later.`,
        labelYa: 'Add anyway',
      }))
      if (!ok) return
      setNilai(n, nilai.trim() === '' ? true : uraiNilai(n, nilai))
    }
    setNama('')
    setNilaiTeks('')
  }
  return (
    <section className="mt-8" aria-label="Add a flag">
      <JudulGrup ikon={<Plus className="h-4 w-4" />} judul="Add a flag" jumlah="" ket="Any flag name. Flags outside the allow-list are kept, but Roblox ignores them." />
      <div className="flex items-center gap-2.5 rounded-[10px] border border-line-subtle bg-surface-1/55 py-3.5 pl-[18px] pr-4">
        <input className={cn(kelasInput, 'min-w-0 flex-1 font-mono text-xs placeholder:font-sans placeholder:text-sm')} list="izin-flag" value={nama} onChange={(e) => setNama(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void tambah() }} placeholder="Flag name, e.g. FFlagDebugGraphicsPreferD3D11" aria-label="New flag name" spellCheck={false} />
        <input className={cn(kelasInput, 'w-40 font-mono text-xs placeholder:font-sans placeholder:text-sm')} value={nilai} onChange={(e) => setNilaiTeks(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void tambah() }} placeholder="Value" aria-label="New flag value" spellCheck={false} />
        <Button size="md" variant="secondary" onClick={() => void tambah()} disabled={!nama.trim()}><Plus className="h-3.5 w-3.5" />Add</Button>
        <datalist id="izin-flag">{IZIN.map((f) => <option key={f.k} value={f.k}>{f.n}</option>)}</datalist>
      </div>
    </section>
  )
}
