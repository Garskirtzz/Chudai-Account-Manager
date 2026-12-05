use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::fps::Flags;
use crate::store::Store;

pub const RENDAH: &str = "rendah";
pub const ASLI: &str = "asli";

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct PresetFlag {
    pub id: String,
    pub nama: String,
    #[serde(default)]
    pub flags: Flags,
    #[serde(default)]
    pub diubah: i64,
}

pub fn flag_rendah() -> Flags {
    let v = json!({
        "DFIntDebugFRMQualityLevelOverride": 1,
        "DFFlagTextureQualityOverrideEnabled": true,
        "DFIntTextureQualityOverride": 0,
        "FIntDebugForceMSAASamples": 0,
        "FIntFRMMinGrassDistance": 0,
        "FIntFRMMaxGrassDistance": 0,
        "DFFlagDebugPauseVoxelizer": true,
        "FFlagDebugSkyGray": true,
        "FIntGrassMovementReducedMotionFactor": 0,
    });
    v.as_object().cloned().unwrap_or_default()
}

pub fn flag_preset(s: &Store, id: &str) -> Option<Flags> {
    match id {
        RENDAH => Some(flag_rendah()),
        ASLI => Some(Flags::new()),
        _ => s.fflag_preset.iter().find(|p| p.id == id).map(|p| p.flags.clone()),
    }
}

pub fn bawaan(id: &str) -> bool {
    id == RENDAH || id == ASLI
}

pub fn siapkan(s: &mut Store, kini: i64) -> bool {
    let mut ubah = false;
    if s.fflag_dipakai.is_empty() {
        if s.fflags.is_empty() {
            s.fflag_dipakai = RENDAH.into();
        } else {
            let id = format!("p{kini}");
            s.fflag_preset.push(PresetFlag { id: id.clone(), nama: "My flags".into(), flags: s.fflags.clone(), diubah: kini });
            s.fflag_dipakai = id;
        }
        ubah = true;
    }
    if flag_preset(s, &s.fflag_dipakai).is_none() {
        s.fflag_dipakai = RENDAH.into();
        ubah = true;
    }
    efektifkan(s) || ubah
}

pub fn efektifkan(s: &mut Store) -> bool {
    let baru = if s.fflag_mati { Flags::new() } else { flag_preset(s, &s.fflag_dipakai).unwrap_or_default() };
    let mut ubah = baru != s.fflags;
    for k in s.fflags.keys().chain(baru.keys()) {
        if !s.fflags_pernah.contains(k) {
            s.fflags_pernah.push(k.clone());
            ubah = true;
        }
    }
    s.fflags = baru;
    ubah
}

pub fn nama_sah(k: &str) -> bool {
    !k.is_empty()
        && k.len() <= 200
        && k.chars().next().is_some_and(|c| c.is_ascii_alphabetic())
        && k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

pub fn periksa(nama: &str, flags: &Flags) -> Result<String, String> {
    let nama = nama.trim();
    if nama.is_empty() {
        return Err("Give the preset a name.".into());
    }
    if nama.chars().count() > 40 {
        return Err("A preset name can be at most 40 characters.".into());
    }
    if flags.len() > 500 {
        return Err("A preset can hold at most 500 flags.".into());
    }
    for (k, v) in flags {
        if !nama_sah(k) {
            return Err(format!("\"{k}\" is not a valid flag name (letters, digits and _ only)."));
        }
        if !(v.is_string() || v.is_number() || v.is_boolean()) {
            return Err(format!("{k}: a flag value must be text, a number or true/false."));
        }
    }
    Ok(nama.to_string())
}

pub fn nama_terpakai(s: &Store, nama: &str, kecuali: Option<&str>) -> bool {
    let n = nama.trim().to_lowercase();
    ["lowest allowed", "roblox default"].contains(&n.as_str())
        || s.fflag_preset.iter().any(|p| Some(p.id.as_str()) != kecuali && p.nama.trim().to_lowercase() == n)
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Ditolak {
    pub waktu: i64,
    pub nama: Vec<String>,
}

const TOLAK: &[u8] = b"Denied local configuration for:";

pub fn urai_ditolak(isi: &[u8]) -> Vec<String> {
    let mut hasil: Vec<String> = Vec::new();
    let mut i = 0;
    while let Some(p) = isi[i..].windows(TOLAK.len()).position(|w| w == TOLAK) {
        let mut j = i + p + TOLAK.len();
        while j < isi.len() && isi[j] == b' ' {
            j += 1;
        }
        let awal = j;
        while j < isi.len() && (isi[j].is_ascii_alphanumeric() || isi[j] == b'_') && j - awal < 200 {
            j += 1;
        }
        if let Ok(n) = std::str::from_utf8(&isi[awal..j]) {
            if nama_sah(n) && !hasil.iter().any(|x| x == n) {
                hasil.push(n.to_string());
            }
        }
        i = j.max(i + p + 1);
    }
    hasil
}

pub fn laporan_ditolak() -> Option<Ditolak> {
    let dir = dirs::data_local_dir()?.join("Roblox").join("logs");
    let detik = |t: std::time::SystemTime| t.duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    let mut terbaru: Option<(i64, std::path::PathBuf)> = None;
    for e in std::fs::read_dir(&dir).ok()?.flatten() {
        let nama = e.file_name().to_string_lossy().to_string();
        if !nama.contains("_Player_") || nama.contains("CrashHandler") || !nama.ends_with(".log") {
            continue;
        }
        let Ok(m) = e.metadata() else { continue };
        let t = detik(m.created().or_else(|_| m.modified()).unwrap_or(std::time::UNIX_EPOCH));
        if terbaru.as_ref().is_none_or(|(w, _)| t > *w) {
            terbaru = Some((t, e.path()));
        }
    }
    let (waktu, p) = terbaru?;
    use std::io::Read;
    let mut isi = Vec::new();
    std::fs::File::open(&p).ok()?.take(4 << 20).read_to_end(&mut isi).ok()?;
    Some(Ditolak { waktu, nama: urai_ditolak(&isi) })
}

#[derive(Serialize, Clone, Debug)]
pub struct PresetView {
    pub id: String,
    pub nama: String,
    pub bawaan: bool,
    pub flags: Flags,
    pub diubah: i64,
}

pub fn daftar(s: &Store) -> Vec<PresetView> {
    let mut v = vec![
        PresetView { id: RENDAH.into(), nama: "Lowest allowed".into(), bawaan: true, flags: flag_rendah(), diubah: 0 },
        PresetView { id: ASLI.into(), nama: "Roblox default".into(), bawaan: true, flags: Flags::new(), diubah: 0 },
    ];
    v.extend(s.fflag_preset.iter().map(|p| PresetView { id: p.id.clone(), nama: p.nama.clone(), bawaan: false, flags: p.flags.clone(), diubah: p.diubah }));
    v
}

pub fn ringkas(s: &Store) -> String {
    let jenis = match s.fflag_dipakai.as_str() {
        RENDAH => "Lowest allowed",
        ASLI => "Roblox default",
        _ => "a saved preset",
    };
    format!("{} ({}), {} saved preset(s)", jenis, if s.fflag_mati { "off" } else { "on" }, s.fflag_preset.len())
}
