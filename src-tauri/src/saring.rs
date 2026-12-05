use std::path::{Path, PathBuf};

const SENSITIF: [&str; 15] = [
    "gameinfo", "ticket", "placelauncher", "roblosecurity", "cookie", "accesscode", "linkcode", "sharecode", "authorization",
    "bearer", "joinscript", "webhook", "password", "robloxplayer:", "csrf",
];

fn dinormalkan(t: &str) -> String {
    t.chars().filter(|c| *c != '_' && *c != '-').map(|c| c.to_ascii_lowercase()).collect()
}

fn baris_sensitif(baris: &str) -> bool {
    let mentah = dinormalkan(baris);
    let terbuka = dinormalkan(&buka_escape(baris));
    SENSITIF.iter().any(|k| mentah.contains(k) || terbuka.contains(k))
}

pub fn baris_aman(baris: &str, nama: &[String]) -> Option<String> {
    std::panic::catch_unwind(|| baris_aman_inti(baris, nama)).unwrap_or(None)
}

fn baris_aman_inti(baris: &str, nama: &[String]) -> Option<String> {
    if baris_sensitif(baris) {
        return None;
    }
    let mut s = samarkan_terbuka(baris, lapis_kode);
    for kunci in ["userid:", "userId=", "user key: app:", "rbxid=", "browserid=", "browserTrackerId=", "BTID is overriden to ", "websiteBTId is "] {
        s = samarkan_setelah(&s, kunci);
    }
    let s = samarkan_id_kunci(&crate::diagnosa::samarkan_ipv6(&s));
    Some(crate::diagnosa::samarkan_nama(&s, nama))
}

const KUNCI_ID: &[&str] = &["userid", "user_id", "browsertrackerid", "browser_tracker_id", "/users/"];

fn samarkan_id_kunci(s: &str) -> String {
    let kecil = s.to_ascii_lowercase();
    let b = s.as_bytes();
    let mut hasil = String::with_capacity(s.len());
    let mut i = 0;
    while i < b.len() {
        let kunci = KUNCI_ID.iter().find(|k| kecil[i..].starts_with(*k));
        let Some(k) = kunci else {
            let n = s[i..].chars().next().map_or(1, char::len_utf8);
            hasil.push_str(&s[i..i + n]);
            i += n;
            continue;
        };
        let mut j = i + k.len();
        if !k.ends_with('/') {
            while j < b.len() && matches!(b[j], b'"' | b'\'' | b' ' | b'\\') {
                j += 1;
            }
            if j < b.len() && matches!(b[j], b':' | b'=') {
                j += 1;
                while j < b.len() && matches!(b[j], b'"' | b'\'' | b' ' | b'\\') {
                    j += 1;
                }
            } else {
                j = i + k.len();
            }
        }
        let angka = b[j..].iter().take_while(|c| c.is_ascii_digit()).count();
        hasil.push_str(&s[i..j]);
        if angka > 0 {
            hasil.push_str("<id>");
        }
        i = j + angka;
    }
    hasil
}

pub fn samarkan_kode(teks: &str) -> String {
    tanpa_panik(teks, |t| samarkan_terbuka(t, lapis_kode))
}

pub fn samarkan_kode_laporan(teks: &str) -> String {
    tanpa_panik(teks, |t| samarkan_terbuka(t, lapis_laporan))
}

fn tanpa_panik(teks: &str, f: fn(&str) -> String) -> String {
    if let Ok(s) = std::panic::catch_unwind(|| f(teks)) {
        return s;
    }
    teks.split('\n')
        .map(|l| std::panic::catch_unwind(|| f(l)).unwrap_or_else(|_| "(line left out: masking failed)".to_string()))
        .collect::<Vec<_>>()
        .join("\n")
}

fn lapis_kode(t: &str) -> String {
    let s = samarkan_kunci(t);
    samarkan_token_panjang(&samarkan_jwt(&samarkan_ipv4(&samarkan_uuid(&samarkan_folder_pengguna(&s)))))
}

fn lapis_laporan(t: &str) -> String {
    samarkan_token_panjang(&samarkan_jwt(&samarkan_kunci(t)))
}

fn samarkan_terbuka(teks: &str, lapis: fn(&str) -> String) -> String {
    let mentah = lapis(teks);
    let terbuka = buka_escape(&mentah);
    let tersamar = lapis(&terbuka);
    let baris = |x: &str| x.bytes().filter(|&c| c == b'\n').count();
    if baris(&terbuka) != baris(&tersamar) || baris(&tersamar) != baris(&mentah) {
        return tersamar;
    }
    let mut hasil = String::with_capacity(mentah.len());
    for (k, ((t, s), m)) in terbuka.split('\n').zip(tersamar.split('\n')).zip(mentah.split('\n')).enumerate() {
        if k > 0 {
            hasil.push('\n');
        }
        hasil.push_str(if t == s { m } else { s });
    }
    hasil
}

fn tulis_per_baris(s: &mut String, nilai: &str) {
    let mut potongan = false;
    for c in nilai.chars() {
        if c == '\n' || c == '\r' {
            if potongan {
                s.push_str("<code>");
                potongan = false;
            }
            s.push(c);
        } else {
            potongan = true;
        }
    }
    if potongan {
        s.push_str("<code>");
    }
}

fn samarkan_kunci(t: &str) -> String {
    if t.len() >= u32::MAX as usize {
        let mut s = String::new();
        tulis_per_baris(&mut s, t);
        return s;
    }
    let b = t.as_bytes();
    let kecil = t.to_ascii_lowercase();
    let mut rentang: Vec<(usize, usize)> = Vec::new();
    let indeks = Indeks::baru(t);
    let mut i = 0;
    while i < b.len() {
        if let Some(r) = kunci_sensitif(t, &kecil, &indeks, i) {
            rentang.extend(r);
        }
        i += t[i..].chars().next().map_or(1, char::len_utf8);
    }
    let bisa_dibuka = b.iter().any(|&c| matches!(c, b'%' | b'&' | b'\\') || c >= 0x80);
    let mut terlihat: Vec<String> = vec![t.to_string()];
    for tafsir in [Tafsir::Campur, Tafsir::Buang, Tafsir::Spasi].into_iter().filter(|_| bisa_dibuka) {
        let (o, peta) = buka_escape_peta(t, tafsir);
        if terlihat.contains(&o) {
            continue;
        }
        let ko = o.to_ascii_lowercase();
        let io = Indeks::baru(&o);
        let mut j = 0;
        while j < o.len() {
            if let Some(r) = kunci_sensitif(&o, &ko, &io, j) {
                rentang.extend(r.into_iter().map(|(a, z)| (peta[a] as usize, peta.get(z).map_or(t.len(), |&q| q as usize))));
            }
            j += o[j..].chars().next().map_or(1, char::len_utf8);
        }
        terlihat.push(o);
    }
    rentang.sort_unstable();
    let mut s = String::with_capacity(t.len());
    let mut tulis = 0;
    let mut k = 0;
    while k < rentang.len() {
        let (awal, mut akhir) = rentang[k];
        k += 1;
        while k < rentang.len() && rentang[k].0 <= akhir {
            akhir = akhir.max(rentang[k].1);
            k += 1;
        }
        let awal = awal.max(tulis);
        if akhir <= awal {
            continue;
        }
        s.push_str(&t[tulis..awal]);
        tulis_per_baris(&mut s, &t[awal..akhir]);
        tulis = akhir;
    }
    s.push_str(&t[tulis..]);
    s
}

const KUNCI_SENSITIF: [&str; 12] = [
    "proxyauthorization", "privateserverlinkcode", "accesscode", "linkcode", "sharecode", "authticket", "gameinfo", "authorization", "ticket", "bearer", "token", "code",
];
const AKHIRAN_SENSITIF: [&str; 4] = ["token", "ticket", "code", "secret"];

fn tak_terlihat(c: char) -> bool {
    matches!(c, '\u{200B}' | '\u{2060}' | '\u{FEFF}' | '\u{180E}' | '\u{00AD}' | '\u{200E}' | '\u{200F}' | '\u{2061}'..='\u{2064}' | '\u{034F}')
}

fn ascii_cetak(v: u32) -> Option<char> {
    if matches!(v, 0x09 | 0x0a | 0x0d) || char::from_u32(v).is_some_and(char::is_whitespace) {
        return Some(' ');
    }
    if let Some(c) = char::from_u32(v).filter(|c| tak_terlihat(*c)) {
        return Some(c);
    }
    (0x20..=0x7e).contains(&v).then(|| char::from_u32(v)).flatten()
}

fn spasi_persen(b: &[u8], i: usize) -> Option<(char, usize)> {
    let mut byte = Vec::with_capacity(3);
    let mut k = i;
    while byte.len() < 3 && b.get(k) == Some(&b'%') {
        let Some((v, 2)) = angka_di(b, k + 1, 16, 2, 2, false) else { return None };
        byte.push(v as u8);
        k += 3;
        if let Ok(s) = std::str::from_utf8(&byte) {
            return s.chars().next().filter(|c| !c.is_ascii() && (c.is_whitespace() || tak_terlihat(*c))).map(|c| (c, k - i));
        }
    }
    None
}

fn angka_di(b: &[u8], k: usize, basis: u32, min: usize, maks: usize, nol_bebas: bool) -> Option<(u32, usize)> {
    let mut n = 0usize;
    if nol_bebas {
        while k + n < b.len() && b[k + n] == b'0' {
            n += 1;
        }
    }
    let nol = n;
    let mut v: u32 = 0;
    while n - nol < maks && k + n < b.len() {
        let Some(d) = (b[k + n] as char).to_digit(basis) else { break };
        v = v.saturating_mul(basis).saturating_add(d);
        n += 1;
    }
    (n >= min).then_some((v, n))
}

const ENTITAS: [(&str, char); 60] = [
    ("&quot;", '"'), ("&apos;", '\''), ("&amp;", '&'), ("&lt;", '<'), ("&gt;", '>'), ("&colon;", ':'), ("&equals;", '='),
    ("&sol;", '/'), ("&bsol;", '\\'), ("&quest;", '?'), ("&num;", '#'), ("&percnt;", '%'), ("&excl;", '!'), ("&dollar;", '$'),
    ("&lpar;", '('), ("&rpar;", ')'), ("&ast;", '*'), ("&midast;", '*'), ("&plus;", '+'), ("&comma;", ','), ("&period;", '.'),
    ("&semi;", ';'), ("&commat;", '@'), ("&lsqb;", '['), ("&lbrack;", '['), ("&rsqb;", ']'), ("&rbrack;", ']'), ("&hat;", '^'),
    ("&lowbar;", '_'), ("&grave;", '`'), ("&lcub;", '{'), ("&lbrace;", '{'), ("&rcub;", '}'), ("&rbrace;", '}'),
    ("&verbar;", '|'), ("&vert;", '|'), ("&tab;", ' '), ("&newline;", ' '), ("&nbsp;", ' '), ("&hyphen;", '-'),
    ("&ensp;", ' '), ("&emsp;", ' '), ("&emsp13;", ' '), ("&emsp14;", ' '), ("&numsp;", ' '), ("&puncsp;", ' '),
    ("&thinsp;", ' '), ("&ThinSpace;", ' '), ("&hairsp;", ' '), ("&VeryThinSpace;", ' '), ("&MediumSpace;", ' '),
    ("&ThickSpace;", ' '), ("&NonBreakingSpace;", ' '), ("&ZeroWidthSpace;", '\u{200B}'), ("&NoBreak;", '\u{2060}'),
    ("&NegativeVeryThinSpace;", '\u{200B}'), ("&NegativeThinSpace;", '\u{200B}'), ("&NegativeMediumSpace;", '\u{200B}'), ("&NegativeThickSpace;", '\u{200B}'),
    ("&shy;", '\u{00AD}'),
];

fn escape_garis_miring(b: &[u8], i: usize) -> Option<(char, usize)> {
    let x = *b.get(i + 1)?;
    if matches!(x, b'u' | b'U' | b'x' | b'X') && b.get(i + 2) == Some(&b'{') {
        let (v, n) = angka_di(b, i + 3, 16, 1, 6, true)?;
        return (b.get(i + 3 + n) == Some(&b'}')).then(|| ascii_cetak(v)).flatten().map(|c| (c, n + 4));
    }
    if x == b'U' {
        if let Some((v, 8)) = angka_di(b, i + 2, 16, 8, 8, false) {
            if let Some(c) = ascii_cetak(v) {
                return Some((c, 10));
            }
        }
    }
    if matches!(x, b'u' | b'U') {
        if let Some((v, 4)) = angka_di(b, i + 2, 16, 4, 4, false) {
            if let Some(c) = ascii_cetak(v) {
                return Some((c, 6));
            }
        }
    }
    if matches!(x, b'x' | b'X') {
        if let Some((v, 2)) = angka_di(b, i + 2, 16, 2, 2, false) {
            if let Some(c) = ascii_cetak(v) {
                return Some((c, 4));
            }
        }
    }
    match x {
        b'\\' => return Some(('\\', 2)),
        b'/' => return Some(('/', 2)),
        b'n' | b't' | b'r' => return Some((' ', 2)),
        _ => {}
    }
    if (b'0'..=b'3').contains(&x) {
        if let Some((v, 3)) = angka_di(b, i + 1, 8, 3, 3, false) {
            if let Some(c) = ascii_cetak(v) {
                return Some((c, 4));
            }
        }
    }
    let (v, n) = angka_di(b, i + 1, 16, 2, 6, false)?;
    let c = ascii_cetak(v)?;
    let spasi = usize::from(b.get(i + 1 + n).is_some_and(|c| *c == b' ' || *c == b'\t'));
    Some((c, 1 + n + spasi))
}

fn buka_sekali(t: &str) -> String {
    buka_sekali_peta(t, &mut Vec::new(), Tafsir::Campur)
}

#[derive(Clone, Copy, PartialEq)]
enum Tafsir {
    Campur,
    Buang,
    Spasi,
}

fn tulis_terbuka(out: &mut String, c: char, dari_escape: bool, tafsir: Tafsir) {
    if tak_terlihat(c) {
        let spasi = match tafsir {
            Tafsir::Spasi => true,
            Tafsir::Buang => false,
            Tafsir::Campur => dari_escape,
        };
        if spasi {
            out.push(' ');
        }
    } else if !c.is_ascii() && c.is_whitespace() {
        out.push(' ');
    } else {
        out.push(c);
    }
}

fn buka_sekali_peta(t: &str, peta: &mut Vec<u32>, tafsir: Tafsir) -> String {
    let b = t.as_bytes();
    let mut out = String::with_capacity(t.len());
    let mut i = 0;
    let mut catat = (0usize, 0usize);
    'luar: while i < b.len() {
        if out.len() > catat.1 {
            peta.push(catat.0 as u32);
        }
        catat = (i, out.len());
        if b[i] == b'%' {
            if b.get(i + 1).is_some_and(|c| *c == b'u' || *c == b'U') {
                if let Some((v, 4)) = angka_di(b, i + 2, 16, 4, 4, false) {
                    if let Some(c) = ascii_cetak(v) {
                        tulis_terbuka(&mut out, c, true, tafsir);
                        i += 6;
                        continue;
                    }
                }
            }
            if let Some((v, 2)) = angka_di(b, i + 1, 16, 2, 2, false) {
                if let Some(c) = ascii_cetak(v) {
                    tulis_terbuka(&mut out, c, true, tafsir);
                    i += 3;
                    continue;
                }
            }
            if let Some((c, n)) = spasi_persen(b, i) {
                tulis_terbuka(&mut out, c, true, tafsir);
                i += n;
                continue;
            }
        }
        if b[i] == b'\\' {
            if let Some((c, n)) = escape_garis_miring(b, i) {
                tulis_terbuka(&mut out, c, true, tafsir);
                i += n;
                continue;
            }
        }
        if b[i] == b'&' {
            if b.get(i + 1) == Some(&b'#') {
                let hex = b.get(i + 2).is_some_and(|c| *c == b'x' || *c == b'X');
                let mulai = if hex { i + 3 } else { i + 2 };
                if let Some((v, n)) = angka_di(b, mulai, if hex { 16 } else { 10 }, 1, 7, true) {
                    if let Some(c) = ascii_cetak(v) {
                        tulis_terbuka(&mut out, c, true, tafsir);
                        i = mulai + n + usize::from(b.get(mulai + n) == Some(&b';'));
                        continue;
                    }
                }
            }
            for (ent, c) in ENTITAS {
                if b.len() - i >= ent.len() && b[i..i + ent.len()].eq_ignore_ascii_case(ent.as_bytes()) {
                    tulis_terbuka(&mut out, c, true, tafsir);
                    i += ent.len();
                    continue 'luar;
                }
            }
            let mut tanpa: Vec<(&str, char)> = ENTITAS.iter().map(|(e, c)| (&e[..e.len() - 1], *c)).collect();
            tanpa.sort_by_key(|(e, _)| std::cmp::Reverse(e.len()));
            for (ent, c) in tanpa {
                if b.len() - i >= ent.len() && b[i..i + ent.len()].eq_ignore_ascii_case(ent.as_bytes()) {
                    tulis_terbuka(&mut out, c, true, tafsir);
                    i += ent.len();
                    continue 'luar;
                }
            }
        }
        let c = t[i..].chars().next().unwrap_or(' ');
        if tak_terlihat(c) {
            tulis_terbuka(&mut out, c, false, tafsir);
            i += c.len_utf8();
            continue;
        }
        out.push(match c {
            '\u{FF01}'..='\u{FF5E}' => char::from_u32(c as u32 - 0xFEE0).unwrap_or(c),
            c if !c.is_ascii() && c.is_whitespace() => ' ',
            _ => c,
        });
        i += c.len_utf8();
    }
    if out.len() > catat.1 {
        peta.push(catat.0 as u32);
    }
    out
}

fn buka_escape_peta(teks: &str, tafsir: Tafsir) -> (String, Vec<u32>) {
    let mut t = teks.to_string();
    let mut peta: Vec<u32> = teks.char_indices().flat_map(|(i, c)| std::iter::repeat(i as u32).take(c.len_utf8())).collect();
    for _ in 0..4 {
        let mut p = Vec::new();
        let baru = buka_sekali_peta(&t, &mut p, tafsir);
        if baru == t {
            break;
        }
        let mut peta_baru = Vec::with_capacity(baru.len());
        for (c, &a) in baru.chars().zip(&p) {
            peta_baru.extend(std::iter::repeat(peta[a as usize]).take(c.len_utf8()));
        }
        t = baru;
        peta = peta_baru;
    }
    (t, peta)
}

fn buka_escape(teks: &str) -> String {
    let mut t = teks.to_string();
    for _ in 0..4 {
        let baru = buka_sekali(&t);
        if baru == t {
            break;
        }
        t = baru;
    }
    t
}

fn kata_kunci(c: u8) -> bool {
    c.is_ascii_alphanumeric() || c == b'_' || c == b'-'
}

fn kutip_di(b: &[u8], k: usize) -> (usize, Option<(bool, u8)>) {
    if k + 1 < b.len() && b[k] == b'\\' && (b[k + 1] == b'"' || b[k + 1] == b'\'') {
        return (k + 2, Some((true, b[k + 1])));
    }
    if k < b.len() && (b[k] == b'"' || b[k] == b'\'') {
        return (k + 1, Some((false, b[k])));
    }
    (k, None)
}

fn lewati_spasi(t: &str, mut k: usize) -> usize {
    while let Some(c) = t.get(k..).and_then(|s| s.chars().next()).filter(|c| c.is_whitespace() || tak_terlihat(*c)) {
        k += c.len_utf8();
    }
    k
}

const KODE_NETRAL: [&str; 22] = [
    "errorcode", "statuscode", "exitcode", "returncode", "resultcode", "responsecode", "reasoncode", "httpcode", "httpstatuscode",
    "hresultcode", "disconnectcode", "kickcode", "keycode", "charcode", "countrycode", "languagecode", "localecode",
    "currencycode", "eventcode", "opcode", "unicode", "zipcode",
];

fn kode_galat(v: &str) -> bool {
    let h = v.strip_prefix("0x").or_else(|| v.strip_prefix("0X"));
    h.is_some_and(|h| (1..=16).contains(&h.len()) && h.bytes().all(|c| c.is_ascii_hexdigit()))
}

fn kode_pendek(v: &str) -> bool {
    mirip_token(v, 6) || (v.len() >= 6 && v.bytes().all(|c| c.is_ascii_digit()))
}

fn mirip_token(v: &str, min: usize) -> bool {
    let bersih = v.chars().all(|c| c.is_ascii_alphanumeric() || "-_+/=.~".contains(c));
    let angka = v.chars().any(|c| c.is_ascii_digit());
    let huruf = v.chars().any(|c| c.is_ascii_alphabetic());
    bersih && ((v.len() >= min && angka && huruf) || v.len() >= 20)
}

struct Indeks {
    len: usize,
    baris: Vec<u32>,
    spasi: Vec<u32>,
    pemutus: Vec<u32>,
    kotor: Vec<u32>,
    kutip: [Vec<u32>; 2],
    kutip_esc: [Vec<u32>; 2],
}

fn pemutus_nilai(c: char) -> bool {
    matches!(c, '&' | ',' | ')' | '}' | ']' | ';' | '<' | '>' | '"' | '\'' | '\\') || c.is_whitespace() || !c.is_ascii()
}

impl Indeks {
    fn baru(t: &str) -> Indeks {
        let b = t.as_bytes();
        let mut x = Indeks { len: t.len(), baris: Vec::new(), spasi: Vec::new(), pemutus: Vec::new(), kotor: Vec::new(), kutip: [Vec::new(), Vec::new()], kutip_esc: [Vec::new(), Vec::new()] };
        for (i, c) in t.char_indices() {
            if c == '\n' || c == '\r' {
                x.baris.push(i as u32);
            }
            if c.is_whitespace() {
                x.spasi.push(i as u32);
            }
            if pemutus_nilai(c) {
                x.pemutus.push(i as u32);
            }
            if !(c.is_ascii_alphanumeric() || "-_+/=.~".contains(c)) {
                x.kotor.push(i as u32);
            }
            for (q, kutip) in [(b'"', 0), (b'\'', 1)] {
                if b[i] == q && (i == 0 || b[i - 1] != b'\\') {
                    x.kutip[kutip].push(i as u32);
                }
                if b[i] == b'\\' && b.get(i + 1) == Some(&q) {
                    x.kutip_esc[kutip].push(i as u32);
                }
            }
        }
        x
    }

    fn berikut(&self, v: &[u32], p: usize) -> usize {
        v.get(v.partition_point(|&x| (x as usize) < p)).map_or(self.len, |&x| x as usize)
    }
}

const TOKEN_SAMARAN: [&str; 8] = ["<code>", "<token>", "<ip>", "<uuid>", "<user>", "<account>", "<id>", "<pc>"];

fn token_samaran_di(t: &str, p: usize) -> bool {
    TOKEN_SAMARAN.iter().any(|x| t[p..].starts_with(x))
}

fn akhir_baris(x: &Indeks, k: usize) -> usize {
    x.berikut(&x.baris, k)
}

fn kode_pendek_di(t: &str, x: &Indeks, awal: usize, akhir: usize) -> bool {
    if akhir - awal < 20 {
        kode_pendek(&t[awal..akhir])
    } else {
        x.berikut(&x.kotor, awal) >= akhir
    }
}

fn akhir_header(t: &str, x: &Indeks, awal: usize) -> (usize, Option<(usize, usize)>) {
    let eol = akhir_baris(x, awal);
    let spasi = x.berikut(&x.spasi, awal);
    let satu_kata = (spasi >= eol || lewati_spasi(t, spasi) >= eol) && !token_samaran_di(t, awal);
    if eol == t.len() || !satu_kata {
        return (eol, None);
    }
    let k = lewati_spasi(t, eol);
    let akhir = akhir_baris(x, k);
    (eol, (akhir > k).then_some((k, akhir)))
}

fn akhir_nilai(x: &Indeks, awal: usize, kutip: Option<(bool, u8)>) -> usize {
    let q = |q: u8| usize::from(q == b'\'');
    match kutip {
        Some((true, k)) => x.berikut(&x.kutip_esc[q(k)], awal),
        Some((false, k)) => x.berikut(&x.kutip[q(k)], awal),
        None => x.berikut(&x.pemutus, awal),
    }
}

fn kunci_sensitif(t: &str, kecil: &str, x: &Indeks, i: usize) -> Option<Vec<(usize, usize)>> {
    let b = t.as_bytes();
    if (i > 0 && kata_kunci(b[i - 1])) || !b[i].is_ascii_alphabetic() {
        return None;
    }
    let mut k = i;
    while k < b.len() && kata_kunci(b[k]) {
        k += 1;
    }
    let kata: String = kecil[i..k].chars().filter(|c| *c != '_' && *c != '-').collect();
    let (n, akhiran) = if let Some(n) = KUNCI_SENSITIF.iter().find(|n| kata == **n) {
        (*n, false)
    } else if let Some(n) = AKHIRAN_SENSITIF.iter().find(|n| kata.len() > n.len() && kata.ends_with(**n)) {
        if KODE_NETRAL.contains(&kata.as_str()) {
            return None;
        }
        (*n, true)
    } else {
        return None;
    };
    k = kutip_di(b, k).0;
    let sesudah_kunci = k;
    k = lewati_spasi(t, k);
    let pemisah = k < b.len() && (b[k] == b'=' || b[k] == b':');
    let sebelum = if i == 0 { b' ' } else { b[i - 1] };
    let kunci_url = matches!(sebelum, b'?' | b'&' | b'"' | b'\'');
    let kode_polos = n == "code" && !akhiran;
    if kode_polos && !(pemisah && (kunci_url || b[k] == b'=')) {
        return None;
    }
    if pemisah {
        k = lewati_spasi(t, k + 1);
    } else if k == sesudah_kunci {
        return None;
    }
    let header = pemisah && (n == "authorization" || n == "proxyauthorization");
    let (awal, kutip) = kutip_di(b, k);
    let mut lanjut = None;
    let akhir = if header && kutip.is_none() {
        let (akhir, kedua) = akhir_header(t, x, awal);
        lanjut = kedua;
        akhir
    } else {
        akhir_nilai(x, awal, kutip)
    };
    if akhir <= awal {
        return None;
    }
    let nilai = &t[awal..akhir];
    let lolos = if akhiran || !pemisah || (kode_polos && !kunci_url) {
        kode_pendek_di(t, x, awal, akhir) && !kode_galat(nilai)
    } else {
        true
    };
    if !lolos {
        return None;
    }
    let mut rentang = vec![(awal, akhir)];
    rentang.extend(lanjut);
    if header {
        let mut ko = k;
        let kata = x.berikut(&x.spasi, k);
        if kata > k && kata < t.len() && kutip.is_none() && !token_samaran_di(t, k) {
            ko = lewati_spasi(t, kata);
        }
        let (ao, qo) = kutip_di(b, ko);
        let zo = akhir_nilai(x, ao, qo);
        if zo > ao {
            rentang.push((ao, zo));
        }
    }
    rentang.sort_unstable();
    Some(rentang)
}

fn samarkan_jwt(s: &str) -> String {
    let b = s.as_bytes();
    let mut hasil = String::with_capacity(s.len());
    let mut i = 0;
    while i < b.len() {
        if s[i..].starts_with("eyJ") && (i == 0 || !kata_kunci(b[i - 1])) {
            let mut j = i;
            while j < b.len() && (b[j].is_ascii_alphanumeric() || matches!(b[j], b'_' | b'-' | b'.')) {
                j += 1;
            }
            let calon = &s[i..j];
            if calon.matches('.').count() >= 2 && calon.len() >= 30 {
                hasil.push_str("<token>");
                i = j;
                continue;
            }
        }
        let c = s[i..].chars().next().unwrap_or(' ');
        hasil.push(c);
        i += c.len_utf8();
    }
    hasil
}

fn samarkan_token_panjang(s: &str) -> String {
    let mut hasil = String::with_capacity(s.len());
    let mut deret = String::new();
    let tutup = |deret: &mut String, hasil: &mut String| {
        let rahasia = deret.len() >= 32 && deret.chars().any(|c| c.is_ascii_digit()) && deret.chars().any(|c| c.is_ascii_alphabetic());
        hasil.push_str(if rahasia { "<token>" } else { deret.as_str() });
        deret.clear();
    };
    for c in s.chars() {
        if c.is_ascii_alphanumeric() || matches!(c, '+' | '=' | '-') {
            deret.push(c);
        } else {
            tutup(&mut deret, &mut hasil);
            hasil.push(c);
        }
    }
    tutup(&mut deret, &mut hasil);
    hasil
}

fn nama_profil() -> Option<&'static str> {
    static N: std::sync::OnceLock<Option<String>> = std::sync::OnceLock::new();
    N.get_or_init(|| nama_profil_dari(std::env::var("USERPROFILE").ok().as_deref(), std::env::var("USERNAME").ok().as_deref())).as_deref()
}

fn nama_profil_dari(userprofile: Option<&str>, username: Option<&str>) -> Option<String> {
    let sah = |n: &&str| n.chars().count() >= 2 && !n.ends_with(':');
    let dari_profil = userprofile.map(|p| p.trim_end_matches(['\\', '/'])).and_then(|p| p.rsplit(['\\', '/']).next()).filter(sah);
    dari_profil.or_else(|| username.filter(sah)).map(str::to_string)
}

fn samarkan_folder_pengguna(s: &str) -> String {
    samarkan_folder_dengan(s, nama_profil())
}

fn akhir_nama_folder(s: &str, j: usize, profil: Option<&str>) -> usize {
    let konservatif = |dari: usize| s[dari..].find(['\\', '/', ' ', '"', '\n', '\r', ':', '*', '?', '|']).map_or(s.len(), |k| dari + k);
    let awalan = |p: &str| {
        let z = j + p.len();
        s.get(j..z).is_some_and(|x| x.eq_ignore_ascii_case(p)).then_some(z)
    };
    for p in [Some("<user>"), profil].into_iter().flatten() {
        if let Some(z) = awalan(p) {
            let berlanjut = s[z..].starts_with(|c: char| c.is_alphanumeric() || matches!(c, '.' | '-' | '_'));
            return if berlanjut { konservatif(z) } else { z };
        }
    }
    konservatif(j)
}

fn samarkan_folder_dengan(s: &str, profil: Option<&str>) -> String {
    const POLA: [&str; 3] = [r"\\Users\\", r"\Users\", "/Users/"];
    let cari = |p: &str, dari: usize| s[dari..].find(p).map(|j| dari + j);
    let mut depan: [Option<usize>; 3] = [cari(POLA[0], 0), cari(POLA[1], 0), cari(POLA[2], 0)];
    let mut hasil = String::with_capacity(s.len());
    let mut pos = 0;
    loop {
        let Some((i, n)) = (0..3).filter_map(|k| depan[k].map(|i| (i, POLA[k].len()))).min() else {
            hasil.push_str(&s[pos..]);
            return hasil;
        };
        hasil.push_str(&s[pos..i + n]);
        let akhir = akhir_nama_folder(s, i + n, profil);
        hasil.push_str("<user>");
        pos = akhir;
        for k in 0..3 {
            if depan[k].is_some_and(|d| d < pos) {
                depan[k] = cari(POLA[k], pos);
            }
        }
    }
}

fn samarkan_setelah(s: &str, kunci: &str) -> String {
    let mut hasil = String::with_capacity(s.len());
    let mut sisa = s;
    while let Some(i) = sisa.find(kunci) {
        let mulai = i + kunci.len();
        hasil.push_str(&sisa[..mulai]);
        let angka = sisa[mulai..].bytes().take_while(|b| b.is_ascii_digit()).count();
        if angka > 0 {
            hasil.push_str("<id>");
        }
        sisa = &sisa[mulai + angka..];
    }
    hasil.push_str(sisa);
    hasil
}

fn samarkan_ipv4(s: &str) -> String {
    let b = s.as_bytes();
    let mut hasil = String::with_capacity(s.len());
    let mut i = 0;
    while i < b.len() {
        let batas_kiri = i == 0 || !(b[i - 1].is_ascii_digit() || b[i - 1] == b'.');
        if batas_kiri && b[i].is_ascii_digit() {
            let mut j = i;
            let mut bagian = 0;
            let mut sah = true;
            while bagian < 4 {
                let d = b[j..].iter().take_while(|c| c.is_ascii_digit()).count();
                if d == 0 || d > 3 {
                    sah = false;
                    break;
                }
                j += d;
                bagian += 1;
                if bagian < 4 {
                    if j < b.len() && b[j] == b'.' {
                        j += 1;
                    } else {
                        sah = false;
                        break;
                    }
                }
            }
            let batas_kanan = j >= b.len() || !(b[j].is_ascii_digit() || (b[j] == b'.' && b.get(j + 1).is_some_and(u8::is_ascii_digit)));
            if sah && batas_kanan && !sesudah_kata_versi(&s[..i]) {
                hasil.push_str("<ip>");
                i = j;
                continue;
            }
        }
        let ch = s[i..].chars().next().unwrap_or(' ');
        hasil.push(ch);
        i += ch.len_utf8();
    }
    hasil
}

fn sesudah_kata_versi(sebelum: &str) -> bool {
    let pra = sebelum.trim_end_matches([' ', '\t', ':', '=', '"', '\'', '：', '＝', '\u{3000}']);
    let kata = pra.rsplit(|c: char| !c.is_ascii_alphabetic()).next().unwrap_or("").to_ascii_lowercase();
    matches!(kata.as_str(), "v" | "ver" | "versi" | "build") || kata.ends_with("version")
}

fn samarkan_uuid(s: &str) -> String {
    const POLA: [usize; 5] = [8, 4, 4, 4, 12];
    let b = s.as_bytes();
    let cocok = |i: usize| -> Option<usize> {
        if i > 0 && b[i - 1].is_ascii_hexdigit() {
            return None;
        }
        let mut j = i;
        for (k, n) in POLA.iter().enumerate() {
            if j + n > b.len() || !b[j..j + n].iter().all(u8::is_ascii_hexdigit) {
                return None;
            }
            j += n;
            if k < 4 {
                if b.get(j) != Some(&b'-') {
                    return None;
                }
                j += 1;
            }
        }
        (j >= b.len() || !b[j].is_ascii_hexdigit()).then_some(j)
    };
    let mut hasil = String::with_capacity(s.len());
    let mut i = 0;
    while i < b.len() {
        if let Some(j) = cocok(i) {
            hasil.push_str("<uuid>");
            i = j;
            continue;
        }
        let ch = s[i..].chars().next().unwrap_or(' ');
        hasil.push(ch);
        i += ch.len_utf8();
    }
    hasil
}

fn log_terbaru(dir: &Path, n: usize) -> Vec<PathBuf> {
    let Ok(rd) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut v: Vec<(std::time::SystemTime, PathBuf)> = rd
        .flatten()
        .filter(|e| {
            let nama = e.file_name().to_string_lossy().to_string();
            nama.contains("_Player_") && nama.ends_with(".log") && !nama.contains("CrashHandler")
        })
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .filter(|(t, _)| *t <= std::time::SystemTime::now() + std::time::Duration::from_secs(86_400))
        .collect();
    v.sort_by(|a, b| b.0.cmp(&a.0));
    v.into_iter().take(n).map(|(_, p)| p).collect()
}

pub fn ekor_log_roblox(dir: &Path, nama: &[String], maks_berkas: usize, maks_baris: usize) -> String {
    let berkas = log_terbaru(dir, maks_berkas);
    if berkas.is_empty() {
        return "(no Roblox client logs)".into();
    }
    let mut keluar = String::new();
    for p in berkas {
        let isi = std::fs::read(&p).map(|b| String::from_utf8_lossy(&b).to_string()).unwrap_or_default();
        let aman: Vec<&str> = isi.lines().filter(|l| !baris_sensitif(l)).collect();
        let dibuang = isi.lines().count() - aman.len();
        keluar.push_str(&format!(
            "-- {} ({} lines left out as sensitive)\n",
            p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
            dibuang
        ));
        for l in aman.iter().skip(aman.len().saturating_sub(maks_baris)) {
            let l = baris_aman(l, nama).unwrap_or_default();
            let l: String = l.chars().take(300).collect();
            keluar.push_str(&l);
            keluar.push('\n');
        }
    }
    keluar
}
