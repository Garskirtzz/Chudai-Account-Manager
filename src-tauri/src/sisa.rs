use std::collections::HashMap;

pub const BATAS_DTK: i64 = 30;

pub fn sisa(tray: bool, tanpa_jendela_dtk: i64, pernah_di_game: bool, putus: bool) -> bool {
    !tray && tanpa_jendela_dtk >= BATAS_DTK && pernah_di_game && putus
}

pub fn periksa(tanpa: &mut HashMap<u32, i64>, kini: i64) -> Vec<(u32, u64)> {
    let klien = crate::launcher::klien_terperinci_segar(std::time::Duration::from_secs(9));
    let game = crate::jendela::pid_berjendela_game();
    tanpa.retain(|pid, _| klien.iter().any(|k| k.pid == *pid) && !game.contains(pid));
    let mut hasil = Vec::new();
    for k in klien.iter().filter(|k| k.btid != 0 && !game.contains(&k.pid)) {
        let sejak = *tanpa.entry(k.pid).or_insert(kini);
        if kini - sejak < BATAS_DTK {
            continue;
        }
        let tray = crate::launcher::baris_perintah(k.pid).as_deref().is_some_and(crate::launcher::adalah_tray);
        let f = crate::pantau::dir_log()
            .and_then(|d| crate::pantau::cari_log(&d, k.btid, kini - 6 * 3600))
            .map(|p| crate::pantau::fakta_log(&p));
        let Some(f) = f else { continue };
        if sisa(tray, kini - sejak, f.job.is_some(), f.putus) {
            hasil.push((k.pid, k.btid));
        }
    }
    hasil
}

pub const TRAY_DIAM_DTK: i64 = 30;

#[derive(Default)]
pub struct PengamatTray {
    tray: HashMap<u32, (i64, u32)>,
    dikenal: std::collections::HashSet<u32>,
    baru_terakhir: i64,
    mulai: bool,
}

impl PengamatTray {
    pub fn amati(&mut self, kini: i64, tray: &[(u32, u32)], lain: &[u32], luncur: i64, antrean: bool) -> Vec<(u32, u32)> {
        if self.mulai && lain.iter().any(|p| !self.dikenal.contains(p)) {
            self.baru_terakhir = kini;
        }
        self.mulai = true;
        self.dikenal = lain.iter().copied().collect();
        self.tray.retain(|p, _| tray.iter().any(|(q, _)| q == p));
        let tenang = !antrean && kini - luncur >= TRAY_DIAM_DTK && kini - self.baru_terakhir >= TRAY_DIAM_DTK;
        let mut hasil = Vec::new();
        for &(pid, n) in tray {
            let e = self.tray.entry(pid).or_insert((kini, n));
            if e.1 != n {
                *e = (kini, n);
                continue;
            }
            if tenang && kini - e.0 >= TRAY_DIAM_DTK {
                hasil.push((pid, n));
            }
        }
        hasil
    }
}
