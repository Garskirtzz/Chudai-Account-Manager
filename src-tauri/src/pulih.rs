use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};
use std::sync::Mutex;

pub const BATAS_MUAT_ULANG: usize = 3;
pub const JENDELA_MUAT_ULANG_DTK: i64 = 600;
pub const JEDA_MULAI_ULANG_DTK: i64 = 300;
pub const UMUR_WARISAN_DTK: i64 = 120;
pub const TUNDA_MUAT_ULANG_MS: u64 = 1500;

pub const ENV_SEJAK: &str = "CAM_PULIH_SEJAK";
pub const ENV_MULTI: &str = "CAM_PULIH_MULTI";
pub const ENV_SEMBUNYI: &str = "CAM_PULIH_SEMBUNYI";

static KELUAR: AtomicBool = AtomicBool::new(false);
static SEBELUMNYA: AtomicI64 = AtomicI64::new(0);
static MUAT_ULANG: Mutex<Vec<i64>> = Mutex::new(Vec::new());
static WARISAN: Mutex<Warisan> = Mutex::new(Warisan { sejak: None, baru: false, multi: false, sembunyi: false });

pub fn warisan() -> Warisan {
    *WARISAN.lock().unwrap_or_else(|e| e.into_inner())
}

pub fn tandai_keluar() {
    KELUAR.store(true, Ordering::SeqCst);
}

pub fn sedang_keluar() -> bool {
    KELUAR.load(Ordering::SeqCst)
}

pub fn kini() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

#[derive(Debug, Default, PartialEq, Clone, Copy)]
pub struct Warisan {
    pub sejak: Option<i64>,
    pub baru: bool,
    pub multi: bool,
    pub sembunyi: bool,
}

pub fn urai_warisan(sejak: Option<&str>, multi: Option<&str>, sembunyi: Option<&str>, kini: i64) -> Warisan {
    let sejak = sejak.and_then(|s| s.trim().parse::<i64>().ok()).filter(|&s| s > 0);
    let baru = sejak.is_some_and(|s| (0..=UMUR_WARISAN_DTK).contains(&(kini - s)));
    Warisan { sejak, baru, multi: baru && multi == Some("1"), sembunyi: baru && sembunyi == Some("1") }
}

pub fn ambil_warisan() -> Warisan {
    let baca = |n: &str| std::env::var(n).ok();
    let w = urai_warisan(baca(ENV_SEJAK).as_deref(), baca(ENV_MULTI).as_deref(), baca(ENV_SEMBUNYI).as_deref(), kini());
    for n in [ENV_SEJAK, ENV_MULTI, ENV_SEMBUNYI] {
        std::env::remove_var(n);
    }
    if let Some(s) = w.sejak {
        SEBELUMNYA.store(s, Ordering::SeqCst);
    }
    *WARISAN.lock().unwrap_or_else(|e| e.into_inner()) = w;
    w
}

pub fn wariskan(multi: bool, sembunyi: bool) {
    std::env::set_var(ENV_SEJAK, kini().to_string());
    for (n, ya) in [(ENV_MULTI, multi), (ENV_SEMBUNYI, sembunyi)] {
        if ya {
            std::env::set_var(n, "1");
        } else {
            std::env::remove_var(n);
        }
    }
}

pub fn boleh_muat_ulang(riwayat: &mut Vec<i64>, kini: i64) -> bool {
    riwayat.retain(|&t| kini - t < JENDELA_MUAT_ULANG_DTK);
    if riwayat.len() >= BATAS_MUAT_ULANG {
        return false;
    }
    riwayat.push(kini);
    true
}

pub fn catat_muat_ulang(kini: i64) -> bool {
    boleh_muat_ulang(&mut MUAT_ULANG.lock().unwrap_or_else(|e| e.into_inner()), kini)
}

pub fn boleh_mulai_ulang(sebelumnya: Option<i64>, kini: i64) -> bool {
    sebelumnya.is_none_or(|s| kini - s >= JEDA_MULAI_ULANG_DTK)
}

pub fn sebelumnya() -> Option<i64> {
    Some(SEBELUMNYA.load(Ordering::SeqCst)).filter(|&s| s > 0)
}
