use std::collections::HashSet;
use std::time::{Duration, Instant};

use windows::core::Interface;
use windows::Win32::Media::Audio::{
    eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator,
    DEVICE_STATE_ACTIVE,
};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED};

const LAMA_AWASI: Duration = Duration::from_secs(240);
const SELANG: Duration = Duration::from_secs(2);

struct Com(bool);

impl Com {
    fn mulai() -> Com {
        Com(unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_ok())
    }
}

impl Drop for Com {
    fn drop(&mut self) {
        if self.0 {
            unsafe { CoUninitialize() };
        }
    }
}

fn sesi_pid(pid: u32) -> Result<Vec<(String, ISimpleAudioVolume)>, String> {
    let galat = |e: windows::core::Error| format!("Windows audio: {}", e.message());
    let mut hasil = Vec::new();
    unsafe {
        let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(galat)?;
        let kol = en.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE).map_err(galat)?;
        for i in 0..kol.GetCount().map_err(galat)? {
            let Ok(dev) = kol.Item(i) else { continue };
            let Ok(mgr) = dev.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else { continue };
            let Ok(se) = mgr.GetSessionEnumerator() else { continue };
            for j in 0..se.GetCount().unwrap_or(0) {
                let Ok(c) = se.GetSession(j) else { continue };
                let Ok(c2) = c.cast::<IAudioSessionControl2>() else { continue };
                if c2.GetProcessId().ok() != Some(pid) {
                    continue;
                }
                let idn = match c2.GetSessionInstanceIdentifier() {
                    Ok(p) => {
                        let t = p.to_string().unwrap_or_default();
                        CoTaskMemFree(Some(p.0 as *const _));
                        t
                    }
                    Err(_) => format!("{pid}:{i}:{j}"),
                };
                let Ok(v) = c.cast::<ISimpleAudioVolume>() else { continue };
                hasil.push((idn, v));
            }
        }
    }
    Ok(hasil)
}

pub fn atur(pid: u32, bisu: bool, sudah: &mut HashSet<String>) -> Result<usize, String> {
    let _com = Com::mulai();
    let mut n = 0;
    for (idn, v) in sesi_pid(pid)? {
        if sudah.contains(&idn) {
            continue;
        }
        if unsafe { v.SetMute(bisu, std::ptr::null()) }.is_ok() {
            sudah.insert(idn);
            n += 1;
        }
    }
    Ok(n)
}

fn klien_baru(klien: &[crate::launcher::KlienProses], btid: u64, pid_lama: &HashSet<u32>) -> Option<u32> {
    klien.iter().find(|k| k.btid == btid && !pid_lama.contains(&k.pid)).map(|k| k.pid)
}

pub fn awasi_peluncuran(btid: u64, pid_lama: HashSet<u32>) {
    if btid == 0 {
        return;
    }
    let _com = Com::mulai();
    let mulai = Instant::now();
    let mut sudah = HashSet::new();
    let mut pid: Option<u32> = None;
    let mut dibisukan = 0usize;
    let mut tutup = false;
    while mulai.elapsed() < LAMA_AWASI {
        std::thread::sleep(SELANG);
        let klien = crate::launcher::klien_terperinci_segar(Duration::from_secs(3));
        match pid {
            Some(p) if !klien.iter().any(|k| k.pid == p) => {
                tutup = true;
                break;
            }
            Some(_) => {}
            None => pid = klien_baru(&klien, btid, &pid_lama),
        }
        if let Some(p) = pid {
            match atur(p, true, &mut sudah) {
                Ok(n) => dibisukan += n,
                Err(e) => {
                    crate::store::catat_kejadian(&format!("Mute on launch failed: {e}"));
                    return;
                }
            }
        }
    }
    if pid.is_some() && !tutup && dibisukan == 0 {
        crate::store::catat_kejadian("Mute on launch: the client made no sound in the first 4 minutes, so nothing was muted.");
    }
}
