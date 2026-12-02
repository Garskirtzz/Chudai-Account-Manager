use md5::{Digest, Md5};
use serde::Serialize;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

const CDN: &str = "https://setup.rbxcdn.com";

const EXE: &str = "RobloxPlayerBeta.exe";

pub const INSTALLER: &str = "RobloxPlayerInstaller.exe";

pub const AWALAN_UNDUH: &str = "_cam-unduh-";

fn folder_paket(nama: &str) -> Option<&'static str> {
    Some(match nama {
        "RobloxApp.zip" | "redist.zip" | "WebView2.zip" => "",
        "shaders.zip" => "shaders/",
        "ssl.zip" => "ssl/",
        "WebView2RuntimeInstaller.zip" => "WebView2RuntimeInstaller/",
        "content-avatar.zip" => "content/avatar/",
        "content-configs.zip" => "content/configs/",
        "content-fonts.zip" => "content/fonts/",
        "content-sky.zip" => "content/sky/",
        "content-sounds.zip" => "content/sounds/",
        "content-textures2.zip" => "content/textures/",
        "content-models.zip" => "content/models/",
        "content-platform-fonts.zip" => "PlatformContent/pc/fonts/",
        "content-platform-dictionaries.zip" => "PlatformContent/pc/shared_compression_dictionaries/",
        "content-terrain.zip" => "PlatformContent/pc/terrain/",
        "content-textures3.zip" => "PlatformContent/pc/textures/",
        "extracontent-luapackages.zip" => "ExtraContent/LuaPackages/",
        "extracontent-translations.zip" => "ExtraContent/translations/",
        "extracontent-models.zip" => "ExtraContent/models/",
        "extracontent-textures.zip" => "ExtraContent/textures/",
        "extracontent-places.zip" => "ExtraContent/places/",
        _ => return None,
    })
}

const APP_SETTINGS: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<Settings>\n\t<ContentFolder>content</ContentFolder>\n\t<BaseUrl>http://www.roblox.com</BaseUrl>\n</Settings>\n";

#[derive(Clone, Debug)]
struct Paket {
    nama: String,
    md5: String,
    ukuran: u64,
}

#[derive(Serialize, Clone, Default)]
pub struct Kemajuan {
    pub aktif: bool,
    pub versi: String,
    pub tahap: String,
    pub paket_ke: usize,
    pub jumlah_paket: usize,
    pub byte_selesai: u64,
    pub byte_total: u64,
    pub galat: String,
    pub hasil: String,
    pub dilewati: Vec<String>,
    #[serde(skip)]
    pub batal: bool,
}

fn keadaan() -> &'static Mutex<Kemajuan> {
    static K: std::sync::OnceLock<Mutex<Kemajuan>> = std::sync::OnceLock::new();
    K.get_or_init(|| Mutex::new(Kemajuan::default()))
}

fn ubah(f: impl FnOnce(&mut Kemajuan)) {
    let mut k = match keadaan().lock() {
        Ok(k) => k,
        Err(e) => e.into_inner(),
    };
    f(&mut k);
}

pub fn status() -> Kemajuan {
    match keadaan().lock() {
        Ok(k) => k.clone(),
        Err(e) => e.into_inner().clone(),
    }
}

pub fn batalkan() {
    ubah(|k| k.batal = true);
}

fn dibatalkan() -> bool {
    keadaan().lock().map(|k| k.batal).unwrap_or(false)
}

pub fn folder_lama() -> PathBuf {
    let mut p = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    p.push("ChudaiAccountManager");
    p.push("Versions");
    p
}

pub fn akar_versi() -> Vec<PathBuf> {
    let mut akar: Vec<PathBuf> = crate::klien::folder_versi().into_iter().collect();
    for v in ["ProgramFiles(x86)", "ProgramFiles"] {
        if let Some(p) = std::env::var_os(v) {
            akar.push(PathBuf::from(p).join("Roblox").join("Versions"));
        }
    }
    akar
}

pub fn cari_folder(akar: &[PathBuf], hash: &str, ada: impl Fn(&Path) -> bool) -> Option<PathBuf> {
    akar.iter().map(|a| a.join(hash)).find(|d| ada(&d.join(EXE)))
}

pub fn folder_terpasang(hash: &str) -> Option<PathBuf> {
    cari_folder(&akar_versi(), hash, |p| p.exists())
}

pub fn normalkan_hash(teks: &str) -> Option<String> {
    let t = teks.trim().to_ascii_lowercase();
    let inti = t.strip_prefix("version-").unwrap_or(&t);
    (inti.len() == 16 && inti.chars().all(|c| c.is_ascii_hexdigit()))
        .then(|| format!("version-{inti}"))
}

fn klien_unduh() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| format!("could not create the HTTP client: {e}"))
}

pub async fn terbaru() -> Result<(String, String), String> {
    let v: serde_json::Value = klien_unduh()?
        .get("https://clientsettingscdn.roblox.com/v2/client-version/WindowsPlayer")
        .timeout(Duration::from_secs(20))
        .send()
        .await
        .map_err(|e| format!("could not reach Roblox: {e}"))?
        .json()
        .await
        .map_err(|e| format!("unreadable version reply: {e}"))?;
    let hash = baca_hash_live(v.get("clientVersionUpload").and_then(|x| x.as_str()).unwrap_or(""))?;
    let versi = v.get("version").and_then(|x| x.as_str()).unwrap_or("");
    *LIVE.lock().unwrap_or_else(|e| e.into_inner()) = Some((std::time::Instant::now(), hash.clone(), versi.to_string()));
    Ok((hash, versi.to_string()))
}

fn baca_hash_live(teks: &str) -> Result<String, String> {
    normalkan_hash(teks).ok_or_else(|| "Roblox did not report a current version.".to_string())
}

static LIVE: Mutex<Option<(std::time::Instant, String, String)>> = Mutex::new(None);

pub fn live_terakhir() -> Option<String> {
    LIVE.lock().unwrap_or_else(|e| e.into_inner()).as_ref().map(|(_, h, _)| h.clone())
}

pub async fn versi_live() -> Option<String> {
    versi_live_lengkap().await.map(|(h, _)| h)
}

static LIVE_GAGAL: Mutex<Option<std::time::Instant>> = Mutex::new(None);

pub async fn versi_live_lengkap() -> Option<(String, String)> {
    if let Some((t, h, v)) = LIVE.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
        if t.elapsed() < Duration::from_secs(5 * 60) {
            return Some((h.clone(), v.clone()));
        }
    }
    if LIVE_GAGAL.lock().unwrap_or_else(|e| e.into_inner()).is_some_and(|t| t.elapsed() < Duration::from_secs(60)) {
        return None;
    }
    let hasil = terbaru().await.ok();
    *LIVE_GAGAL.lock().unwrap_or_else(|e| e.into_inner()) = hasil.is_none().then(std::time::Instant::now);
    hasil
}

pub fn terpasang(hash: &str) -> bool {
    folder_terpasang(hash).is_some()
}

pub fn terpasang_lengkap(hash: &str, live: bool) -> bool {
    folder_terpasang(hash).is_some_and(|d| !live || d.join(INSTALLER).exists())
}

pub fn tahan_update(ada_klien: bool, live: Option<&str>, folder_exe: &str, ada_installer: bool) -> bool {
    ada_klien && ada_installer && live.is_some_and(|v| !v.eq_ignore_ascii_case(folder_exe))
}

pub const PESAN_TAHAN_UPDATE: &str =
    "Roblox has an update, and this Roblox version would install it as it starts, which closes every running client. Close your clients first, or launch with Automatic (the latest version).";

async fn manifest(c: &reqwest::Client, hash: &str) -> Result<Vec<Paket>, String> {
    let resp = c
        .get(format!("{CDN}/{hash}-rbxPkgManifest.txt"))
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .map_err(|e| format!("could not reach the Roblox CDN: {e}"))?;
    if resp.status().as_u16() == 404 || resp.status().as_u16() == 403 {
        return Err(format!("Roblox has no client called {hash}. Check the version hash."));
    }
    if !resp.status().is_success() {
        return Err(format!("The Roblox CDN answered HTTP {} for {hash}.", resp.status()));
    }
    let teks = resp.text().await.map_err(|e| format!("manifest unreadable: {e}"))?;

    let baris: Vec<&str> = teks.lines().map(str::trim).filter(|l| !l.is_empty()).collect();
    if baris.first() != Some(&"v0") {
        return Err("The package manifest has an unknown format.".into());
    }
    let mut hasil = Vec::new();
    for k in baris[1..].chunks(4) {
        if k.len() < 4 {
            break;
        }
        hasil.push(Paket {
            nama: k[0].to_string(),
            md5: k[1].to_ascii_lowercase(),
            ukuran: k[2].parse().unwrap_or(0),
        });
    }
    if hasil.is_empty() {
        return Err("The package manifest lists no packages.".into());
    }
    Ok(hasil)
}

pub async fn periksa(hash: &str, dengan_installer: bool) -> Result<(usize, u64), String> {
    let c = klien_unduh()?;
    let (pasang, _) = pilah(manifest(&c, hash).await?, dengan_installer);
    Ok((pasang.len(), pasang.iter().map(|x| x.ukuran).sum()))
}

fn adalah_installer(nama: &str) -> bool {
    nama.eq_ignore_ascii_case(INSTALLER)
}

fn pilah(semua: Vec<Paket>, dengan_installer: bool) -> (Vec<Paket>, Vec<String>) {
    let mut pasang = Vec::new();
    let mut tak_dikenal = Vec::new();
    for p in semua {
        if folder_paket(&p.nama).is_some() || (dengan_installer && adalah_installer(&p.nama)) {
            pasang.push(p);
        } else if p.nama.to_ascii_lowercase().ends_with(".zip") {
            tak_dikenal.push(p.nama);
        }
    }
    (pasang, tak_dikenal)
}

async fn unduh_paket(c: &reqwest::Client, hash: &str, p: &Paket, awal: u64) -> Result<Vec<u8>, String> {
    let mut galat = String::new();
    for coba in 1..=3 {
        if dibatalkan() {
            return Err("Download cancelled.".into());
        }
        match unduh_sekali(c, hash, p, awal).await {
            Ok(b) => return Ok(b),
            Err(e) => {
                galat = e;
                ubah(|k| k.byte_selesai = awal);
                if coba < 3 {
                    tokio::time::sleep(Duration::from_secs(2)).await;
                }
            }
        }
    }
    Err(format!("{}: {galat}", p.nama))
}

async fn unduh_sekali(c: &reqwest::Client, hash: &str, p: &Paket, awal: u64) -> Result<Vec<u8>, String> {
    let mut resp = c
        .get(format!("{CDN}/{hash}-{}", p.nama))
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status()));
    }
    let mut isi = Vec::with_capacity(p.ukuran as usize);
    while let Some(potong) = resp.chunk().await.map_err(|e| format!("connection dropped: {e}"))? {
        if dibatalkan() {
            return Err("Download cancelled.".into());
        }
        isi.extend_from_slice(&potong);
        let n = awal + isi.len() as u64;
        ubah(|k| k.byte_selesai = n);
    }
    if isi.len() as u64 != p.ukuran {
        return Err(format!("size mismatch ({} of {} bytes)", isi.len(), p.ukuran));
    }
    let md5 = format!("{:x}", Md5::digest(&isi));
    if md5 != p.md5 {
        return Err("checksum mismatch (MD5 differs from the manifest)".into());
    }
    Ok(isi)
}

fn jalur_aman(akar: &Path, awalan: &str, nama: &str) -> Option<PathBuf> {
    let mut p = akar.to_path_buf();
    for bagian in format!("{awalan}{nama}").replace('\\', "/").split('/') {
        if bagian.is_empty() || bagian == "." {
            continue;
        }
        if bagian == ".." || bagian.contains(':') {
            return None;
        }
        p.push(bagian);
    }
    Some(p)
}

fn ekstrak(isi: Vec<u8>, akar: &Path, awalan: &str) -> Result<(), String> {
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(isi))
        .map_err(|e| format!("not a valid zip: {e}"))?;
    for i in 0..zip.len() {
        let mut e = zip.by_index(i).map_err(|e| format!("damaged zip entry: {e}"))?;
        let Some(tujuan) = jalur_aman(akar, awalan, e.name()) else {
            return Err(format!("refused unsafe path in package: {}", e.name()));
        };
        if e.is_dir() {
            std::fs::create_dir_all(&tujuan).map_err(|x| format!("could not create a folder: {x}"))?;
            continue;
        }
        if let Some(induk) = tujuan.parent() {
            std::fs::create_dir_all(induk).map_err(|x| format!("could not create a folder: {x}"))?;
        }
        let mut buf = Vec::with_capacity(e.size() as usize);
        e.read_to_end(&mut buf).map_err(|x| format!("could not unpack {}: {x}", e.name()))?;
        std::fs::write(&tujuan, buf).map_err(|x| format!("could not write {}: {x}", tujuan.display()))?;
    }
    Ok(())
}

#[derive(Debug, PartialEq)]
pub enum Rencana {
    Penuh,
    Sudah,
    Installer,
    Ganti,
    Tolak(&'static str),
}

const PESAN_TAUTAN: &str = "That version folder is a link to another location; CAM leaves it alone.";
const PESAN_DIPAKAI: &str = "A Roblox process from that version is still running (a game or Roblox's tray process). Close it first.";

pub fn rencana(ada: bool, reparse: bool, exe: bool, installer: bool, dengan_installer: bool, dipakai: bool) -> Rencana {
    if !ada {
        return Rencana::Penuh;
    }
    if reparse {
        return Rencana::Tolak(PESAN_TAUTAN);
    }
    if exe && (installer || !dengan_installer) {
        return Rencana::Sudah;
    }
    if dipakai {
        return Rencana::Tolak(PESAN_DIPAKAI);
    }
    if exe {
        Rencana::Installer
    } else {
        Rencana::Ganti
    }
}

fn tulis_berkas(folder: &Path, nama: &str, isi: &[u8]) -> Result<(), String> {
    let sementara = folder.join(format!("{nama}.cam-unduh"));
    std::fs::write(&sementara, isi).map_err(|e| format!("could not write {nama}: {e}"))?;
    std::fs::rename(&sementara, folder.join(nama)).map_err(|e| {
        let _ = std::fs::remove_file(&sementara);
        format!("could not write {nama}: {e}")
    })
}

async fn pasang_installer(hash: &str, akhir: &Path) -> Result<(), String> {
    let c = klien_unduh()?;
    ubah(|k| k.tahap = "Reading the package manifest".into());
    let p = manifest(&c, hash)
        .await?
        .into_iter()
        .find(|p| adalah_installer(&p.nama))
        .ok_or("Roblox's package manifest lists no RobloxPlayerInstaller.exe for this version.")?;
    ubah(|k| {
        k.byte_total = p.ukuran;
        k.jumlah_paket = 1;
        k.paket_ke = 1;
        k.tahap = format!("Downloading {}", p.nama);
    });
    let isi = unduh_paket(&c, hash, &p, 0).await?;
    tulis_berkas(akhir, INSTALLER, &isi)
}

fn buang_sementara(p: &Path) -> Result<(), String> {
    if std::fs::symlink_metadata(p).is_err() {
        return Ok(());
    }
    if crate::klien::adalah_reparse(p) {
        return Err(PESAN_TAUTAN.into());
    }
    std::fs::remove_dir_all(p).map_err(|e| format!("could not clear an earlier unfinished download: {e}"))
}

fn selesaikan(sementara: &Path, akhir: &Path, induk: &Path, dengan_installer: bool) -> Result<(), String> {
    if std::fs::symlink_metadata(akhir).is_ok() {
        if crate::klien::adalah_reparse(akhir) {
            return Err(PESAN_TAUTAN.into());
        }
        if akhir.join(EXE).exists() {
            let sumber = sementara.join(INSTALLER);
            if salin_installer(dengan_installer, akhir.join(INSTALLER).exists(), sumber.exists(), || crate::launcher::proses_dalam_folder(akhir).is_empty()) {
                let isi = std::fs::read(&sumber).map_err(|e| format!("could not read {INSTALLER}: {e}"))?;
                tulis_berkas(akhir, INSTALLER, &isi)?;
            }
            let _ = buang_sementara(sementara);
            return Ok(());
        }
        crate::klien::singkirkan_rusak(akhir, induk)?;
    }
    std::fs::rename(sementara, akhir).map_err(|e| format!("could not finish the install: {e}"))
}

fn salin_installer(dengan_installer: bool, sudah_ada: bool, sumber_ada: bool, tanpa_proses: impl FnOnce() -> bool) -> bool {
    dengan_installer && !sudah_ada && sumber_ada && tanpa_proses()
}

pub async fn pasang(hash: String, dengan_installer: bool) -> Result<PathBuf, String> {
    let induk = crate::klien::folder_versi().ok_or("Windows did not report the local app data folder.")?;
    std::fs::create_dir_all(&induk).map_err(|e| format!("could not create Roblox's Versions folder: {e}"))?;
    if crate::klien::adalah_reparse(&induk) {
        return Err("Roblox's Versions folder is a link to another location; CAM doesn't install into it.".into());
    }
    let akhir = induk.join(&hash);
    let exe = akhir.join(EXE);
    let ada = std::fs::symlink_metadata(&akhir).is_ok();
    let reparse = ada && crate::klien::adalah_reparse(&akhir);
    let dipakai = ada && !reparse && !crate::launcher::proses_dalam_folder(&akhir).is_empty();
    match rencana(ada, reparse, exe.exists(), akhir.join(INSTALLER).exists(), dengan_installer, dipakai) {
        Rencana::Sudah => return Ok(exe),
        Rencana::Tolak(m) => return Err(m.into()),
        Rencana::Installer => {
            pasang_installer(&hash, &akhir).await?;
            return Ok(exe);
        }
        Rencana::Penuh | Rencana::Ganti => {}
    }
    let sementara = induk.join(format!("{AWALAN_UNDUH}{hash}"));
    buang_sementara(&sementara)?;
    std::fs::create_dir_all(&sementara).map_err(|e| format!("could not create the version folder: {e}"))?;

    let c = klien_unduh()?;
    ubah(|k| k.tahap = "Reading the package manifest".into());
    let (dipasang, tak_dikenal) = pilah(manifest(&c, &hash).await?, dengan_installer);
    if dengan_installer && !dipasang.iter().any(|p| adalah_installer(&p.nama)) {
        crate::store::catat_kejadian(&format!("Roblox's package manifest for {hash} lists no {INSTALLER}; installed without it."));
    }
    let total: u64 = dipasang.iter().map(|p| p.ukuran).sum();
    let jumlah = dipasang.len();
    ubah(|k| {
        k.byte_total = total;
        k.jumlah_paket = jumlah;
        k.dilewati = tak_dikenal;
    });

    let mut selesai = 0u64;
    for (i, p) in dipasang.iter().enumerate() {
        ubah(|k| {
            k.paket_ke = i + 1;
            k.tahap = format!("Downloading {}", p.nama);
        });
        let isi = unduh_paket(&c, &hash, p, selesai).await?;
        selesai += p.ukuran;

        if adalah_installer(&p.nama) {
            std::fs::write(sementara.join(INSTALLER), &isi).map_err(|e| format!("could not write {INSTALLER}: {e}"))?;
            continue;
        }
        ubah(|k| k.tahap = format!("Unpacking {}", p.nama));
        let akar = sementara.clone();
        let awalan = folder_paket(&p.nama).unwrap_or("").to_string();
        let nama = p.nama.clone();
        tokio::task::spawn_blocking(move || ekstrak(isi, &akar, &awalan))
            .await
            .map_err(|e| format!("{nama}: unpacking crashed: {e}"))?
            .map_err(|e| format!("{nama}: {e}"))?;
    }

    std::fs::write(sementara.join("AppSettings.xml"), APP_SETTINGS)
        .map_err(|e| format!("could not write AppSettings.xml: {e}"))?;
    if !sementara.join(EXE).exists() {
        return Err("The download finished but RobloxPlayerBeta.exe is missing.".into());
    }
    selesaikan(&sementara, &akhir, &induk, dengan_installer)?;
    Ok(exe)
}

pub fn bersihkan_sisa(hash: &str) {
    bersihkan_sisa_di(crate::klien::folder_versi().as_deref(), &folder_lama(), hash);
}

fn bersihkan_sisa_di(induk: Option<&Path>, lama: &Path, hash: &str) {
    if let Some(induk) = induk.filter(|d| !crate::klien::adalah_reparse(d)) {
        let _ = buang_sementara(&induk.join(format!("{AWALAN_UNDUH}{hash}")));
    }
    if !crate::klien::adalah_reparse(lama) {
        let _ = buang_sementara(&lama.join(format!("{hash}.partial")));
    }
}

pub fn bersihkan_semua_sisa() {
    let mut buang = Vec::new();
    {
        let k = match keadaan().lock() {
            Ok(k) => k,
            Err(e) => e.into_inner(),
        };
        if k.aktif {
            return;
        }
        if let Some(induk) = crate::klien::folder_versi().filter(|d| d.is_dir() && !crate::klien::adalah_reparse(d)) {
            for e in std::fs::read_dir(&induk).into_iter().flatten().flatten() {
                let nama = e.file_name().to_string_lossy().to_string();
                let kecil = nama.to_ascii_lowercase();
                if crate::klien::adalah_reparse(&e.path()) {
                    continue;
                }
                if kecil.starts_with(&format!("{}{AWALAN_UNDUH}", crate::klien::AWALAN_HAPUS)) {
                    buang.push(e.path());
                } else if kecil.starts_with(AWALAN_UNDUH) {
                    let tujuan = induk.join(format!("{}{nama}", crate::klien::AWALAN_HAPUS));
                    if std::fs::rename(e.path(), &tujuan).is_ok() {
                        buang.push(tujuan);
                    }
                }
            }
        }
        let lama = Some(folder_lama()).filter(|d| !crate::klien::adalah_reparse(d));
        for e in lama.and_then(|d| std::fs::read_dir(d).ok()).into_iter().flatten().flatten() {
            let nama = e.file_name().to_string_lossy().to_string();
            if !nama.ends_with(".partial") || crate::klien::adalah_reparse(&e.path()) {
                continue;
            }
            if nama.starts_with(crate::klien::AWALAN_HAPUS) {
                buang.push(e.path());
            } else {
                let tujuan = folder_lama().join(format!("{}{}", crate::klien::AWALAN_HAPUS, e.file_name().to_string_lossy()));
                if std::fs::rename(e.path(), &tujuan).is_ok() {
                    buang.push(tujuan);
                }
            }
        }
    }
    for p in buang {
        let _ = std::fs::remove_dir_all(p);
    }
}

static GAGAL: Mutex<Option<(String, std::time::Instant)>> = Mutex::new(None);
const JEDA_GAGAL: Duration = Duration::from_secs(5 * 60);

pub fn mulai_latar(hash: String, dengan_installer: bool, berhasil: impl FnOnce() + Send + 'static) -> Result<(), String> {
    mulai(&hash)?;
    tauri::async_runtime::spawn(async move {
        let hasil = pasang(hash.clone(), dengan_installer).await;
        match &hasil {
            Ok(_) => {
                *GAGAL.lock().unwrap_or_else(|e| e.into_inner()) = None;
                berhasil();
            }
            Err(_) => {
                bersihkan_sisa(&hash);
                *GAGAL.lock().unwrap_or_else(|e| e.into_inner()) = Some((hash.clone(), std::time::Instant::now()));
            }
        }
        selesai(hasil);
    });
    Ok(())
}

pub fn minta_unduhan_live(hash: &str, versi: &str) -> String {
    let label = if versi.is_empty() { hash.to_string() } else { versi.to_string() };
    let k = status();
    if k.aktif {
        return pesan_unduhan_jalan(&label, hash, &k);
    }
    if let Some((h, t)) = GAGAL.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
        if h.eq_ignore_ascii_case(hash) && t.elapsed() < JEDA_GAGAL {
            let sebab = if k.versi.eq_ignore_ascii_case(hash) && !k.galat.is_empty() { k.galat.as_str() } else { "unknown error" };
            return pesan_unduhan_gagal(&label, sebab);
        }
    }
    match mulai_latar(hash.to_string(), true, || {}) {
        Ok(()) => format!("Roblox has an update ({label}) that isn't installed yet. CAM started downloading it; this launch continues once it's installed."),
        Err(_) => pesan_unduhan_jalan(&label, hash, &status()),
    }
}

pub fn pesan_unduhan_gagal(label: &str, sebab: &str) -> String {
    format!("Roblox has an update ({label}) that isn't installed, and CAM couldn't download it ({sebab}). CAM tries again in a few minutes; you can also download it on the Client versions page.")
}

fn pesan_unduhan_jalan(label: &str, hash: &str, k: &Kemajuan) -> String {
    if k.versi.eq_ignore_ascii_case(hash) {
        let persen = if k.byte_total > 0 { k.byte_selesai.saturating_mul(100) / k.byte_total } else { 0 };
        format!("Roblox has an update ({label}) that isn't installed yet. CAM is downloading it ({persen}%); this launch continues once it's installed.")
    } else {
        format!("Roblox has an update ({label}), but CAM is still downloading {}. The update is downloaded after that.", k.versi)
    }
}

#[derive(Debug, PartialEq, Clone, Copy)]
pub enum AksiLive {
    Lewati,
    Unduh,
    Lengkapi,
    Tunggu,
    Tolak,
}

impl AksiLive {
    pub fn nama(self) -> &'static str {
        match self {
            AksiLive::Lewati => "lewati",
            AksiLive::Unduh => "unduh",
            AksiLive::Lengkapi => "lengkapi",
            AksiLive::Tunggu => "tunggu",
            AksiLive::Tolak => "tolak",
        }
    }
}

pub fn aksi_live(terpasang: bool, installer: bool, bisa_ditulis: bool, dipakai: bool, unduhan: Option<&str>, live: &str) -> AksiLive {
    if terpasang {
        return if installer || !bisa_ditulis || dipakai || unduhan.is_some() { AksiLive::Lewati } else { AksiLive::Lengkapi };
    }
    match unduhan {
        Some(u) if u.eq_ignore_ascii_case(live) => AksiLive::Tunggu,
        Some(_) => AksiLive::Tolak,
        None => AksiLive::Unduh,
    }
}

pub fn mulai(hash: &str) -> Result<(), String> {
    let mut k = match keadaan().lock() {
        Ok(k) => k,
        Err(e) => e.into_inner(),
    };
    if k.aktif {
        return Err(format!("{} is still downloading.", k.versi));
    }
    *k = Kemajuan {
        aktif: true,
        versi: hash.to_string(),
        tahap: "Starting".into(),
        ..Default::default()
    };
    Ok(())
}

pub fn selesai(hasil: Result<PathBuf, String>) {
    ubah(|k| {
        k.aktif = false;
        k.batal = false;
        match hasil {
            Ok(p) => {
                k.hasil = p.to_string_lossy().to_string();
                k.tahap = "Installed".into();
            }
            Err(e) => {
                k.galat = e;
                k.tahap = "Failed".into();
            }
        }
    });
}
