use std::collections::BTreeMap;
use std::path::PathBuf;

pub const HARI_SIMPAN: i64 = 45;
pub const MAKS_BYTE: usize = 1024 * 1024;
const HARI: i64 = 86_400;

fn berkas() -> Option<PathBuf> {
    dirs::data_dir().map(|d| d.join("RobloxAccountManager").join("jurnal.log"))
}

fn kini() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

pub fn baris(detik: i64, jenis: &str, pesan: &str, nama: &[String]) -> String {
    let aman = crate::diagnosa::samarkan_pemain(&crate::diagnosa::samarkan_nama(&crate::saring::samarkan_kode(&crate::store::samarkan_cookie(pesan)), nama));
    let bersih: String = aman.replace(['\n', '\r', '\t'], " ").chars().take(600).collect();
    format!("{detik}\t{jenis}\t{}\n", bersih.trim())
}

pub fn pangkas(isi: &str, kini: i64) -> String {
    let batas = kini - HARI_SIMPAN * HARI;
    let baru: Vec<&str> = isi.lines().filter(|l| l.split('\t').next().and_then(|t| t.parse::<i64>().ok()).is_some_and(|t| t >= batas)).collect();
    let mut total = 0usize;
    let mut simpan: Vec<&str> = Vec::new();
    for l in baru.iter().rev() {
        total += l.len() + 1;
        if total > MAKS_BYTE / 2 {
            break;
        }
        simpan.push(l);
    }
    simpan.reverse();
    let mut s = simpan.join("\n");
    if !s.is_empty() {
        s.push('\n');
    }
    s
}

pub fn tulis(jenis: &str, pesan: &str, nama: &[String]) {
    let Some(p) = berkas() else { return };
    let _ = std::fs::create_dir_all(p.parent().unwrap_or(&p));
    let t = kini();
    let terlalu_besar = match std::fs::metadata(&p) {
        Ok(m) => m.len() as usize > MAKS_BYTE,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => false,
        Err(_) => return,
    };
    if terlalu_besar {
        let Ok(isi) = std::fs::read_to_string(&p) else { return };
        if crate::cadangan::tulis(&p, pangkas(&isi, t).as_bytes()).is_err() {
            return;
        }
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&p) {
        use std::io::Write;
        let _ = f.write_all(baris(t, jenis, pesan, nama).as_bytes());
    }
}

#[tauri::command]
pub fn catat_jurnal(state: tauri::State<crate::AppState>, pesan: String) {
    let nama = crate::diagnosa::nama_akun(&state.store.lock().unwrap_or_else(|e| e.into_inner()).accounts);
    tulis("error", &pesan, &nama);
}

pub fn ringkas(isi: &str, kini: i64, hari: i64, maks: usize, aman: impl Fn(&str) -> String) -> String {
    let batas = kini - hari * HARI;
    let mut grup: BTreeMap<(String, String), (usize, i64, i64)> = BTreeMap::new();
    let mut hari_ada: std::collections::BTreeSet<i64> = Default::default();
    let mut n = 0usize;
    for l in isi.lines() {
        let mut b = l.splitn(3, '\t');
        let (Some(t), Some(jenis), Some(pesan)) = (b.next().and_then(|t| t.parse::<i64>().ok()), b.next(), b.next()) else { continue };
        if t < batas || t > kini + HARI {
            continue;
        }
        n += 1;
        hari_ada.insert(t / HARI);
        let e = grup.entry((jenis.to_string(), aman(pesan))).or_insert((0, t, t));
        e.0 += 1;
        e.1 = e.1.min(t);
        e.2 = e.2.max(t);
    }
    if n == 0 {
        return "(none)".into();
    }
    let mut v: Vec<_> = grup.into_iter().collect();
    v.sort_by_key(|(_, (_, _, akhir))| std::cmp::Reverse(*akhir));
    let tgl = |t: i64| crate::diagnosa::iso_utc(t).chars().take(16).collect::<String>();
    let mut s = format!("{n} messages on {} days, {} different; newest first, the same message grouped:\n", hari_ada.len(), v.len());
    for ((jenis, pesan), (jumlah, awal, akhir)) in v.iter().take(maks) {
        let kapan = if jumlah > &1 { format!("{} … {} (x{jumlah})", tgl(*awal), tgl(*akhir)) } else { tgl(*akhir) };
        s.push_str(&format!("{kapan} [{jenis}] {pesan}\n"));
    }
    if v.len() > maks {
        s.push_str(&format!("… and {} more different messages\n", v.len() - maks));
    }
    s
}

pub fn baca() -> String {
    berkas().and_then(|p| std::fs::read_to_string(p).ok()).unwrap_or_default()
}

pub fn dari_crash_log(isi: &str) -> String {
    isi.lines()
        .filter_map(|l| {
            let l = l.strip_prefix('[')?;
            let (t, sisa) = l.split_once(']')?;
            let t: i64 = t.parse().ok()?;
            let sisa = sisa.trim_start();
            let jenis = if sisa.contains("panic") { "panic" } else { "note" };
            Some(format!("{t}\t{jenis}\t{sisa}"))
        })
        .collect::<Vec<_>>()
        .join("\n")
}
