//! T-08 (copie de travail seulement) : décisions d'Akali (joueur 0), audit par fins de partie simulées.
//!   script <decks.json> <dossier> <graine0> <i0> <i1> <procs> <joueur A> <joueur B>
//!     parties identiques à `banc_deck` (graine0 + i, 8 adversaires) ; écrit <graine>.txt, .script, .dec (une ligne JSON par décision)
//!   audit  <decks.json> <dossier> <positions.txt> <procs> <fini> <tri> <neufs> <joueur des fins>
//!     positions : « graine n » ou « graine n i,j,... » (indices d'options à comparer au coup joué ; sinon toutes).
//!     tri : mondes par option (puis x3 sur les 4 meilleures) ; neufs : mondes neufs pour le coup joué et la meilleure option.
mod commun;
use riftbound::ai::{counters, determinize, set_counters};
use riftbound::game::{Agent, Agents, Counters, Decision, Game, Res, O};
use riftbound::outils::commun::args::arg;
use riftbound::outils::pool;
use riftbound::outils::valeur::Glouton;
use riftbound::pyrandom::PyRandom;
use riftbound::replay::describe;
use riftbound::train::TDeck;
use riftbound::value::{Loc, Map, Value};
use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

const ADV: &str = "Vex;Evelynn;Nasus;Kai'Sa;Lillia;Rengar;Diana;Irelia";

#[derive(Clone)]
struct Rec {
    a: Box<dyn Agent>,
    log: Arc<Mutex<Vec<String>>>,
    dec: Arc<Mutex<Vec<String>>>,
    moi: usize,
}

fn unites(g: &mut Game, p: usize) -> String {
    let mut v = vec![];
    for u in g.units(Some(p), None) {
        let l = match g.o(u).loc { Some(Loc::Bf(b)) => b as i64, _ => -1 };
        let m = g.might(u).unwrap_or(0);
        let att: Vec<String> = g.o(u).attached.iter().filter_map(|&x| g.obj(x)).map(|x| g.cname(x).to_string()).collect();
        let o = g.o(u);
        v.push(format!("[{:?},{l},{m},{},{},{},{},{},{:?}]", g.cname(u), o.damage, o.exh as u8, o.stunned as u8, o.empowered as u8, o.uid, att));
    }
    format!("[{}]", v.join(","))
}

fn etat(g: &mut Game, d: &Decision, n: usize) -> String {
    let pret = |g: &Game, p: usize| g.p[p].runes.iter().filter(|&&r| !g.r(r).exhausted).count();
    let mut main: Vec<String> = g.p[0].hand.iter().map(|&c| g.cname(c).to_string()).collect();
    main.sort();
    let (u0, u1) = (unites(g, 0), unites(g, 1));
    let bfs: Vec<String> = g.bfs.iter().map(|b| format!("[{:?},{},{},{}]", b.name, b.ctrl.map_or(-1, |x| x as i64), b.facedowns.len(), b.scored.contains(&0) as u8)).collect();
    let opts: Vec<String> = d.options.as_ref().unwrap().iter().map(|a| format!("{:?}", describe(g, a, 0, None))).collect();
    let kinds: Vec<String> = d.options.as_ref().unwrap().iter().map(|a| format!("{:?}", a.list()[0].str())).collect();
    let sd = g.sd.as_ref().map_or("null".into(), |s| format!("[{},{},{},{:?}]", s.bf, s.combat as u8, s.attacker, s.stage));
    let ch: Vec<String> = g.chain.iter().map(|&i| format!("[{:?},{}]", g.it(i).name, g.it(i).ctrl)).collect();
    let leg = g.p[0].legend;
    let pp: i64 = g.p[0].pool_p.0.iter().map(|x| x.1 as i64).sum();
    format!(
        "{{\"n\":{n},\"l\":{},\"k\":{:?},\"tp\":{},\"t\":{},\"pts\":[{},{}],\"rp\":[{},{}],\"rt\":[{},{}],\"pe\":{},\"pp\":{pp},\"main\":{:?},\"mainadv\":{},\"legexh\":{},\"legemp\":{},\"u0\":{u0},\"u1\":{u1},\"bf\":[{}],\"sd\":{sd},\"ch\":[{}],\"kinds\":[{}],\"opts\":[{}]",
        g.lines.len(), d.kind, g.tp, g.turn_no, g.p[0].points, g.p[1].points, pret(g, 0), pret(g, 1), g.p[0].runes.len(), g.p[1].runes.len(),
        g.p[0].pool_e, main, g.p[1].hand.len(), g.o(leg).exh as u8, g.o(leg).empowered as u8, bfs.join(","), ch.join(","), kinds.join(","), opts.join(",")
    )
}

impl Agent for Rec {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        let r = self.a.choose(g, pid, kind, options, ctx)?;
        if g.logging {
            self.log.lock().unwrap().push(format!("C{r}"));
        }
        Ok(r)
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        let m = self.a.mulligan(g, pid)?;
        let ix: Vec<String> = m.iter().map(|x| g.p[pid].hand.iter().position(|y| y == x).unwrap().to_string()).collect();
        self.log.lock().unwrap().push(format!("M{}", ix.join(",")));
        Ok(m)
    }
    fn start(&mut self, g: &mut Game) {
        self.a.start(g)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        let n = self.log.lock().unwrap().len();
        let o = d.options.as_ref().unwrap();
        let e = (self.moi == 0 && (o.len() > 1 || d.kind == "main")).then(|| {
            let n0 = counters(g);
            let mut c = g.clone_game();
            let e = etat(&mut c, d, n);
            set_counters(g, n0);
            e
        });
        // OMBRES="nom:clé=nombre,...;..." (réactions) et OMBRES_MAIN (coups du tour) : ce que choisirait, ici, la même IA avec d'autres
        // réglages (« n » = mondes) et d'autres tirages ; sans effet sur la partie
        let mut ombres = vec![];
        if self.moi == 0 && o.len() > 1 {
            let v = std::env::var(if d.kind == "main" { "OMBRES_MAIN" } else { "OMBRES" }).unwrap_or_default();
            for (j, x) in v.split(';').filter(|x| !x.is_empty()).enumerate() {
                let (nom, regl) = x.split_once(':').unwrap();
                let mut b = self.a.clone_box();
                let sa = b.as_any().and_then(|z| z.downcast_mut::<riftbound::ai::SearchAgent>()).expect("SearchAgent");
                let mut cfg = (*sa.cfg).clone();
                for kv in regl.split(',').filter(|x| !x.is_empty()) {
                    let (c, v) = kv.split_once('=').unwrap();
                    let v: f64 = v.parse().unwrap();
                    if c == "n" { sa.samples = v as usize } else { cfg.set(c, riftbound::ai::CfgV::Num(v)) }
                }
                sa.cfg = Arc::new(cfg);
                sa.rng = PyRandom::new((n * 1000 + j) as i128 + 77);
                if d.kind == "main" { sa.tplan = None }
                let n0 = counters(g);
                let mut c = g.clone_game();
                c.agents = Agents(g.agents.0.iter().map(|x| x.clone_box()).collect());
                let r = sa.decide(&mut c, d)?;
                set_counters(g, n0);
                ombres.push(format!("{nom:?}:{}", o.iter().position(|y| *y == r).unwrap()));
            }
        }
        let a = self.a.decide(g, d)?;
        let i = o.iter().position(|x| *x == a).expect("coup hors liste");
        if let Some(e) = e {
            self.dec.lock().unwrap().push(format!("{e},\"omb\":{{{}}},\"i\":{i}}}", ombres.join(",")));
        }
        self.log.lock().unwrap().push(format!("D{i}"));
        Ok(a)
    }
    fn every_choice(&self) -> bool {
        self.a.every_choice()
    }
    fn wide_choice(&self, c: &str) -> bool {
        self.a.wide_choice(c)
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

/// Rejoue un script.
#[derive(Clone)]
struct Rejeu(Arc<Mutex<VecDeque<String>>>);
impl Rejeu {
    fn pop(&self, c: char) -> String {
        let x = self.0.lock().unwrap().pop_front().expect("script fini");
        assert!(x.starts_with(c), "script : {x} au lieu de {c}");
        x[1..].to_string()
    }
}
impl Agent for Rejeu {
    fn choose(&mut self, _g: &mut Game, _p: usize, _k: &str, _o: &[Value], _c: &Map) -> Res<usize> {
        Ok(self.pop('C').parse().unwrap())
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        Ok(self.pop('M').split(',').filter(|x| !x.is_empty()).map(|x| g.p[pid].hand[x.parse::<usize>().unwrap()]).collect())
    }
    fn decide(&mut self, _g: &mut Game, d: &Decision) -> Res<Value> {
        Ok(d.options.as_ref().unwrap()[self.pop('D').parse::<usize>().unwrap()].clone())
    }
    fn wide_choice(&self, c: &str) -> bool {
        c == "Star-Crossed"
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

/// Même tirage que `banc_deck` : graine0 multiple de 8 attendu (adversaire = i % 8, premier = (i / 8) % 2).
fn partie(s0: i64, graine: i64, deck: &TDeck, advs: &[(String, TDeck)]) -> ([TDeck; 2], usize, usize) {
    let i = graine - s0;
    let mut r = PyRandom::new(graine as i128 * 104729);
    let tire = |x: &TDeck, r: &mut PyRandom| {
        let mut b = x.battlefields.clone();
        b.sort();
        x.with_bf(r.choice(&b))
    };
    let o = (i % 8) as usize;
    let a = tire(deck, &mut r);
    let b = tire(&advs[o].1, &mut r);
    ([a, b], ((i / 8) % 2) as usize, o)
}

fn s0(dossier: &str) -> i64 {
    std::fs::read_to_string(format!("{dossier}/graine0")).expect("graine0").trim().parse().unwrap()
}

fn position(dossier: &str, graine: i64, n: usize, deck: &TDeck, advs: &[(String, TDeck)]) -> (Game, Decision, usize) {
    let (decks, premier, _) = partie(s0(dossier), graine, deck, advs);
    let t = std::fs::read_to_string(format!("{dossier}/{graine}.script")).expect("script");
    let q: VecDeque<String> = t.split_whitespace().map(|x| x.to_string()).collect();
    let total = q.len();
    let joue: usize = q[n][1..].parse().unwrap();
    let q = Arc::new(Mutex::new(q));
    let ag: Vec<Box<dyn Agent>> = (0..2).map(|_| Box::new(Rejeu(q.clone())) as Box<dyn Agent>).collect();
    let listes = [decks[0].list(), decks[1].list()];
    let mut g = Game::new(&listes, ag, Some(premier), graine as i128, true, riftbound::spec::VICTORY as i64, Arc::new(Counters::default()));
    loop {
        let d = g.advance(false).expect("partie finie avant la position");
        if total - q.lock().unwrap().len() == n {
            return (g, d, joue);
        }
        let mut a = g.agents[d.player].clone_box();
        let x = a.decide(&mut g, &d).unwrap();
        g.apply(&x);
    }
}

/// Fin de partie dans le monde `w` : le coup imposé, puis les joueurs `vf` des deux côtés. 1 = victoire du joueur 0.
/// `vt` : joueurs (moi, adversaire) qui finissent d'abord le tour en cours, sinon `vf` tout de suite.
fn fin(g0: &Game, a: &Value, graine: i64, w: i64, vf: &str, vt: Option<&([TDeck; 2], usize, String, String)>) -> f64 {
    let n0 = counters(g0);
    let mut c = g0.clone_game();
    let trace = std::env::var("TRACE").is_ok();
    c.logging = trace;
    let l0 = c.lines.len();
    determinize(&mut c, 0, &mut PyRandom::new((graine * 1009 + w * 7919) as i128));
    c.rng = PyRandom::new((graine * 3 + w * 104_723) as i128);
    c.agents = Agents((0..2).map(|q| Box::new(Glouton::new((graine + w * 613) as i128 * 2 + q, vf, 0.0)) as Box<dyn Agent>).collect());
    let rapides = std::mem::take(&mut c.agents.0);
    let mut fini = vt.is_none();
    c.agents = Agents(match vt {
        Some((d, p, x, y)) => commun::joueurs(graine + 9_000_000 + w * 1000, d.clone(), *p, [x, y]),
        None => rapides.iter().map(|x| x.clone_box()).collect(),
    });
    let t0 = c.turn_no;
    c.apply(a);
    for _ in 0..4000 {
        let Some(d) = c.advance(false) else { break };
        if !fini && c.turn_no != t0 {
            fini = true;
            c.agents = Agents(rapides.iter().map(|x| x.clone_box()).collect());
        }
        let ph = c.agents[d.player].clone_box();
        let mut x = std::mem::replace(&mut c.agents[d.player], ph);
        let r = x.decide(&mut c, &d);
        c.agents[d.player] = x;
        match r {
            Ok(r) => c.apply(&r),
            Err(_) => break,
        }
    }
    set_counters(g0, n0);
    if trace {
        println!("##### monde {w}\n{}", c.lines[l0..].join("\n"));
    }
    match c.winner { Some(0) => 1.0, Some(1) => 0.0, _ => 0.5 }
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let deck = commun::lire_decks(&a[1]).remove(0).1;
    let advs = commun::adversaires(ADV);
    let dos = a[2].clone();
    eprintln!("moteur {}", riftbound::outils::version::engine_md5());
    if a[0] == "script" {
        let (g0, i0, i1): (i64, i64, i64) = (arg(&a, 3, "graine0"), arg(&a, 4, "i0"), arg(&a, 5, "i1"));
        let pr: usize = a[6].parse().unwrap();
        std::fs::write(format!("{dos}/graine0"), g0.to_string()).unwrap();
        let t: Vec<i64> = (i0..i1).map(|i| g0 + i).filter(|i| !std::path::Path::new(&format!("{dos}/{i}.dec")).exists()).collect();
        pool::imap(pr, &t, |&graine| {
            let (decks, premier, o) = partie(g0, graine, &deck, &advs);
            let (log, dec) = (Arc::new(Mutex::new(vec![])), Arc::new(Mutex::new(vec![])));
            let listes = [decks[0].list(), decks[1].list()];
            let ag: Vec<Box<dyn Agent>> = commun::joueurs(graine, decks, premier, [&a[7], &a[8]]).into_iter().enumerate()
                .map(|(m, x)| Box::new(Rec { a: x, log: log.clone(), dec: dec.clone(), moi: m }) as Box<dyn Agent>).collect();
            let g = riftbound::agents::play_game(&listes, ag, graine as i128, Some(premier), true, usize::MAX);
            std::fs::write(format!("{dos}/{graine}.txt"), g.lines.join("\n")).unwrap();
            std::fs::write(format!("{dos}/{graine}.script"), log.lock().unwrap().join(" ")).unwrap();
            let mut t = dec.lock().unwrap().clone();
            t.push(format!("{{\"fin\":{},\"adv\":{:?},\"premier\":{premier},\"tours\":{},\"pts\":[{},{}]}}", g.winner.unwrap_or(-1), advs[o].0, g.turn_no, g.p[0].points, g.p[1].points));
            std::fs::write(format!("{dos}/{graine}.dec"), t.join("\n")).unwrap();
        }, |_, _| true);
        return;
    }
    let pos: Vec<(i64, usize, Vec<usize>)> = std::fs::read_to_string(&a[3]).unwrap().lines().filter(|l| !l.trim().is_empty())
        .map(|l| {
            let x: Vec<&str> = l.split_whitespace().collect();
            (x[0].parse().unwrap(), x[1].parse().unwrap(), x.get(2).map_or(vec![], |v| v.split(',').map(|y| y.parse().unwrap()).collect()))
        }).collect();
    let pr: usize = a[4].parse().unwrap();
    let (tri, neufs): (i64, i64) = (a[5].parse().unwrap(), a[6].parse().unwrap());
    let vf = a[7].clone();
    let vt: Option<(String, String)> = a.get(8).map(|x| (x.clone(), a[9].clone()));
    pool::imap(pr, &pos, |(graine, n, alt)| {
        let h = std::time::Instant::now();
        let (g0, d, joue) = position(&dos, *graine, *n, &deck, &advs);
        let opts = d.options.clone().unwrap();
        let vt = vt.as_ref().map(|(x, y)| {
            let (decks, premier, _) = partie(s0(&dos), *graine, &deck, &advs);
            (decks, premier, x.clone(), y.clone())
        });
        let mut cand: Vec<usize> = if alt.is_empty() { (0..opts.len()).collect() } else { alt.clone() };
        if !cand.contains(&joue) {
            cand.push(joue);
        }
        let mut tot = vec![0.0; opts.len()];
        let mut nb = vec![0i64; opts.len()];
        let lance = |i: usize, w0: i64, w1: i64, tot: &mut [f64], nb: &mut [i64]| {
            for w in w0..w1 {
                tot[i] += fin(&g0, &opts[i], *graine, w, &vf, vt.as_ref());
                nb[i] += 1;
            }
        };
        let best;
        if cand.len() == 2 {
            best = *cand.iter().find(|&&x| x != joue).unwrap();
        } else {
            for &i in &cand {
                lance(i, 0, tri, &mut tot, &mut nb);
            }
            cand.sort_by(|&x, &y| tot[y].total_cmp(&tot[x]).then(x.cmp(&y)));
            let mut fin4: Vec<usize> = cand.iter().copied().take(4).collect();
            if !fin4.contains(&joue) {
                fin4.push(joue);
            }
            for &i in &fin4 {
                lance(i, tri, 4 * tri, &mut tot, &mut nb);
            }
            fin4.sort_by(|&x, &y| tot[y].total_cmp(&tot[x]).then((x != joue).cmp(&(y != joue))).then(x.cmp(&y)));
            if fin4[0] != joue {
                best = fin4[0];
            } else {
                best = joue;
            }
        }
        let (mut dif, mut vj, mut vb) = (vec![], 0.0, 0.0);
        if best != joue {
            for w in 1000..1000 + neufs {
                let (x, y) = (fin(&g0, &opts[joue], *graine, w, &vf, vt.as_ref()), fin(&g0, &opts[best], *graine, w, &vf, vt.as_ref()));
                vj += x;
                vb += y;
                dif.push(y - x);
            }
        }
        let k = dif.len().max(1) as f64;
        let m = dif.iter().sum::<f64>() / k;
        let et = (dif.iter().map(|x| (x - m) * (x - m)).sum::<f64>() / (k - 1.0).max(1.0) / k).sqrt();
        let tr: Vec<String> = (0..opts.len()).map(|i| if nb[i] == 0 { "null".into() } else { format!("{:.2}", tot[i] / nb[i] as f64) }).collect();
        format!("{{\"g\":{graine},\"n\":{n},\"joue\":{joue},\"best\":{best},\"vj\":{:.3},\"vb\":{:.3},\"d\":{m:.4},\"et\":{et:.4},\"tri\":[{}],\"s\":{:.1}}}", vj / k, vb / k, tr.join(","), h.elapsed().as_secs_f64())
    }, |_, o| { println!("{o}"); true });
}
