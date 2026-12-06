import { useEffect, useState } from 'react'
import { Check, ChevronDown, Copy, FileJson, Flag, Lock, MoreHorizontal, Pencil, Plus, Save, Trash2 } from '@/components/ikon'
import type { PresetFlag } from '@/api/types'
import {
  bukaDialog,
  bukaPreset,
  bukaPresetBaru,
  duplikat,
  gantiNama,
  hapusPreset,
  muatFlag,
  namaSalinan,
  pakaiPreset,
  presetBaru,
  presetDari,
  salinJson,
  setTerapkan,
  useFlag,
} from '@/stores/fflag'
import { cn } from '@/utils/cn'
import { Button } from '@/components/ui/Button'
import { Checkbox, Switch } from '@/components/ui/Controls'
import { Tooltip } from '@/components/ui/Tooltip'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/Dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/DropdownMenu'
import { JudulDialog, kelasInput } from '@/components/dialog/kecil'
import { IZIN } from './izin'
import { GERAK } from '@/components/shell/ItemMenu'
import { LEBAR_DETAIL } from '@/components/shell/navigasi'

function TandaPakai({ p }: { p: PresetFlag }) {
  const v = useFlag((s) => s.view)
  if (!v || v.dipakai !== p.id) return null
  return v.terapkan ? (
    <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-success" title="In use for launches" aria-label="In use for launches" />
  ) : (
    <span className="h-[7px] w-[7px] shrink-0 rounded-full ring-[1.5px] ring-inset ring-content-muted" title="Selected, Fast Flags are off" aria-label="Selected, Fast Flags are off" />
  )
}

const IkonPreset = ({ p, className }: { p: PresetFlag; className?: string }) => (p.bawaan ? <Lock className={className} /> : <Flag className={className} />)

export function NavFlag({ lipat = false }: { lipat?: boolean }) {
  const view = useFlag((s) => s.view)
  const pilih = useFlag((s) => s.pilih)
  const sibuk = useFlag((s) => s.sibuk)
  useEffect(() => { if (!useFlag.getState().view) void muatFlag() }, [])
  if (!view) return null
  const dipakai = presetDari(view, view.dipakai)
  const bawaan = view.preset.filter((p) => p.bawaan)
  const simpan = view.preset.filter((p) => !p.bawaan)
  return (
    <div className={cn('flex shrink-0 flex-col gap-4 transition-opacity', GERAK, lipat ? 'opacity-0' : 'opacity-100')} style={{ width: LEBAR_DETAIL - 24 }} data-nav-flag>
      <div className="rounded-[10px] border border-line-subtle bg-surface-1 p-3">
        <div className="flex items-center gap-2.5">
          <span className="flex-1 text-sm font-medium text-content-primary">Apply at launch</span>
          <Switch checked={view.terapkan} disabled={sibuk} onCheckedChange={(v) => void setTerapkan(v)} aria-label="Apply Fast Flags at launch" />
        </div>
        <p className="mt-1.5 text-xs leading-[18px] text-content-muted">
          {view.terapkan ? (
            <><span className="text-success" aria-hidden>● </span><span translate={dipakai?.bawaan ? undefined : 'no'}>{dipakai?.nama}</span> is written before each launch.</>
          ) : 'Off. CAM writes no flags and removed the ones it wrote, so Roblox uses its own settings.'}
        </p>
      </div>
      <div>
        <div className="flex h-7 items-center pl-1.5 pr-1 text-xs font-medium text-content-muted">
          <span className="flex-1">Presets</span>
          <Tooltip side="right" content="New preset">
            <button type="button" aria-label="New preset" onClick={() => void bukaPresetBaru()} className="flex h-7 w-7 items-center justify-center rounded-md text-content-muted transition-colors hover:bg-surface-2 hover:text-content-primary"><Plus className="h-3.5 w-3.5" /></button>
          </Tooltip>
        </div>
        <nav aria-label="Presets" className="flex flex-col gap-0.5">
          <p className="px-3 pb-1 pt-0.5 text-[11.5px] text-content-muted">Built in</p>
          {bawaan.map((p) => <ItemPreset key={p.id} p={p} aktif={p.id === pilih} />)}
          <p className="px-3 pb-1 pt-2 text-[11.5px] text-content-muted">Saved</p>
          {simpan.length ? simpan.map((p) => <ItemPreset key={p.id} p={p} aktif={p.id === pilih} />) : <p className="px-3 text-[11.5px] text-content-muted">None yet</p>}
        </nav>
      </div>
    </div>
  )
}

function ItemPreset({ p, aktif }: { p: PresetFlag; aktif: boolean }) {
  const view = useFlag((s) => s.view)
  const [buka, setBuka] = useState(false)
  const dipakaiNyala = view?.dipakai === p.id && view.terapkan
  return (
    <div className="group relative" data-preset={p.id}>
      <button
        type="button"
        aria-current={aktif ? 'true' : undefined}
        onClick={() => void bukaPreset(p.id)}
        className={cn(
          'flex h-10 w-full items-center gap-3 rounded-lg pl-3 pr-10 text-left text-sm transition-colors duration-150',
          aktif ? 'bg-surface-3 text-content-primary' : 'text-content-secondary hover:bg-surface-2 hover:text-content-primary',
        )}
      >
        <IkonPreset p={p} className={cn('h-4 w-4 shrink-0', aktif ? 'text-content-primary' : 'text-content-muted')} />
        <span className="min-w-0 flex-1 truncate" translate={p.bawaan ? undefined : 'no'}>{p.nama}</span>
      </button>
      <span className={cn('pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 transition-opacity', buka ? 'opacity-0' : 'group-hover:opacity-0 group-focus-within:opacity-0')}><TandaPakai p={p} /></span>
      <DropdownMenu open={buka} onOpenChange={setBuka}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`More for ${p.nama}`}
            className={cn('absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-content-muted transition-opacity hover:bg-line hover:text-content-primary focus-visible:opacity-100', buka ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[13rem]">
          {!dipakaiNyala ? <DropdownMenuItem icon={<Check className="h-3.5 w-3.5" />} onSelect={() => void pakaiPreset(p.id)}>{view?.dipakai === p.id ? 'Turn on for launches' : 'Use for launches'}</DropdownMenuItem> : null}
          {!p.bawaan ? <DropdownMenuItem icon={<Pencil className="h-3.5 w-3.5" />} onSelect={() => bukaDialog({ jenis: 'ganti', id: p.id })}>Rename…</DropdownMenuItem> : null}
          <DropdownMenuItem icon={<Copy className="h-3.5 w-3.5" />} onSelect={() => void duplikat(p.id)}>Duplicate</DropdownMenuItem>
          <DropdownMenuItem icon={<FileJson className="h-3.5 w-3.5" />} onSelect={() => void salinJson(p.flags)}>Copy as JSON</DropdownMenuItem>
          {!p.bawaan ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onSelect={() => void hapusPreset(p.id)}>Delete</DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export function StripFlag() {
  const view = useFlag((s) => s.view)
  const pilih = useFlag((s) => s.pilih)
  const sibuk = useFlag((s) => s.sibuk)
  useEffect(() => { if (!useFlag.getState().view) void muatFlag() }, [])
  const p = presetDari(view, pilih)
  if (!view || !p) return <span className="flex-1" />
  const baris = (x: PresetFlag) => (
    <DropdownMenuItem key={x.id} data-pilih-preset={x.id} icon={x.id === pilih ? <Check className="h-3.5 w-3.5" /> : <span className="h-3.5 w-3.5" />} onSelect={() => void bukaPreset(x.id)}>
      <span className="flex items-center gap-2"><span className="truncate" translate={x.bawaan ? undefined : 'no'}>{x.nama}</span><TandaPakai p={x} /></span>
    </DropdownMenuItem>
  )
  return (
    <>
      <span className="mx-1.5 h-5 w-px shrink-0 bg-line" aria-hidden />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" data-pemilih-preset aria-label={`Preset: ${p.nama}`} className="flex h-[30px] min-w-0 items-center gap-2 self-center rounded-[7px] border border-line pl-2.5 pr-2 text-sm text-content-primary transition-colors hover:border-line-strong hover:bg-surface-1 data-[state=open]:border-line-strong data-[state=open]:bg-surface-1">
            <IkonPreset p={p} className="h-3.5 w-3.5 shrink-0 text-content-muted" />
            <span className="max-w-[14rem] truncate" translate={p.bawaan ? undefined : 'no'}>{p.nama}</span>
            <TandaPakai p={p} />
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-content-muted" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[15rem]">
          <DropdownMenuLabel>Built in</DropdownMenuLabel>
          {view.preset.filter((x) => x.bawaan).map(baris)}
          <DropdownMenuLabel>Saved</DropdownMenuLabel>
          {view.preset.filter((x) => !x.bawaan).map(baris)}
          <DropdownMenuSeparator />
          <DropdownMenuItem icon={<Plus className="h-3.5 w-3.5" />} onSelect={() => void bukaPresetBaru()}>New preset…</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <span className="flex-1" />
      <label className="flex shrink-0 cursor-pointer items-center gap-2.5 self-center whitespace-nowrap text-sm text-content-secondary">
        Apply at launch
        <Switch checked={view.terapkan} disabled={sibuk} onCheckedChange={(v) => void setTerapkan(v)} aria-label="Apply Fast Flags at launch" />
      </label>
    </>
  )
}

export function DialogPreset() {
  const dialog = useFlag((s) => s.dialog)
  const view = useFlag((s) => s.view)
  const pilih = useFlag((s) => s.pilih)
  const kerja = useFlag((s) => s.kerja)
  const sibuk = useFlag((s) => s.sibuk)
  const [nama, setNama] = useState('')
  const [pakai, setPakai] = useState(false)
  const asal = presetDari(view, dialog?.jenis === 'ganti' ? dialog.id : pilih)

  useEffect(() => {
    if (!dialog || !asal) return
    setNama(dialog.jenis === 'baru' ? 'New preset' : dialog.jenis === 'ganti' ? asal.nama : namaSalinan(asal.nama, asal.bawaan ? ' (copy)' : ' 2'))
    setPakai(dialog.jenis === 'salin')
  }, [dialog])

  const n = Object.keys(kerja).length
  const judul = dialog?.jenis === 'baru' ? 'New preset' : dialog?.jenis === 'ganti' ? 'Rename preset' : 'Save as preset'
  const ket = dialog?.jenis === 'baru'
    ? 'Starts from the lowest values Roblox allows. Change them after saving.'
    : dialog?.jenis === 'ganti'
      ? 'Only the name changes.'
      : `Saves the ${n} flag${n === 1 ? '' : 's'} shown as a new preset.${asal?.bawaan ? ` ${asal.nama} stays as it is.` : ''}`
  const kirim = async () => {
    if (!dialog) return
    let ok: boolean
    if (dialog.jenis === 'ganti') ok = await gantiNama(dialog.id, nama)
    else if (dialog.jenis === 'baru') ok = await presetBaru(nama, Object.fromEntries(IZIN.filter((f) => f.r !== null).map((f) => [f.k, f.r as string | number | boolean])), pakai)
    else ok = await presetBaru(nama, { ...kerja }, pakai)
    if (ok) bukaDialog(null)
  }
  return (
    <Dialog open={!!dialog} onOpenChange={(o) => { if (!o) bukaDialog(null) }}>
      <DialogContent size="sm">
        <JudulDialog ikon={dialog?.jenis === 'ganti' ? <Pencil className="h-4 w-4" /> : <Save className="h-4 w-4" />} judul={judul} />
        <form onSubmit={(e) => { e.preventDefault(); void kirim() }}>
          <DialogBody className="space-y-3">
            <p className="text-sm text-content-muted">{ket}</p>
            <input className={kelasInput} value={nama} maxLength={40} onChange={(e) => setNama(e.target.value)} aria-label="Preset name" autoFocus spellCheck={false} />
            {dialog?.jenis !== 'ganti' ? (
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-content-primary">
                <Checkbox checked={pakai} onCheckedChange={(v) => setPakai(v === true)} aria-label="Use it for launches" />
                Use it for launches
              </label>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" size="md" variant="ghost" onClick={() => bukaDialog(null)}>Cancel</Button>
            <Button type="submit" size="md" variant="primary" disabled={!nama.trim() || sibuk}>{dialog?.jenis === 'ganti' ? 'Rename' : 'Save preset'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
