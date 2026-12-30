//! Ce que le joueur voit, en nombres. **Règle : information publique et sa propre main seulement.** De l'adversaire, on ne lit
//! que le nombre de cartes de la main et du deck ; une carte cachée adverse est « carte inconnue ». Du deck du joueur, on lit
//! les cartes restantes sans leur ordre (il connaît sa liste). Test : `rust/tests/autojeu.rs` (`ne_voit_pas_la_main_adverse`).
use crate::game::{Game, Res, O};
use crate::nommap::NomIndex;
use crate::spec::{specs, Spec};
use crate::value::{Loc, Map, Value};
use std::sync::OnceLock;

/// Critères d'un jeton propres à la partie, puis attributs imprimés de la carte.
pub const NP: usize = 22;
pub const NA: usize = 30;
pub const NX: usize = NP + NA;
/// Groupes de jetons additionnés séparément (camp × lieu, main, reste).
pub const NG: usize = 8;
/// Critères généraux.
pub const NV: usize = 120;
/// Zones d'un jeton.
pub const NZ: usize = 24;
/// Sacs de cartes : mon deck restant, ma défausse, la défausse adverse, mes cartes bannies, les siennes.
pub const NS: usize = 5;
/// Traits d'option, traits de contexte (hachés).
pub const NF: usize = 4096;
pub const NC: usize = 1024;
/// Rôles d'un objet cité par une option.
pub const NR: usize = 16;
/// Cartes inconnues de la base (jetons) : cases partagées.
pub(super) const RESTE: usize = 32;

const MOTS: [&str; 14] = [
    "Accelerate", "Action", "Reaction", "Ambush", "Assault", "Shield", "Tank", "Ganking", "Hidden", "Deathknell", "Temporary", "Legion", "Vision", "Deflect",
];
const DOMAINES: [&str; 6] = ["Fury", "Calm", "Mind", "Body", "Chaos", "Order"];

/// Clés d'un choix dont les nombres sont des uids de cartes (les autres nombres sont des quantités).
const CLES_UID: [&str; 22] = [
    "kill", "kills", "exh", "spend", "ret", "ret_gear", "victim", "mover", "show", "disc", "c", "cs", "rec", "cards", "sera", "fdu", "bard", "pick", "boar", "cg", "gear", "uid",
];
/// Questions dont les réponses sont des uids (seuls ou en groupes).
const QUESTIONS_UID: [&str; 5] = ["tracker_targets", "rumble_pick", "bard_move", "ready_pick", "profiteer"];

struct Cartes {
    index: NomIndex<u16>,
    attrs: Vec<[f32; NA]>,
}

fn attributs(s: &Spec) -> [f32; NA] {
    let mut a = [0.0; NA];
    a[0] = s.e as f32 / 5.0;
    a[1] = s.p as f32 / 2.0;
    a[2] = s.might.unwrap_or(0) as f32 / 5.0;
    for (i, t) in ["Unit", "Spell", "Gear", "Legend"].iter().enumerate() {
        a[3 + i] = (s.type_ == *t) as u8 as f32;
    }
    a[7] = s.is_gear() as u8 as f32;
    a[8] = s.super_.contains("Champion") as u8 as f32;
    for (i, d) in DOMAINES.iter().enumerate() {
        a[9 + i] = s.domains.iter().any(|x| x == d) as u8 as f32;
    }
    for (i, m) in MOTS.iter().enumerate() {
        a[15 + i] = s.keywords.iter().any(|k| k.starts_with(m)) as u8 as f32;
    }
    a
}

fn cartes() -> &'static Cartes {
    static C: OnceLock<Cartes> = OnceLock::new();
    C.get_or_init(|| {
        let n = specs().len() + 1 + RESTE;
        let mut attrs = vec![[0.0; NA]; n];
        let mut v = vec![];
        for (i, (k, s)) in specs().iter().enumerate() {
            attrs[i + 1] = attributs(s);
            v.push((k.as_str(), (i + 1) as u16));
        }
        Cartes { index: NomIndex::new(v), attrs }
    })
}

/// Nombre de cartes du vocabulaire (0 = inconnue).
pub fn nb_cartes() -> usize {
    cartes().attrs.len()
}

/// Noms des cartes du vocabulaire, dans l'ordre de leurs numéros (à partir de 1).
pub fn noms_cartes() -> Vec<&'static str> {
    specs().keys().map(|k| k.as_str()).collect()
}

fn hache(sel: u32, s: &str) -> u32 {
    let mut h = 0x811c_9dc5u32 ^ sel.wrapping_mul(0x9e37_79b1);
    for b in s.bytes() {
        h = (h ^ b as u32).wrapping_mul(0x0100_0193);
    }
    h ^ (h >> 15)
}

fn carte(nom: &str) -> u16 {
    let c = cartes();
    match c.index.get(nom) {
        Some(&i) => i,
        None => (c.attrs.len() - RESTE + hache(7, nom) as usize % RESTE) as u16,
    }
}

#[derive(Clone, Debug)]
pub struct Jeton {
    pub carte: u16,
    pub zone: u8,
    pub groupe: u8,
    pub x: [f32; NX],
}

/// Une décision vue par le joueur : jetons, sacs, critères généraux, contexte, options.
#[derive(Clone, Debug, Default)]
pub struct Vue {
    pub jetons: Vec<Jeton>,
    pub sacs: Vec<(u8, u16)>,
    pub g: Vec<f32>,
    /// traits de la question posée (sorte de décision, carte source...)
    pub ctx: Vec<u16>,
    /// traits et objets de toutes les options, à la suite ; `fins` : fin de chaque option dans les deux listes
    pub traits: Vec<u16>,
    pub refs: Vec<(u8, u8)>,
    pub fins: Vec<(u32, u32)>,
}

struct Ecrit<'a> {
    g: &'a mut Game,
    moi: usize,
    v: Vue,
    objets: Vec<O>,
    /// objets de la chaîne : (numéro d'item, jeton)
    chaine: Vec<(u32, u8)>,
    /// décalage du rôle des cibles (Repeat : chaque répétition a les siennes)
    decal: u8,
}

impl Ecrit<'_> {
    fn camp(&self, p: Option<usize>) -> u32 {
        match p {
            None => 0,
            Some(p) if p == self.moi => 1,
            _ => 2,
        }
    }

    /// Cette carte est-elle connue du joueur ? (sa main, le plateau, les zones publiques ; pas la main ni les cartes cachées adverses)
    fn connue(&self, o: O) -> bool {
        use crate::game::Zone::*;
        let ob = self.g.o(o);
        if ob.zone == Some(Facedown) && self.g.p[ob.owner].revealed_turn == self.g.turn_no {
            return true; // cartes cachées montrées ce tour
        }
        ob.owner == self.moi && ob.zone != Some(Deck) || !matches!(ob.zone, Some(Hand) | Some(Facedown) | Some(Deck))
    }

    fn jeton(&mut self, o: O, zone: u8, groupe: u8, montre: bool) -> Res<u8> {
        if let Some(i) = self.objets.iter().position(|&x| x == o) {
            return Ok(i as u8);
        }
        if self.objets.len() >= 250 {
            return Ok(0);
        }
        let connue = montre || self.connue(o);
        let c = if connue { carte(self.g.cname(o)) } else { 0 };
        let mut x = [0.0; NX];
        x[NP..].copy_from_slice(&cartes().attrs[c as usize]);
        let plateau = self.g.o(o).zone == Some(crate::game::Zone::Board);
        if plateau && self.g.spec(o).type_ == "Unit" {
            x[0] = self.g.might(o)? as f32 / 5.0;
            x[20] = x[0] - x[NP + 2];
            // mots-clés réels (accordés, équipements, auras), à la place des mots-clés imprimés
            for i in [4usize, 5, 6, 7, 10, 13] {
                x[NP + 15 + i] = self.g.kw_value(o, MOTS[i])?.clamp(0, 4) as f32;
            }
        }
        let tour = self.g.turn_no;
        let moi = self.moi;
        let ob = self.g.o(o);
        x[1] = ob.damage as f32 / 5.0;
        x[2] = ob.exh as u8 as f32;
        x[3] = ob.stunned as u8 as f32;
        x[4] = ob.empowered as u8 as f32;
        x[5] = ob.buff as f32;
        x[6] = ob.token as u8 as f32;
        x[7] = ob.attached.len() as f32;
        x[8] = ob.attached_to.is_some() as u8 as f32;
        x[9] = (ob.ctrl == moi) as u8 as f32;
        x[10] = (ob.owner == moi) as u8 as f32;
        x[11] = (plateau && ob.entered_turn == Some(tour)) as u8 as f32;
        x[12] = (ob.loc == Some(Loc::Bf(0))) as u8 as f32;
        x[13] = matches!(ob.loc, Some(Loc::Bf(i)) if i > 0) as u8 as f32;
        x[14] = (ob.hidden_turn == Some(tour)) as u8 as f32;
        x[15] = 1.0;
        x[19] = ob.prevent as f32 / 3.0;
        x[21] = !ob.abs.is_empty() as u8 as f32;
        self.objets.push(o);
        self.v.jetons.push(Jeton { carte: c, zone, groupe, x });
        Ok((self.objets.len() - 1) as u8)
    }

    /// Jeton sans objet (battlefield, carte de la chaîne).
    fn nom(&mut self, nom: &str, zone: u8, groupe: u8, mien: f32, autre: f32) -> u8 {
        if self.objets.len() >= 250 {
            return 0;
        }
        let c = carte(nom);
        let mut x = [0.0; NX];
        x[NP..].copy_from_slice(&cartes().attrs[c as usize]);
        x[9] = mien;
        x[10] = autre;
        x[15] = 1.0;
        self.objets.push(O(u32::MAX));
        self.v.jetons.push(Jeton { carte: c, zone, groupe, x });
        (self.objets.len() - 1) as u8
    }

    fn etat(&mut self) -> Res<()> {
        let (m, a) = (self.moi, 1 - self.moi);
        let mut f = [0.0f32; NV];
        let mut somme = [[0.0f32; 3]; 2];
        for o in self.g.board.clone() {
            let (c, l) = (self.g.o(o).ctrl, self.g.o(o).loc);
            let q = (c != m) as usize;
            let z = match l {
                Some(Loc::Bf(i)) => 1 + i.min(1),
                _ => 0,
            };
            let i = self.jeton(o, (q * 3 + z) as u8, (q * 3 + z) as u8, false)?;
            somme[q][z] += self.v.jetons[i as usize].x[0].max(0.0);
        }
        for o in self.g.p[m].hand.clone() {
            self.jeton(o, 6, 6, false)?;
        }
        for (p, z) in [(m, 7), (a, 8)] {
            for o in self.g.p[p].champ.clone() {
                self.jeton(o, z, 7, false)?;
            }
            let l = self.g.p[p].legend;
            self.jeton(l, z + 2, 7, false)?;
            for l in self.g.p[p].extra_legends.clone() {
                self.jeton(l, z + 2, 7, false)?;
            }
        }
        for b in 0..self.g.bfs.len() {
            let (n, c) = (self.g.bfs[b].name.clone(), self.g.bfs[b].ctrl);
            self.nom(&n, 11 + b.min(2) as u8, 7, (c == Some(m)) as u8 as f32, (c == Some(a)) as u8 as f32);
            for o in self.g.bfs[b].facedowns.clone() {
                let q = (self.g.o(o).owner != m) as u8;
                self.jeton(o, 14 + 2 * b.min(1) as u8 + q, 7, false)?;
            }
        }
        let ch = self.g.chain.clone();
        let nc = ch.len();
        for (i, it) in ch.into_iter().enumerate() {
            let (n, c, sorte) = (self.nom_item(it), self.g.it(it).ctrl, self.g.it(it).kind);
            let haut = (i + 1 == nc) as u8;
            let j = self.nom(&n, 18 + haut, 7, (c == m) as u8 as f32, (c == a) as u8 as f32);
            self.v.jetons[j as usize].x[5] = (sorte != "spell") as u8 as f32;
            self.chaine.push((self.g.it(it).id, j));
            // qui est visé, et par quel camp ; d'où vient l'effet
            let e = self.g.it(it);
            let vises: Vec<u32> = e.targets.iter().filter_map(|t| t.0).chain(e.chosen.iter().copied()).collect();
            let src = e.src;
            for (u, x) in vises.into_iter().map(|u| (u, 16 + (c != m) as usize)).chain(src.map(|u| (u, 18))) {
                if let Some(k) = self.place(u as i64) {
                    self.v.jetons[k as usize].x[x] = 1.0;
                }
            }
        }
        for (s, l) in [(0, self.g.p[m].deck.clone()), (1, self.g.p[m].trash.clone()), (2, self.g.p[a].trash.clone()), (3, self.g.p[m].banish.clone()), (4, self.g.p[a].banish.clone())] {
            for o in l {
                let c = carte(&self.g.o(o).name);
                self.v.sacs.push((s, c));
            }
        }
        self.v.sacs.sort_unstable(); // l'ordre d'un deck n'est jamais écrit
        let g = &*self.g;
        for (q, p) in [(0usize, m), (1, a)] {
            let pl = &g.p[p];
            let b = q * 30;
            f[b + pl.points.clamp(0, 9) as usize] = 1.0;
            f[b + 10] = pl.points as f32 / g.victory as f32;
            f[b + 11] = pl.runes.len() as f32 / 8.0;
            f[b + 12] = pl.runes.iter().filter(|&&r| !g.r(r).exhausted).count() as f32 / 8.0;
            for (i, d) in DOMAINES.iter().enumerate() {
                f[b + 13 + i] = pl.runes.iter().filter(|&&r| g.r(r).domain == *d).count() as f32 / 4.0;
            }
            f[b + 19] = pl.hand.len() as f32 / 5.0;
            f[b + 20] = pl.deck.len() as f32 / 30.0;
            f[b + 21] = pl.xp.min(20) as f32 / 10.0;
            f[b + 22] = pl.pool_e as f32 / 4.0;
            f[b + 23] = pl.rune_deck.len() as f32 / 12.0;
            f[b + 24] = pl.trash.len() as f32 / 15.0;
            f[b + 25] = g.bfs.iter().filter(|x| x.ctrl == Some(p)).count() as f32;
            f[b + 26] = (pl.deck.len() < 3) as u8 as f32;
            f[b + 27..b + 30].copy_from_slice(&somme[q]);
            let b = 90 + 12 * q;
            f[b] = pl.pool_p.0.iter().map(|x| x.1).sum::<i64>() as f32 / 2.0;
            f[b + 1] = pl.pool_r.iter().map(|x| x.0).sum::<i64>() as f32 / 2.0;
            f[b + 2] = g.finalized[p].len() as f32 / 3.0;
            f[b + 3] = g.spells_played[p] as f32 / 2.0;
            f[b + 4] = g.hist.discarded[p] as f32 / 2.0;
            f[b + 5] = g.hist.drawn[p] as f32 / 3.0;
            if q == 0 {
                for (i, d) in DOMAINES.iter().enumerate() {
                    f[b + 6 + i] = pl.rune_deck.iter().filter(|&&r| g.r(r).domain == *d).count() as f32 / 6.0;
                }
            }
        }
        f[60] = g.turn_no as f32 / 15.0;
        f[61] = (g.tp == m) as u8 as f32;
        f[62] = (g.first == m) as u8 as f32;
        f[63] = nc as f32 / 3.0;
        f[64] = g.passes as f32;
        for i in 0..2.min(g.bfs.len()) {
            let b = &g.bfs[i];
            f[65 + 5 * i] = (b.ctrl == Some(m)) as u8 as f32;
            f[66 + 5 * i] = (b.ctrl == Some(a)) as u8 as f32;
            f[67 + 5 * i] = b.contested.is_some() as u8 as f32;
            f[68 + 5 * i] = b.scored.contains(&m) as u8 as f32;
            f[69 + 5 * i] = b.scored.contains(&a) as u8 as f32;
            f[114 + 2 * i] = (b.contested == Some(m)) as u8 as f32;
            f[115 + 2 * i] = (b.contested == Some(a)) as u8 as f32;
            f[75 + i] = somme[0][i + 1] - somme[1][i + 1];
            f[77 + i] = (somme[0][i + 1] + somme[0][0] > somme[1][i + 1]) as u8 as f32;
            f[79 + i] = (somme[1][i + 1] + somme[1][0] > somme[0][i + 1]) as u8 as f32;
        }
        if let Some(sd) = &g.sd {
            f[81] = 1.0;
            f[82] = sd.combat as u8 as f32;
            f[83] = (sd.attacker == m) as u8 as f32;
            f[84] = sd.passes as f32;
            f[85 + sd.bf.min(1)] = 1.0;
        }
        f[87] = g.extra_turns.len() as f32;
        f[88] = 1.0;
        self.v.g = f.to_vec();
        Ok(())
    }

    fn trait_(&mut self, role: u32, s: &str) {
        self.v.traits.push((hache(role, s) % NF as u32) as u16);
    }

    fn entier(&mut self, role: u32, i: i64) {
        let i = i.clamp(-20, 40);
        self.v.traits.push((hache(role ^ 0x55, "#").wrapping_add((i + 20) as u32 * 0x9e3b) % NF as u32) as u16);
    }

    fn objet(&mut self, role: u8, o: O, montre: bool) -> Res<()> {
        let j = self.jeton(o, 20, 7, montre)?;
        self.v.refs.push((role, j));
        Ok(())
    }

    /// Nom de la carte d'où vient un objet de la chaîne (une capacité porte un nom composé).
    fn nom_item(&self, it: crate::game::ItemId) -> String {
        let e = self.g.it(it);
        if let Some(o) = e.card {
            return self.g.cname(o).to_string();
        }
        match e.src.and_then(|u| self.g.objs.iter().find(|x| x.uid == u)) {
            Some(x) => x.name.to_string(),
            None => e.name.clone(),
        }
    }

    fn place(&self, u: i64) -> Option<u8> {
        self.objets.iter().position(|&o| o.0 != u32::MAX && self.g.o(o).uid as i64 == u).map(|i| i as u8)
    }

    /// uid cité par une option : carte (jeton existant, ou créé si le joueur la connaît : défausse, bannies...) ou rune.
    fn uid(&mut self, role: u8, u: i64) -> Res<bool> {
        if let Some(i) = self.place(u) {
            self.v.refs.push((role, i));
            return Ok(true);
        }
        if let Some(r) = self.g.runes_arena.iter().find(|r| r.uid as i64 == u) {
            let s = format!("rune {} {}", r.domain, r.exhausted);
            self.trait_(40 + role as u32, &s);
            return Ok(true);
        }
        if let Some(i) = self.g.objs.iter().position(|o| o.uid as i64 == u) {
            let j = self.jeton(O(i as u32), 21, 7, false)?;
            self.v.refs.push((role, j));
            return Ok(true);
        }
        Ok(false)
    }

    /// Uids seuls, en liste ou en couples : un rôle par rang (au plus trois).
    fn uids(&mut self, role: u8, x: &Value, r: u32) -> Res<()> {
        let l: Vec<Value> = match x {
            Value::List(l) | Value::Tuple(l) => l.clone(),
            y => vec![y.clone()],
        };
        self.entier(r ^ 0x77, l.len() as i64);
        for (i, y) in l.iter().enumerate() {
            let q = role + i.min(2) as u8;
            match y {
                Value::Int(u) => {
                    if !self.uid(q, *u)? {
                        self.trait_(r, "?");
                    }
                }
                Value::Tuple(c) | Value::List(c) if matches!(c.first(), Some(Value::Int(_))) => {
                    for (k, u) in c.iter().enumerate() {
                        if let Value::Int(u) = u {
                            self.uid(role + (i + k).min(2) as u8, *u)?;
                        }
                    }
                }
                y => self.lire(r.wrapping_add(i as u32), y, 3, false)?,
            }
        }
        Ok(())
    }

    fn item(&mut self, role: u32, id: u32) {
        if let Some(&(_, j)) = self.chaine.iter().find(|x| x.0 == id) {
            self.v.refs.push((15, j));
        } else if let Some(i) = self.g.items.iter().position(|x| x.id == id) {
            let it = crate::game::ItemId(i as u32);
            let s = format!("item {} {}", self.nom_item(it), self.g.it(it).ctrl == self.moi);
            self.trait_(role, &s);
        }
    }

    /// Lit une valeur : textes et nombres deviennent des traits, les cartes des renvois vers leurs jetons.
    fn lire(&mut self, role: u32, v: &Value, prof: usize, montre: bool) -> Res<()> {
        if prof > 5 || self.v.traits.len() > 60_000 {
            return Ok(());
        }
        match v {
            Value::None => self.trait_(role, "None"),
            Value::Bool(b) => self.trait_(role, if *b { "oui" } else { "non" }),
            Value::Int(i) => self.entier(role, *i),
            Value::Float(x) => self.entier(role, *x as i64),
            Value::Str(s) => self.trait_(role, s),
            Value::Obj(o) => self.objet(14, *o, montre)?,
            Value::Rune(r) => {
                let s = format!("rune {} {}", self.g.r(*r).domain, self.g.r(*r).exhausted);
                self.trait_(role, &s);
            }
            Value::Item(i) => {
                let id = self.g.it(*i).id;
                self.item(role, id);
            }
            Value::Loc(Loc::Base) => self.trait_(role, "base"),
            Value::Loc(Loc::Bf(b)) => {
                let c = self.g.bfs.get(*b).and_then(|x| x.ctrl);
                let s = format!("bf{}", self.camp(c));
                self.trait_(role, &s);
                self.trait_(role, ["bf n0", "bf n1", "bf n2"][(*b).min(2)]);
            }
            Value::List(l) | Value::Tuple(l) => {
                for (i, x) in l.iter().take(12).enumerate() {
                    // une quantité compte avec son rang (répartition des dégâts) ; le reste, sans
                    let r = if matches!(x, Value::Int(_)) { role.wrapping_add(7919 * i as u32) } else { role };
                    self.lire(r, x, prof + 1, montre)?;
                }
            }
            Value::Map(m) => {
                for (k, x) in m.0.iter().take(12) {
                    self.cle(role, k, x, prof + 1, montre)?;
                }
            }
            Value::Opt(o) => {
                self.lire(role ^ 0x31, &o.value, prof + 1, montre)?;
                self.lire(role, &o.obj, prof + 1, montre)?;
                // le libellé change avec la langue de la table : seulement s'il n'y a rien d'autre pour distinguer l'option
                if matches!(o.value, Value::None | Value::Fn(_)) && o.obj.is_none() {
                    self.trait_(role, &o.label);
                }
            }
            Value::Fn(f) => self.trait_(role, f.1),
        }
        Ok(())
    }

    fn cle(&mut self, role: u32, k: &str, x: &Value, prof: usize, montre: bool) -> Res<()> {
        let r = role.wrapping_mul(31).wrapping_add(hache(3, k));
        if k == "reps" {
            if let Value::List(l) | Value::Tuple(l) = x {
                for y in l.iter().take(3) {
                    self.decal = (self.decal + 3).min(6);
                    self.lire(r, y, prof, montre)?;
                }
                self.decal = 0;
                return Ok(());
            }
        }
        if k.starts_with("tg") {
            let d = if k == "tg" { self.decal } else { 3 };
            return self.uids(2 + d, x, r);
        }
        if CLES_UID.contains(&k) && !matches!(x, Value::Bool(_)) {
            return self.uids(if hache(5, k) % 2 == 0 { 8 } else { 11 }, x, r);
        }
        if k.starts_with("item") {
            if let Value::Int(i) = x {
                self.item(r, *i as u32);
                return Ok(());
            }
        }
        self.lire(r, x, prof, montre)
    }

    fn option(&mut self, v: &Value, sorte: &str) -> Res<()> {
        self.decal = 0;
        if QUESTIONS_UID.contains(&sorte) {
            return self.uids(11, if let Value::Opt(o) = v { &o.value } else { v }, 23);
        }
        if let Value::Tuple(l) = v {
            if let Some(Value::Str(verbe)) = l.first() {
                let verbe = verbe.clone();
                self.trait_(1, &verbe);
                let role = hache(9, &verbe);
                for (i, x) in l.iter().enumerate().skip(1) {
                    match x {
                        Value::Int(u) if i == 1 => {
                            if !self.uid(0, *u)? {
                                self.entier(role, 99);
                            }
                        }
                        Value::Tuple(us) if i == 1 && &*verbe == "move" => {
                            for u in us {
                                self.uid(1, u.int())?;
                            }
                            self.entier(role ^ 5, us.len() as i64);
                        }
                        // pouvoir de légende : (« legend », rang)
                        Value::Tuple(c) if i == 1 && c.first().is_some_and(|y| y.opt_str() == Some("legend")) => {
                            let k = c.get(1).and_then(|y| y.opt_int()).unwrap_or(0) as usize;
                            let pl = &self.g.p[self.moi];
                            let l = if k == 0 { pl.legend } else { *pl.extra_legends.get(k - 1).unwrap_or(&pl.legend) };
                            self.objet(0, l, false)?;
                            self.entier(role ^ 9, k as i64);
                        }
                        x => self.lire(role.wrapping_add(i as u32), x, 1, false)?,
                    }
                }
                return Ok(());
            }
        }
        // réponse à une question : les cartes proposées au joueur lui sont montrées
        self.lire(17, v, 0, true)
    }
}

/// La décision `sorte` du joueur `moi`, avec ses options.
pub fn vue(g: &mut Game, moi: usize, sorte: &str, options: &[Value], ctx: Option<&Map>) -> Res<Vue> {
    let mut e = Ecrit { g, moi, v: Vue::default(), objets: vec![], chaine: vec![], decal: 0 };
    e.etat()?;
    e.trait_(2, sorte);
    if let Some(c) = ctx {
        for (k, x) in c.0.iter().filter(|(k, _)| !matches!(&**k, "plans" | "need" | "top" | "chosen")) {
            // la carte dont on demande le sort (Predict, Vision...) est montrée au joueur
            e.cle(hache(4, sorte), k, x, 2, &**k == "card")?;
        }
    }
    if let Some(i) = e.g.resolving {
        let s = format!("résout {}", e.nom_item(i));
        e.trait_(3, &s);
    }
    // effets actifs (réductions, interdictions, permissions) et leur camp
    let effets: Vec<String> = e.g.effects.iter().take(12).map(|x| format!("effet {} {}", x.d.g("kind").opt_str().unwrap_or("?"), e.camp(x.d.g("pid").opt_int().map(|p| p as usize)))).collect();
    for s in effets {
        e.trait_(4, &s);
    }
    // les traits du contexte valent pour toutes les options ; ses objets deviennent les cartes nommées
    e.v.ctx = std::mem::take(&mut e.v.traits);
    for (_, j) in std::mem::take(&mut e.v.refs) {
        let c = e.v.jetons[j as usize].carte;
        e.v.ctx.push((hache(6, "").wrapping_add(c as u32 * 0x9e3b) % NF as u32) as u16);
    }
    e.v.ctx.iter_mut().for_each(|c| *c %= NC as u16);
    for o in options {
        e.option(o, sorte)?;
        let f = (e.v.traits.len() as u32, e.v.refs.len() as u32);
        e.v.fins.push(f);
    }
    Ok(e.v)
}

impl Vue {
    /// Options que le réseau ne peut pas distinguer d'une autre (mêmes traits et mêmes cartes citées).
    pub fn confondues(&self) -> Vec<usize> {
        let mut vus = std::collections::BTreeSet::new();
        let (mut d, mut r, mut out) = (0, 0, vec![]);
        for (i, &(a, b)) in self.fins.iter().enumerate() {
            let (mut t, mut c) = (self.traits[d..a as usize].to_vec(), self.refs[r..b as usize].to_vec());
            t.sort_unstable();
            c.sort_unstable();
            if !vus.insert((t, c)) {
                out.push(i);
            }
            (d, r) = (a as usize, b as usize);
        }
        out
    }
}
