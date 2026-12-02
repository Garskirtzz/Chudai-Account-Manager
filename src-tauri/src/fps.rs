use std::path::{Path, PathBuf};

fn folder_versi() -> Option<PathBuf> {
    let live = crate::unduh::live_terakhir().and_then(|h| crate::unduh::folder_terpasang(&h));
    let proto = crate::klien::exe_protokol()
        .filter(|e| e.file_name().is_some_and(|n| n.eq_ignore_ascii_case("RobloxPlayerBeta.exe")) && e.exists())
        .and_then(|e| e.parent().map(Path::to_path_buf));
    let mut kandidat = Vec::new();
    if let Some(dir) = crate::klien::folder_versi() {
        for e in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
            let p = e.path();
            if !nama_versi(&e.file_name().to_string_lossy()) || !p.join("RobloxPlayerBeta.exe").exists() {
                continue;
            }
            let waktu = e.metadata().and_then(|m| m.modified()).unwrap_or(std::time::SystemTime::UNIX_EPOCH);
            kandidat.push((waktu, p));
        }
    }
    pilih_folder(live, proto, kandidat)
}

fn nama_versi(nama: &str) -> bool {
    nama.to_ascii_lowercase().starts_with("version-")
}

fn pilih_folder(live: Option<PathBuf>, proto: Option<PathBuf>, kandidat: Vec<(std::time::SystemTime, PathBuf)>) -> Option<PathBuf> {
    live.or(proto).or_else(|| kandidat.into_iter().max_by_key(|(t, _)| *t).map(|(_, p)| p))
}

pub(crate) fn berkas_setting(klien_path: &str) -> Option<PathBuf> {
    let dari_pilihan = PathBuf::from(klien_path.trim())
        .parent()
        .filter(|p| !klien_path.trim().is_empty() && p.is_dir())
        .map(|p| p.to_path_buf());
    let mut p = dari_pilihan.or_else(folder_versi)?;
    p.push("ClientSettings");
    Some(p)
}

const KUNCI: &str = "DFIntTaskSchedulerTargetFps";

fn baca_objek(berkas: &std::path::Path) -> serde_json::Map<String, serde_json::Value> {
    std::fs::read_to_string(berkas)
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v.as_object().cloned())
        .unwrap_or_default()
}

pub type Flags = serde_json::Map<String, serde_json::Value>;

pub fn terapkan(fps: Option<u32>, klien_path: &str, kelola: &Flags, pernah: &[String]) -> Result<(), String> {
    let dir = berkas_setting(klien_path)
        .ok_or("Roblox client version folder not found. Is Roblox installed?")?;
    let berkas = dir.join("ClientAppSettings.json");

    let asli = baca_objek(&berkas);
    let mut isi = asli.clone();
    for k in pernah {
        if !kelola.contains_key(k) {
            isi.remove(k);
        }
    }
    for (k, v) in kelola {
        isi.insert(k.clone(), v.clone());
    }
    match fps {
        Some(n) if n > 0 => {
            isi.insert(KUNCI.into(), n.into());
        }
        Some(_) if !kelola.contains_key(KUNCI) => {
            isi.remove(KUNCI);
        }
        _ => {}
    }

    if isi == asli {
        return Ok(());
    }
    if isi.is_empty() {
        return std::fs::remove_file(&berkas)
            .map_err(|e| format!("could not remove ClientAppSettings.json: {e}"));
    }
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("could not create the ClientSettings folder: {e}"))?;
    let teks = serde_json::to_string_pretty(&isi)
        .map_err(|e| format!("could not build ClientAppSettings.json: {e}"))?;
    std::fs::write(&berkas, teks + "
")
        .map_err(|e| format!("could not write ClientAppSettings.json: {e}"))?;
    Ok(())
}

pub fn isi_berkas(klien_path: &str) -> (String, Flags) {
    match berkas_setting(klien_path) {
        Some(dir) => {
            let b = dir.join("ClientAppSettings.json");
            (b.to_string_lossy().to_string(), baca_objek(&b))
        }
        None => (String::new(), Flags::new()),
    }
}

