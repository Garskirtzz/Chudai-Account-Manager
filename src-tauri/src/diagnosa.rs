use crate::store::Account;

pub fn iso_utc(detik: i64) -> String {
    let hari = detik.div_euclid(86_400);
    let sisa = detik.rem_euclid(86_400);
    let z = hari + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", sisa / 3600, sisa % 3600 / 60, sisa % 60)
}

pub fn lalu(detik: i64) -> String {
    let d = detik.max(0);
    if d >= 3600 {
        format!("{}h {:02}m ago", d / 3600, d % 3600 / 60)
    } else if d >= 60 {
        format!("{}m ago", d / 60)
    } else {
        format!("{d}s ago")
    }
}

pub fn ringkas_akun(akun: &[Account], kini_iso: &str) -> String {
    let mut jenis: std::collections::BTreeMap<&str, usize> = Default::default();
    let mut akhir_ban: Vec<&str> = Vec::new();
    for a in akun {
        if let Some(p) = &a.pembatasan {
            *jenis.entry(p.jenis.as_str()).or_default() += 1;
            if p.jenis == "ban" && !p.berakhir.is_empty() {
                akhir_ban.push(p.berakhir.as_str());
            }
        }
    }
    akhir_ban.sort();
    let lewat = akhir_ban.iter().filter(|t| **t <= kini_iso).count();
    let rincian = if jenis.is_empty() { "none".to_string() } else { jenis.iter().map(|(k, n)| format!("{k} {n}")).collect::<Vec<_>>().join(", ") };
    format!(
        "Accounts: {} | cookie rejected: {} | restricted by Roblox: {} ({rincian}) | never checked: {}\nBans end: {}{}",
        akun.len(),
        akun.iter().filter(|a| !a.last_error.is_empty()).count(),
        akun.iter().filter(|a| a.pembatasan.is_some()).count(),
        akun.iter().filter(|a| a.banned.is_none() && a.last_error.is_empty() && a.pembatasan.is_none()).count(),
        if akhir_ban.is_empty() { "-".to_string() } else { akhir_ban.iter().map(|t| t.get(..16).unwrap_or(t)).collect::<Vec<_>>().join(", ") },
        if lewat > 0 { format!(" ({lewat} already ended: Refresh, or reactivate on roblox.com)") } else { String::new() }
    )
}

pub fn label_integritas(icacls: &str) -> String {
    let mut label = "not shown (Medium if none is set; icacls output may be localized)".to_string();
    let mut catatan: Vec<String> = Vec::new();
    for baris in icacls.lines() {
        let b = baris.trim();
        if let Some(i) = b.find("Mandatory Label\\") {
            let sisa = &b[i + "Mandatory Label\\".len()..];
            label = sisa.split(" Mandatory Level").next().unwrap_or(sisa).to_string();
        } else if b.contains("CodexSandbox") || b.contains("(DENY)") || b.contains("S-1-4-") {
            let ace = b.rsplit(|c: char| c.is_whitespace()).next().unwrap_or(b);
            let ace = match ace.find('\\') {
                Some(i) => &ace[i + 1..],
                None => ace,
            };
            catatan.push(ace.to_string());
        }
    }
    if catatan.is_empty() {
        format!("integrity {label}")
    } else {
        format!("integrity {label}; sandbox/deny ACEs: {}", catatan.join(", "))
    }
}

static NAMA_DIHAPUS: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());

pub fn ingat_dihapus(akun: &[crate::store::Account]) {
    let mut v = NAMA_DIHAPUS.lock().unwrap_or_else(|e| e.into_inner());
    for n in akun.iter().flat_map(|a| [&a.username, &a.display_name, &a.alias]) {
        if n.trim().chars().count() >= 2 && !v.contains(n) {
            v.push(n.clone());
        }
    }
}

pub fn nama_akun(akun: &[crate::store::Account]) -> Vec<String> {
    let mut v: Vec<String> = akun
        .iter()
        .flat_map(|a| [a.username.clone(), a.display_name.clone(), a.alias.clone()])
        .filter(|n| n.trim().chars().count() >= 2)
        .collect();
    v.extend(NAMA_DIHAPUS.lock().unwrap_or_else(|e| e.into_inner()).iter().cloned());
    v
}

fn huruf_username(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_'
}

pub fn samarkan_pemain(teks: &str) -> String {
    const SEBELUM: [&str; 4] = ["Following ", "Mengikuti ", "No Roblox user named ", "Tidak ada pengguna Roblox bernama "];
    const SESUDAH: [&str; 2] = [" is not in a game right now", " tidak sedang bermain"];
    let cocok = |nama: &str| (3..=20).contains(&nama.len()) && nama.chars().all(huruf_username) && !nama.chars().all(|c| c.is_ascii_digit());
    let mut rentang: Vec<(usize, usize)> = Vec::new();
    for p in SEBELUM {
        let mut k = 0;
        while let Some(i) = teks[k..].find(p) {
            let a = k + i + p.len();
            let z = a + teks[a..].find(|c: char| !huruf_username(c)).unwrap_or(teks.len() - a);
            let sisa = &teks[z..];
            let akhir = sisa.is_empty() || [".", ",", ")", "\n", "\r", " into ", " ke ", " —", " -"].iter().any(|x| sisa.starts_with(x));
            if akhir && cocok(&teks[a..z]) {
                rentang.push((a, z));
            }
            k = a;
        }
    }
    for p in SESUDAH {
        let mut k = 0;
        while let Some(i) = teks[k..].find(p) {
            let z = k + i;
            let a = teks[..z].char_indices().rev().find(|(_, c)| !huruf_username(*c)).map_or(0, |(x, c)| x + c.len_utf8());
            if cocok(&teks[a..z]) {
                rentang.push((a, z));
            }
            k = z + p.len();
        }
    }
    rentang.sort_unstable();
    rentang.dedup();
    let mut hasil = String::with_capacity(teks.len());
    let mut k = 0;
    for (a, z) in rentang {
        if a < k {
            continue;
        }
        hasil.push_str(&teks[k..a]);
        hasil.push_str("<player>");
        k = z;
    }
    hasil.push_str(&teks[k..]);
    hasil
}

pub fn samarkan_nama(teks: &str, nama: &[String]) -> String {
    let mut t = teks.to_string();
    let mut urut: Vec<&String> = nama.iter().filter(|n| n.trim().chars().count() >= 2).collect();
    urut.sort_by_key(|n| std::cmp::Reverse(n.len()));
    let kata = |c: u8| c.is_ascii_alphanumeric() || c == b'_';
    for n in urut {
        let cari = n.to_ascii_lowercase();
        let pendek = n.trim().chars().count() < 4;
        let rendah = t.to_ascii_lowercase();
        let r = rendah.as_bytes();
        let mut hasil = String::with_capacity(t.len());
        let mut k = 0;
        while let Some(p) = rendah[k..].find(&cari) {
            let a = k + p;
            let z = a + cari.len();
            let utuh = !pendek || ((a == 0 || !kata(r[a - 1])) && (z >= r.len() || !kata(r[z])));
            hasil.push_str(&t[k..a]);
            hasil.push_str(if utuh { "<account>" } else { &t[a..z] });
            k = z;
        }
        hasil.push_str(&t[k..]);
        t = hasil;
    }
    t
}

pub fn samarkan_ipv6(teks: &str) -> String {
    let mirip = |t: &str| {
        let titik_dua = t.matches(':').count();
        titik_dua >= 2
            && t.chars().any(|c| c.is_ascii_hexdigit())
            && (t.contains("::") || t.chars().any(|c| c.is_ascii_alphabetic()) || titik_dua >= 7)
    };
    let kata = |c: Option<char>| c.is_some_and(|c| c.is_ascii_alphanumeric() || c == '_');
    let mut hasil = String::with_capacity(teks.len());
    let mut deret = String::new();
    let mut sebelum: Option<char> = None;
    let tutup = |deret: &mut String, hasil: &mut String, sebelum: Option<char>, sesudah: Option<char>| {
        if !kata(sesudah) {
            if !kata(sebelum) && mirip(deret) {
                hasil.push_str("<ip>");
                deret.clear();
                return;
            }
            if kata(sebelum) {
                let ekor = deret.trim_start_matches(|c: char| c.is_ascii_hexdigit() || c == '.');
                if let Some(calon) = ekor.strip_prefix(':') {
                    if (!calon.starts_with(':') || calon.starts_with("::")) && mirip(calon) {
                        hasil.push_str(&deret[..deret.len() - calon.len()]);
                        hasil.push_str("<ip>");
                        deret.clear();
                        return;
                    }
                }
            }
        }
        hasil.push_str(deret);
        deret.clear();
    };
    for c in teks.chars() {
        if c.is_ascii_hexdigit() || c == ':' || c == '.' {
            if deret.is_empty() {
                sebelum = hasil.chars().next_back();
            }
            deret.push(c);
        } else {
            tutup(&mut deret, &mut hasil, sebelum, Some(c));
            hasil.push(c);
        }
    }
    tutup(&mut deret, &mut hasil, sebelum, None);
    hasil
}

pub fn samarkan_angka_panjang(teks: &str) -> String {
    let mut hasil = String::with_capacity(teks.len());
    let mut deret = String::new();
    let tutup = |deret: &mut String, hasil: &mut String| {
        if deret.len() >= 6 {
            hasil.push_str("<n>");
        } else {
            hasil.push_str(deret);
        }
        deret.clear();
    };
    for c in teks.chars() {
        if c.is_ascii_digit() {
            deret.push(c);
        } else {
            tutup(&mut deret, &mut hasil);
            hasil.push(c);
        }
    }
    tutup(&mut deret, &mut hasil);
    hasil
}

pub fn teks_aman(teks: &str, nama: &[String]) -> String {
    match crate::saring::baris_aman(teks, nama) {
        Some(s) => samarkan_angka_panjang(&samarkan_ipv6(&samarkan_nama(&s, nama))),
        None => "(withheld: may contain sensitive data)".into(),
    }
}
