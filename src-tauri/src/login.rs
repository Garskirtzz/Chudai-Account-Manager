use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

pub const ARG_BROWSER: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";
pub const TANDA_TERBUKA: &str = ".cam-terbuka";
const PROFIL_LOGIN: &str = "masuk";
const BERKAS_TERPUTUS: &str = "login-terputus";
const PENANDA_LAMA: &str = "login-berjalan";

fn akar() -> PathBuf {
    let mut p = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    p.push("ChudaiAccountManager");
    p.push("login");
    p
}

pub fn profil_login() -> PathBuf {
    akar().join(PROFIL_LOGIN)
}

pub fn terputus_sebelumnya() -> bool {
    akar().join(BERKAS_TERPUTUS).exists()
}

pub fn selesai_normal() {
    let _ = std::fs::remove_file(akar().join(BERKAS_TERPUTUS));
}

pub fn tandai_terbuka(profil: &Path) -> Result<(), String> {
    std::fs::create_dir_all(profil)
        .and_then(|()| std::fs::write(profil.join(TANDA_TERBUKA), b""))
        .map_err(|e| format!("Could not prepare the sign-in window's browser folder ({e})."))
}

pub fn tandai_tertutup(profil: &Path) {
    let _ = std::fs::remove_file(profil.join(TANDA_TERBUKA));
}

pub fn hapus_profil_tunggu(profil: &Path) -> bool {
    for coba in 1..=5 {
        match std::fs::remove_dir_all(profil) {
            Ok(()) => return true,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return true,
            Err(_) if coba < 5 => std::thread::sleep(std::time::Duration::from_millis(500)),
            Err(_) => {}
        }
    }
    if profil.is_dir() {
        let _ = std::fs::write(profil.join(TANDA_TERBUKA), b"");
    }
    false
}

pub fn sapu_kotor() -> bool {
    sapu_kotor_di(&profil_login())
}

fn sapu_kotor_di(profil: &Path) -> bool {
    if !profil.join(TANDA_TERBUKA).exists() {
        return false;
    }
    if hapus_profil_tunggu(profil) {
        crate::store::catat_kejadian("The sign-in window's browser folder was left open (CAM or the PC stopped); it was deleted.");
    } else {
        crate::store::catat_kejadian("The sign-in window's browser folder was left open and could not be deleted yet; CAM tries again at the next start.");
    }
    true
}

pub fn siapkan_profil_bersih(profil: &Path) -> bool {
    sapu_kotor_di(profil);
    !profil.join(TANDA_TERBUKA).exists()
}

#[derive(Debug, PartialEq)]
pub struct Akhir {
    pub lepas_tanda: bool,
    pub hapus_profil: bool,
    pub selesai_normal: bool,
}

pub fn rencana_akhir(siap: bool, bersih: bool) -> Akhir {
    match (siap, bersih) {
        (false, _) => Akhir { lepas_tanda: true, hapus_profil: false, selesai_normal: false },
        (true, true) => Akhir { lepas_tanda: true, hapus_profil: false, selesai_normal: true },
        (true, false) => Akhir { lepas_tanda: false, hapus_profil: true, selesai_normal: false },
    }
}

pub const PESAN_PROFIL_TERTAHAN: &str =
    "The sign-in window's browser folder from an earlier sign-in is still in use and could not be deleted. Close CAM completely, open it again, and try again.";

pub fn sapu_awal() {
    sapu_awal_di(&akar());
}

fn sapu_awal_di(a: &Path) {
    let mut terputus = sapu_kotor_di(&a.join(PROFIL_LOGIN));
    if std::fs::remove_file(a.join(PENANDA_LAMA)).is_ok() {
        terputus = true;
    }
    if let Ok(isi) = std::fs::read_dir(a) {
        for e in isi.flatten() {
            if e.file_name().to_string_lossy().starts_with("profil-") {
                let _ = std::fs::remove_dir_all(e.path());
            }
        }
    }
    if terputus {
        let _ = std::fs::create_dir_all(a);
        let _ = std::fs::write(a.join(BERKAS_TERPUTUS), b"1");
    }
}

fn domain_cocok(domain: &str, d: &str) -> bool {
    let x = domain.trim_start_matches('.').to_ascii_lowercase();
    x == d || x.ends_with(&format!(".{d}"))
}

pub fn cookie_dibuang(nama: &str, domain: &str, auth: bool) -> bool {
    ["google.com", "apple.com"].iter().any(|d| domain_cocok(domain, d)) || (auth && nama == ".ROBLOSECURITY" && domain_cocok(domain, "roblox.com"))
}

static SLOT_AKTIF: AtomicBool = AtomicBool::new(false);
static BATAL: AtomicBool = AtomicBool::new(false);

pub struct Slot(());

impl Slot {
    pub fn ambil() -> Option<Slot> {
        if SLOT_AKTIF.swap(true, Ordering::AcqRel) {
            return None;
        }
        BATAL.store(false, Ordering::Release);
        Some(Slot(()))
    }
}

impl Drop for Slot {
    fn drop(&mut self) {
        SLOT_AKTIF.store(false, Ordering::Release);
    }
}

pub fn batalkan() {
    BATAL.store(true, Ordering::Release);
}

pub fn dibatalkan() -> bool {
    BATAL.load(Ordering::Acquire)
}

const SYNCHRONIZE: u32 = 0x0010_0000;
const WAIT_TIMEOUT: u32 = 0x102;

extern "system" {
    fn OpenProcess(akses: u32, warisi: i32, pid: u32) -> *mut std::ffi::c_void;
    fn WaitForSingleObject(h: *mut std::ffi::c_void, ms: u32) -> u32;
    fn CloseHandle(h: *mut std::ffi::c_void) -> i32;
}

pub fn tunggu_keluar(pid: u32, ms: u32) -> bool {
    if pid == 0 {
        return true;
    }
    unsafe {
        let h = OpenProcess(SYNCHRONIZE, 0, pid);
        if h.is_null() {
            return true;
        }
        let r = WaitForSingleObject(h, ms);
        CloseHandle(h);
        r != WAIT_TIMEOUT
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum Langkah {
    Terima,
    Tutup(String),
    Kunci,
    Ulang(u64),
}

pub const PESAN_DIBATASI: &str =
    "Roblox has restricted this account (a ban or a lock), so it can't be added. Check the account on roblox.com.";

pub fn langkah_uji(hasil: &Result<(), crate::roblox::Cek>, ke: u32) -> Langkah {
    use crate::roblox::Cek;
    match hasil {
        Ok(()) => Langkah::Terima,
        Err(Cek::Dibatasi) => Langkah::Tutup(PESAN_DIBATASI.into()),
        Err(Cek::Mati | Cek::Terikat) => Langkah::Kunci,
        Err(Cek::Sementara | Cek::Verifikasi) => Langkah::Ulang(jeda_ulang(ke)),
    }
}

pub fn jeda_ulang(ke: u32) -> u64 {
    2u64.saturating_pow(ke.clamp(1, 5)).min(30)
}

pub fn perlu_dicatat(ke: u32) -> bool {
    ke == 1 || ke % 5 == 0
}

pub fn mulai_situs() -> PathBuf {
    let a = akar();
    let _ = std::fs::create_dir_all(&a);
    a.join(format!("situs-{}", uuid::Uuid::new_v4()))
}

pub fn sapu_situs() {
    if let Ok(isi) = std::fs::read_dir(akar()) {
        for e in isi.flatten() {
            if e.file_name().to_string_lossy().starts_with("situs-") {
                let _ = std::fs::remove_dir_all(e.path());
            }
        }
    }
}

pub fn hapus_profil(profil: PathBuf) {
    std::thread::spawn(move || {
        for _ in 0..20 {
            if !profil.exists() || std::fs::remove_dir_all(&profil).is_ok() {
                return;
            }
            std::thread::sleep(std::time::Duration::from_millis(500));
        }
    });
}
