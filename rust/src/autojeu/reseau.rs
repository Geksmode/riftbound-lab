//! Le réseau : une valeur (chance de gagner, de -1 à 1) et une note par option. Calcul et gradient écrits à la main, `f32`, sans
//! dépendance. Toutes les matrices sont rangées par entrée (`w[entrée][sortie]`), pour sauter les entrées nulles.
use super::vue::{nb_cartes, noms_cartes, Vue, NC, NF, NG, NR, NS, NV, NX, NZ, RESTE};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::{Arc, Mutex, OnceLock};

/// Tailles : jeton, sac, première couche, deuxième couche.
pub const DT: usize = 64;
pub const DB: usize = 24;
pub const D1: usize = 256;
pub const D2: usize = 128;
const E1: usize = NG * DT + NS * DB + NV;
/// Échelle des sommes de jetons et de sacs.
const EJ: f32 = 0.4;
const EB: f32 = 0.2;
const CROIX: f32 = 0.125;

/// Débuts des blocs dans le vecteur des poids.
#[derive(Clone, Copy)]
struct P {
    carte: usize,
    zone: usize,
    x: usize,
    sac: usize,
    w1: usize,
    b1: usize,
    ctx: usize,
    w2: usize,
    b2: usize,
    v: usize,
    q1: usize,
    q2: usize,
    opt: usize,
    role: usize,
    wa: usize,
    bz: usize,
    u: usize,
    n: usize,
}

fn plan() -> P {
    let n = nb_cartes();
    let mut k = 0;
    let mut a = |t: usize| {
        k += t;
        k - t
    };
    P {
        carte: a(n * DT),
        zone: a(NZ * DT),
        x: a(NX * DT),
        sac: a(NS * n * DB),
        w1: a(E1 * D1),
        b1: a(D1),
        ctx: a(NC * D1),
        w2: a(D1 * D2),
        b2: a(D2),
        v: a(D2 + 1),
        q1: a(D2 * DT),
        q2: a(D2 * DT),
        opt: a(NF * DT),
        role: a(NR * DT),
        wa: a(DT * DT),
        bz: a(DT),
        u: a(DT),
        n: a(0),
    }
}

#[inline(always)]
fn axpy(a: f32, x: &[f32], y: &mut [f32]) {
    for (y, x) in y.iter_mut().zip(x) {
        *y += a * x;
    }
}
#[inline(always)]
fn dot(a: &[f32], b: &[f32]) -> f32 {
    let mut s = [0.0f32; 16];
    let (ca, cb) = (a.chunks_exact(16), b.chunks_exact(16));
    let (ra, rb) = (ca.remainder(), cb.remainder());
    for (x, y) in ca.zip(cb) {
        for i in 0..16 {
            s[i] += x[i] * y[i];
        }
    }
    s.iter().sum::<f32>() + ra.iter().zip(rb).map(|(x, y)| x * y).sum::<f32>()
}
#[inline(always)]
fn relu(x: &mut [f32]) {
    for v in x {
        *v = v.max(0.0);
    }
}

/// Un réseau livré avec la table.
pub struct Livre {
    pub nom: &'static str,
    /// début du MD5 du fichier (`build.rs`)
    pub md5: &'static str,
    #[cfg(not(target_arch = "wasm32"))]
    octets: &'static [u8],
}

macro_rules! livre {
    ($nom:literal, $md5:literal, $octets:expr) => {
        Livre {
            nom: $nom,
            md5: env!($md5),
            #[cfg(not(target_arch = "wasm32"))]
            octets: $octets,
        }
    };
}

/// Réseaux des niveaux 9 (version 1200 du 2026-12-29), 10 (version 5282, 4 082 itérations de plus sur le Mac de l'utilisateur, même jour) et 11
/// (version 16961, deux nuits de plus, 2026-12-31). De
/// nouveaux poids = un nouveau nom de fichier, ici et dans `rust/donnees.txt`. Dans les outils ils sont inclus dans le programme. Sur la table, non
/// (2026-12-30 : 8 Mo téléchargés même pour jouer au niveau 1) : le worker va chercher celui que le moteur réclame (`manquant`, `recevoir`).
pub static LIVRES: [Livre; 3] = [
    livre!("v1200", "RB_MD5_V1200", include_bytes!("../../../riftbound/engine/autojeu/v1200.bin")),
    livre!("v5282", "RB_MD5_V5282", include_bytes!("../../../riftbound/engine/autojeu/v5282.bin")),
    livre!("v16961", "RB_MD5_V16961", include_bytes!("../../../riftbound/engine/autojeu/v16961.bin")),
];

static PRETS: [OnceLock<Arc<Reseau>>; 3] = [const { OnceLock::new() }; 3];
/// Réseaux demandés depuis le début, un bit par réseau : pour `tests/reseaux.rs`, qui vérifie que `train::besoin` n'en oublie aucun.
static DEMANDES: AtomicU8 = AtomicU8::new(0);

/// Indice dans `LIVRES` du réseau d'un niveau de la table ; None : ce niveau n'en a pas.
pub fn du_niveau(niveau: i64) -> Option<usize> {
    (niveau > crate::ai::LEVELS).then(|| ((niveau - 9) as usize).min(LIVRES.len() - 1))
}

/// Le réseau `i` de `LIVRES`.
pub fn livre(i: usize) -> Arc<Reseau> {
    DEMANDES.fetch_or(1 << i, Ordering::Relaxed);
    #[cfg(not(target_arch = "wasm32"))]
    let r = PRETS[i].get_or_init(|| Arc::new(Reseau::octets(LIVRES[i].octets).expect(LIVRES[i].nom)));
    #[cfg(target_arch = "wasm32")]
    let r = PRETS[i].get().unwrap_or_else(|| panic!("réseau {} pas chargé : fonction oubliée dans train::besoin", LIVRES[i].nom));
    r.clone()
}

/// Rend `DEMANDES` et le remet à zéro.
pub fn demandes() -> u8 {
    DEMANDES.swap(0, Ordering::Relaxed)
}

/// Adresse, à côté de la page, du réseau `i` s'il n'est pas encore là (toujours là hors de WebAssembly).
pub fn manquant(i: usize) -> Option<String> {
    (cfg!(target_arch = "wasm32") && PRETS[i].get().is_none()).then(|| format!("reseaux/{}.bin?v={}", LIVRES[i].nom, LIVRES[i].md5))
}

/// Réseau téléchargé par le worker, reconnu et contrôlé par son MD5 : une page d'erreur ou le fichier d'une autre version est refusé.
pub fn recevoir(b: &[u8]) -> Result<(), String> {
    let m = crate::md5::md5_hex(b);
    let i = LIVRES.iter().position(|l| m.starts_with(l.md5)).ok_or("fichier d'une autre version")?;
    let r = Reseau::octets(b)?;
    PRETS[i].get_or_init(|| Arc::new(r));
    Ok(())
}

/// Le réseau du niveau 9.
pub fn niveau9() -> Arc<Reseau> {
    livre(0)
}

/// Le réseau du niveau 10.
pub fn niveau10() -> Arc<Reseau> {
    livre(1)
}

/// Le réseau du niveau 11.
pub fn niveau11() -> Arc<Reseau> {
    livre(2)
}

/// Le réseau de l'IA la plus haute de la table (`ai::LEVEL_MAX`) : celle qui fait la revue de partie, décision de l'utilisateur (2026-12-29).
pub fn plus_fort() -> Arc<Reseau> {
    match crate::ai::LEVEL_MAX {
        11 => niveau11(),
        n => panic!("niveau {n} : ajouter son réseau ici, puis remesurer `juge::PENTE_JUGE`"),
    }
}

/// Joueur appris nommé « x.bin », « x.bin@réglages », « niv9 », « niv10 » ou « niv11 » : le fichier de poids.
pub fn fichier(nom: &str) -> Option<&str> {
    nom.split('@').next().filter(|f| f.ends_with(".bin") || niveau_nomme(f).is_some())
}

/// Niveau de la table d'un joueur appris nommé « niv9 », « niv10 » ou « niv11 ».
pub fn niveau_nomme(nom: &str) -> Option<i64> {
    match nom {
        "niv9" => Some(9),
        "niv10" => Some(10),
        "niv11" => Some(11),
        _ => None,
    }
}

/// Poids d'un joueur nommé ainsi, lus une seule fois ; None pour une autre IA.
pub fn charge(nom: &str) -> Option<Arc<Reseau>> {
    static LUS: Mutex<BTreeMap<String, Arc<Reseau>>> = Mutex::new(BTreeMap::new());
    let f = fichier(nom)?;
    if let Some(i) = niveau_nomme(f).and_then(du_niveau) {
        return Some(livre(i));
    }
    Some(LUS.lock().unwrap().entry(f.to_string()).or_insert_with(|| Arc::new(Reseau::lire(f))).clone())
}

/// Valeurs intermédiaires d'un calcul, gardées pour le gradient.
#[derive(Default)]
pub struct Passe {
    h: Vec<f32>,
    e1: Vec<f32>,
    h1: Vec<f32>,
    h2: Vec<f32>,
    q1: Vec<f32>,
    q2: Vec<f32>,
    a: Vec<f32>,
    z: Vec<f32>,
    pub notes: Vec<f32>,
    pub valeur: f32,
}

#[derive(Clone)]
pub struct Reseau {
    pub w: Vec<f32>,
}

impl Reseau {
    pub fn taille() -> usize {
        plan().n
    }

    /// Poids de départ tirés au hasard.
    pub fn neuf(graine: u64) -> Reseau {
        let p = plan();
        let mut r = super::agent::Alea::new(graine);
        let mut w = vec![0.0; p.n];
        let mut bloc = |a: usize, b: usize, e: f32| {
            for x in &mut w[a..b] {
                *x = e * r.normale();
            }
        };
        bloc(p.carte, p.zone, 0.1);
        bloc(p.zone, p.x, 0.2);
        bloc(p.x, p.sac, 0.2);
        bloc(p.sac, p.w1, 0.1);
        bloc(p.w1, p.b1, 0.08);
        bloc(p.ctx, p.w2, 0.05);
        bloc(p.w2, p.b2, 0.1);
        bloc(p.q1, p.opt, 0.08);
        bloc(p.opt, p.role, 0.15);
        for x in &mut w[p.role..p.wa] {
            *x = 1.0 + 0.3 * r.normale();
        }
        let mut bloc = |a: usize, b: usize, e: f32| {
            for x in &mut w[a..b] {
                *x = e * r.normale();
            }
        };
        bloc(p.wa, p.bz, 0.12);
        bloc(p.u, p.n, 0.02);
        Reseau { w }
    }

    /// Fichier : « RBAJ0002 », longueur et texte des noms de cartes (un par ligne), puis les poids.
    pub fn ecrire(&self, f: &str) -> std::io::Result<()> {
        let noms = noms_cartes().join("\n");
        let mut b = Vec::with_capacity(12 + noms.len() + 4 * self.w.len());
        b.extend(b"RBAJ0002");
        b.extend((noms.len() as u32).to_le_bytes());
        b.extend(noms.as_bytes());
        for x in &self.w {
            b.extend(x.to_le_bytes());
        }
        std::fs::write(format!("{f}.tmp"), b)?;
        std::fs::rename(format!("{f}.tmp"), f)
    }

    pub fn lire(f: &str) -> Reseau {
        let b = std::fs::read(f).unwrap_or_else(|e| panic!("{f} : {e}"));
        Self::octets(&b).unwrap_or_else(|e| panic!("{f} : {e}"))
    }

    /// Lit un fichier de poids. Base de cartes différente : les poids suivent le nom de la carte ; une carte nouvelle part de zéro
    /// (ses attributs, coût, Might, type et mots-clés, sont lus quand même).
    pub fn octets(b: &[u8]) -> Result<Reseau, String> {
        let nombres = |b: &[u8]| -> Vec<f32> { b.chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect() };
        match b.get(..8) {
            Some(b"RBAJ0001") => {
                let w = nombres(&b[8..]);
                if w.len() == plan().n { Ok(Reseau { w }) } else { Err("écrit avec une autre base de cartes (ancien format)".into()) }
            }
            Some(b"RBAJ0002") => {
                let l = u32::from_le_bytes(b.get(8..12).ok_or("fichier coupé")?.try_into().unwrap()) as usize;
                let noms = std::str::from_utf8(b.get(12..12 + l).ok_or("fichier coupé")?).map_err(|e| e.to_string())?;
                Self::range(&noms.split('\n').collect::<Vec<_>>(), nombres(&b[12 + l..]))
            }
            _ => Err("format inconnu".into()),
        }
    }

    fn range(avant: &[&str], w: Vec<f32>) -> Result<Reseau, String> {
        let (p, ici) = (plan(), noms_cartes());
        let (na, n) = (avant.len() + 1 + RESTE, nb_cartes());
        if w.len() != p.n + na * (DT + NS * DB) - n * (DT + NS * DB) {
            return Err("écrit par une autre version du réseau".into());
        }
        if avant == ici {
            return Ok(Reseau { w });
        }
        let place: BTreeMap<&str, usize> = avant.iter().enumerate().map(|(i, x)| (*x, i + 1)).collect();
        // numéro d'avant de chaque carte d'aujourd'hui ; 0 = inconnue, les dernières cases = jetons hors base
        let de: Vec<Option<usize>> =
            (0..n).map(|i| if i == 0 { Some(0) } else if i > ici.len() { Some(na - n + i) } else { place.get(ici[i - 1]).copied() }).collect();
        let mut out = vec![0.0; p.n];
        let mut table = |debut_a: usize, debut: usize, d: usize| {
            for (i, x) in de.iter().enumerate() {
                if let Some(k) = x {
                    out[debut + i * d..][..d].copy_from_slice(&w[debut_a + k * d..][..d]);
                }
            }
        };
        table(0, p.carte, DT);
        let sac_a = na * DT + (p.sac - p.zone);
        for s in 0..NS {
            table(sac_a + s * na * DB, p.sac + s * n * DB, DB);
        }
        out[p.zone..p.sac].copy_from_slice(&w[na * DT..sac_a]);
        out[p.w1..].copy_from_slice(&w[sac_a + NS * na * DB..]);
        Ok(Reseau { w: out })
    }

    /// Notes des options et valeur de la position, dans `t`.
    pub fn calcul(&self, v: &Vue, t: &mut Passe) {
        let (p, w) = (plan(), &self.w[..]);
        let nj = v.jetons.len();
        t.h.clear();
        t.h.resize(nj * DT, 0.0);
        t.e1.clear();
        t.e1.resize(E1, 0.0);
        for (j, k) in v.jetons.iter().enumerate() {
            let h = &mut t.h[j * DT..(j + 1) * DT];
            let c = p.carte + k.carte as usize * DT;
            h.copy_from_slice(&w[c..c + DT]);
            axpy(1.0, &w[p.zone + k.zone as usize * DT..][..DT], h);
            for (i, &x) in k.x.iter().enumerate() {
                if x != 0.0 {
                    axpy(x, &w[p.x + i * DT..][..DT], h);
                }
            }
            relu(h);
            axpy(EJ, h, &mut t.e1[k.groupe as usize * DT..][..DT]);
        }
        let n = nb_cartes();
        for &(s, c) in &v.sacs {
            let i = p.sac + (s as usize * n + c as usize) * DB;
            axpy(EB, &w[i..i + DB], &mut t.e1[NG * DT + s as usize * DB..][..DB]);
        }
        t.e1[NG * DT + NS * DB..].copy_from_slice(&v.g);
        t.h1.clear();
        t.h1.extend_from_slice(&w[p.b1..p.b1 + D1]);
        for (i, &x) in t.e1.iter().enumerate() {
            if x != 0.0 {
                axpy(x, &w[p.w1 + i * D1..][..D1], &mut t.h1);
            }
        }
        for &c in &v.ctx {
            axpy(1.0, &w[p.ctx + c as usize * D1..][..D1], &mut t.h1);
        }
        relu(&mut t.h1);
        t.h2.clear();
        t.h2.extend_from_slice(&w[p.b2..p.b2 + D2]);
        for (i, &x) in t.h1.iter().enumerate() {
            if x != 0.0 {
                axpy(x, &w[p.w2 + i * D2..][..D2], &mut t.h2);
            }
        }
        relu(&mut t.h2);
        t.valeur = (dot(&w[p.v..p.v + D2], &t.h2) + w[p.v + D2]).tanh();
        t.q1.clear();
        t.q1.extend_from_slice(&w[p.bz..p.bz + DT]);
        t.q2.clear();
        t.q2.resize(DT, 0.0);
        for (i, &x) in t.h2.iter().enumerate() {
            if x != 0.0 {
                axpy(x, &w[p.q1 + i * DT..][..DT], &mut t.q1);
                axpy(x, &w[p.q2 + i * DT..][..DT], &mut t.q2);
            }
        }
        let no = v.fins.len();
        t.a.clear();
        t.a.resize(no * DT, 0.0);
        t.z.clear();
        t.z.resize(no * DT, 0.0);
        t.notes.clear();
        let (mut d, mut r) = (0, 0);
        for (o, &(fd, fr)) in v.fins.iter().enumerate() {
            let a = &mut t.a[o * DT..(o + 1) * DT];
            for &c in &v.traits[d..fd as usize] {
                axpy(1.0, &w[p.opt + c as usize * DT..][..DT], a);
            }
            for &(role, j) in &v.refs[r..fr as usize] {
                let (g, h) = (&w[p.role + role as usize * DT..][..DT], &t.h[j as usize * DT..][..DT]);
                for i in 0..DT {
                    a[i] += g[i] * h[i];
                }
            }
            (d, r) = (fd as usize, fr as usize);
            let z = &mut t.z[o * DT..(o + 1) * DT];
            z.copy_from_slice(&t.q1);
            for (i, &x) in a.iter().enumerate() {
                axpy(x, &w[p.wa + i * DT..][..DT], z);
            }
            relu(z);
            t.notes.push(dot(z, &w[p.u..p.u + DT]) + CROIX * dot(a, &t.q2));
        }
    }

    /// Ajoute à `g` le gradient d'une perte dont on donne la dérivée par rapport à chaque note (`dn`) et à la valeur (`dv`).
    pub fn gradient(&self, v: &Vue, t: &Passe, dn: &[f32], dv: f32, g: &mut [f32]) {
        let (p, w) = (plan(), &self.w[..]);
        let mut dh = vec![0.0f32; t.h.len()];
        let mut dh2 = [0.0f32; D2];
        let (mut dq1, mut dq2) = ([0.0f32; DT], [0.0f32; DT]);
        let (mut d, mut r) = (0, 0);
        for (o, &(fd, fr)) in v.fins.iter().enumerate() {
            let y = dn[o];
            if y != 0.0 {
                let (a, z) = (&t.a[o * DT..][..DT], &t.z[o * DT..][..DT]);
                axpy(y, z, &mut g[p.u..p.u + DT]);
                let mut dz = [0.0f32; DT];
                for i in 0..DT {
                    dz[i] = if z[i] > 0.0 { y * w[p.u + i] } else { 0.0 };
                }
                axpy(1.0, &dz, &mut dq1);
                axpy(y * CROIX, a, &mut dq2);
                let mut da = [0.0f32; DT];
                axpy(y * CROIX, &t.q2, &mut da);
                for i in 0..DT {
                    let k = p.wa + i * DT;
                    da[i] += dot(&w[k..k + DT], &dz);
                    axpy(a[i], &dz, &mut g[k..k + DT]);
                }
                for &c in &v.traits[d..fd as usize] {
                    axpy(1.0, &da, &mut g[p.opt + c as usize * DT..][..DT]);
                }
                for &(role, j) in &v.refs[r..fr as usize] {
                    let k = p.role + role as usize * DT;
                    for i in 0..DT {
                        g[k + i] += da[i] * t.h[j as usize * DT + i];
                        dh[j as usize * DT + i] += da[i] * w[k + i];
                    }
                }
            }
            (d, r) = (fd as usize, fr as usize);
        }
        axpy(1.0, &dq1, &mut g[p.bz..p.bz + DT]);
        let dl = dv * (1.0 - t.valeur * t.valeur);
        axpy(dl, &t.h2, &mut g[p.v..p.v + D2]);
        g[p.v + D2] += dl;
        for i in 0..D2 {
            let x = t.h2[i];
            if x > 0.0 {
                let (a, b) = (p.q1 + i * DT, p.q2 + i * DT);
                dh2[i] = dl * w[p.v + i] + dot(&w[a..a + DT], &dq1) + dot(&w[b..b + DT], &dq2);
                axpy(x, &dq1, &mut g[a..a + DT]);
                axpy(x, &dq2, &mut g[b..b + DT]);
            }
        }
        axpy(1.0, &dh2, &mut g[p.b2..p.b2 + D2]);
        let mut dh1 = [0.0f32; D1];
        for i in 0..D1 {
            let x = t.h1[i];
            if x > 0.0 {
                let k = p.w2 + i * D2;
                dh1[i] = dot(&w[k..k + D2], &dh2);
                axpy(x, &dh2, &mut g[k..k + D2]);
            }
        }
        axpy(1.0, &dh1, &mut g[p.b1..p.b1 + D1]);
        for &c in &v.ctx {
            axpy(1.0, &dh1, &mut g[p.ctx + c as usize * D1..][..D1]);
        }
        let mut de = vec![0.0f32; NG * DT + NS * DB];
        let mut plein = [false; NG];
        for k in &v.jetons {
            plein[k.groupe as usize] = true;
        }
        for i in 0..E1 {
            let k = p.w1 + i * D1;
            if i < NG * DT && plein[i / DT] || i >= NG * DT && i < de.len() {
                de[i] = dot(&w[k..k + D1], &dh1);
            }
            if t.e1[i] != 0.0 {
                axpy(t.e1[i], &dh1, &mut g[k..k + D1]);
            }
        }
        let n = nb_cartes();
        for &(s, c) in &v.sacs {
            let i = p.sac + (s as usize * n + c as usize) * DB;
            axpy(EB, &de[NG * DT + s as usize * DB..][..DB], &mut g[i..i + DB]);
        }
        for (j, k) in v.jetons.iter().enumerate() {
            let dj = &mut dh[j * DT..(j + 1) * DT];
            axpy(EJ, &de[k.groupe as usize * DT..][..DT], dj);
            for i in 0..DT {
                if t.h[j * DT + i] <= 0.0 {
                    dj[i] = 0.0;
                }
            }
            axpy(1.0, dj, &mut g[p.carte + k.carte as usize * DT..][..DT]);
            axpy(1.0, dj, &mut g[p.zone + k.zone as usize * DT..][..DT]);
            for (i, &x) in k.x.iter().enumerate() {
                if x != 0.0 {
                    axpy(x, dj, &mut g[p.x + i * DT..][..DT]);
                }
            }
        }
    }
}

/// Probabilités des options (softmax) dans `p`.
pub fn probas(notes: &[f32], p: &mut Vec<f32>) {
    let m = notes.iter().cloned().fold(f32::MIN, f32::max);
    p.clear();
    p.extend(notes.iter().map(|x| (x - m).exp()));
    let s: f32 = p.iter().sum();
    p.iter_mut().for_each(|x| *x /= s);
}
