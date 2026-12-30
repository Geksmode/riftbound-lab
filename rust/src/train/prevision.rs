//! Prévision de combat (2026-12-21) : « si personne ne joue plus rien, qui meurt, qui garde le battlefield ? ».
//!
//! Le vrai moteur joue la suite sur une COPIE : le coup préparé s'il y en a un, puis chacun passe jusqu'à la fin du combat
//! et des déclenchements qui le suivent. Rien n'est approximé et la partie réelle n'est pas touchée : elle est seulement
//! lue (`&St`), la copie a ses propres compteurs d'identifiants, son propre hasard et ses propres agents.
//!
//! Aucune fuite : avant de jouer, la copie est « brouillée » (`scramble`). Les cartes que le joueur ne voit pas (main,
//! deck et cartes cachées de l'adversaire, ordre de son propre deck, ordre des runes) sont triées par nom puis mélangées
//! avec une graine fixe : le résultat est une fonction de ce que le joueur voit et de la liste des cartes non vues,
//! jamais de l'endroit où elles sont vraiment. Plusieurs brouillages sont joués ; ce qui change de l'un à l'autre n'est
//! pas annoncé.
//!
//! Choix en route (répartition des dégâts, cible, « tu peux »…) : toutes les réponses légales sont essayées, dans la limite
//! de `BUDGET` rejeux ; seul ce qui est vrai dans TOUTES les branches est annoncé, le reste « dépend » (`dep`). Une carte
//! révélée ou regardée arrête la branche : ce qui suit est inconnu.
#[allow(unused_imports)]
use super::*;

/// rejeux par brouillage
const BUDGET: usize = 40;
/// brouillages : 2, et 2 de plus si une pioche a lieu en route
const WORLDS: usize = 2;

/// Fin d'un rejeu : gain de points de chaque joueur, gagnant, contrôleur du battlefield (il peut changer après le combat,
/// quand un déclenchement tue la dernière unité).
type Fin = ([i64; 2], Option<i64>, Option<usize>);

/// Ce qui s'est passé pendant un rejeu.
#[derive(Clone, Default)]
struct Obs {
    bf: usize,
    me: usize,
    /// cartes dans les deux decks au départ, pioches depuis
    deck0: usize,
    draws: usize,
    /// un combat a commencé sur ce battlefield
    combat: bool,
    /// attaquant de ce combat
    att: usize,
    /// unités mortes (uid)
    dead: BTreeSet<u32>,
    /// fin du combat : (contrôleur, l'attaquant est rappelé à sa base)
    end: Option<(Option<usize>, bool)>,
    /// question posée au-delà des réponses données : (joueur, nombre d'options)
    ask: Option<(usize, usize)>,
    /// une carte cachée est entrée en jeu (révélée, regardée, brûlée…) : la suite est inconnue
    hidden: bool,
    /// rejeu terminé
    done: Option<Fin>,
}

impl Obs {
    fn stopped(&self) -> bool {
        self.ask.is_some() || self.hidden
    }
}

thread_local! {
    static OBS: RefCell<Option<Obs>> = const { RefCell::new(None) };
}

fn deck_n(g: &Game) -> usize {
    g.p[0].deck.len() + g.p[1].deck.len()
}

/// Appelé par `tg_emit` à chaque évènement ; vrai si une prévision est en cours dans ce fil (l'évènement est alors celui
/// de la copie : rien ne va dans l'état de la table).
pub(super) fn observe(g: &Game, ev: &str, info: &Map) -> bool {
    OBS.with(|o| {
        let mut o = o.borrow_mut();
        let Some(o) = o.as_mut() else { return false };
        if o.stopped() {
            return true;
        }
        match ev {
            "draw" => o.draws += 1,
            "look" | "reveal" | "reveal_hand" | "burn" => o.hidden = true,
            "discard" if info.g("pid").int() as usize != o.me => o.hidden = true,
            _ => {}
        }
        // une carte a quitté un deck sans être piochée
        if deck_n(g) + o.draws < o.deck0 {
            o.hidden = true;
        }
        if o.hidden {
            return true;
        }
        match ev {
            "combat_start" if info.g("bf").int() as usize == o.bf => {
                o.combat = true;
                o.att = g.sd.as_ref().map(|s| s.attacker).unwrap_or(0);
            }
            "die" => {
                let i = info.g("info");
                let x = i.map().g("obj").obj();
                if g.spec(x).type_ == "Unit" {
                    o.dead.insert(g.o(x).uid);
                }
            }
            "combat_end" if o.combat && o.end.is_none() && info.g("bf").int() as usize == o.bf => {
                let ctrl = g.bfs[o.bf].ctrl;
                let att = o.att;
                let back = ctrl != Some(att)
                    && info.g("members").list().iter().any(|m| {
                        let u = m.obj();
                        g.on_board(u) && g.o(u).ctrl == att
                    });
                o.end = Some((ctrl, back));
            }
            _ => {}
        }
        true
    })
}

/// Les deux joueurs de la copie : réponses imposées, puis la question suivante arrête le rejeu. `every_choice` : tous les
/// choix légaux sont proposés, comme à un humain.
#[derive(Clone)]
struct Oracle {
    script: Arc<Vec<usize>>,
    k: Arc<std::sync::atomic::AtomicUsize>,
}

impl Agent for Oracle {
    fn choose(&mut self, _g: &mut Game, pid: usize, _kind: &str, options: &[Value], _ctx: &Map) -> Res<usize> {
        let k = self.k.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        match self.script.get(k) {
            Some(&i) if i < options.len() => Ok(i),
            _ => {
                OBS.with(|o| {
                    if let Some(o) = o.borrow_mut().as_mut() {
                        if o.ask.is_none() {
                            o.ask = Some((pid, options.len()));
                        }
                    }
                });
                Err(GameOver)
            }
        }
    }
    fn every_choice(&self) -> bool {
        true
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

/// Copie de la partie, sans rien de partagé avec elle.
fn copy(g: &Game) -> Game {
    let mut c = g.clone_game();
    let n = Counters::default();
    let ord = std::sync::atomic::Ordering::Relaxed;
    n.obj.store(g.counters.obj.load(ord), ord);
    n.item.store(g.counters.item.load(ord), ord);
    c.counters = Arc::new(n);
    c.tg = Some(Box::default());
    c
}

/// Remplace tout ce que `me` ne voit pas par un tirage qui n'en dépend pas (brouillage n° `world`).
fn scramble(g: &mut Game, me: usize, world: usize) {
    let opp = 1 - me;
    let mut r = PyRandom::new(world as i128 * 7919 + 17);
    // main, deck et cartes cachées de l'adversaire : les noms sont redistribués entre ces cartes
    let mut slots: Vec<O> = g.p[opp].hand.iter().chain(g.p[opp].deck.iter()).copied().collect();
    for b in &g.bfs {
        slots.extend(b.facedowns.iter().copied().filter(|&c| g.o(c).owner == opp));
    }
    // deck du joueur : l'ordre, sauf les cartes du dessus qu'il a vues (Predict, Vision)
    let known = g.p[me].deck.iter().take_while(|&&c| g.p[me].seen.contains(&g.o(c).uid)).count();
    let mine: Vec<O> = g.p[me].deck[known..].to_vec();
    for s in [slots, mine] {
        let mut names: Vec<String> = s.iter().map(|&c| g.o(c).name.to_string()).collect();
        names.sort();
        r.shuffle(&mut names);
        for (c, n) in s.into_iter().zip(names) {
            g.o_mut(c).name = n.into();
        }
    }
    for p in 0..2 {
        let rs = g.p[p].rune_deck.clone();
        let mut ds: Vec<String> = rs.iter().map(|&x| g.r(x).domain.clone()).collect();
        ds.sort();
        r.shuffle(&mut ds);
        for (x, d) in rs.into_iter().zip(ds) {
            g.r_mut(x).domain = d;
        }
    }
    g.zone_listen = true; // les noms ont changé de place : cache des cartes qui écoutent depuis une zone
    g.rng = PyRandom::new(world as i128 + 1);
}

/// Un rejeu : `act` puis tout le monde passe, avec les réponses `script`.
fn replay_once(base: &Game, act: Option<&Value>, bf: usize, me: usize, script: &[usize]) -> Obs {
    let mut g = copy(base);
    let or = Oracle { script: Arc::new(script.to_vec()), k: Arc::default() };
    g.agents = crate::game::Agents(vec![Box::new(or.clone()), Box::new(or)]);
    let pts0 = [g.p[0].points, g.p[1].points];
    let sd = g.sd.as_ref().filter(|s| s.combat && s.bf == bf);
    let o0 = Obs { bf, me, deck0: deck_n(&g), combat: sd.is_some(), att: sd.map(|s| s.attacker).unwrap_or(0), ..Obs::default() };
    OBS.with(|o| *o.borrow_mut() = Some(o0));
    let cur = || OBS.with(|o| o.borrow().as_ref().unwrap().clone());
    let pass = Value::Tuple(vec!["pass".into()]);
    let mut ended = false;
    if let Some(a) = act {
        g.apply(a);
    }
    for _ in 0..400 {
        if cur().stopped() {
            break;
        }
        let d = g.advance(true);
        let o = cur();
        if o.stopped() {
            break;
        }
        match d {
            // fin de la partie, ou retour à la phase principale (tout autre showdown ouvert entre-temps est joué aussi)
            None => ended = g.winner.is_some(),
            Some(d) if d.kind == "main" => ended = true,
            Some(_) => {
                g.apply(&pass);
                continue;
            }
        }
        break;
    }
    let mut o = OBS.with(|o| o.borrow_mut().take()).unwrap();
    if ended && !o.stopped() {
        o.done = Some(([g.p[0].points - pts0[0], g.p[1].points - pts0[1]], g.winner, g.bfs[bf].ctrl));
    }
    o
}

/// Ce qui est vrai dans toutes les branches (`sure`, `end`, `pts`), et ce qui a pu les séparer.
#[derive(Clone)]
struct Eval {
    sure: BTreeSet<u32>,
    poss: BTreeSet<u32>,
    end: Option<(Option<usize>, bool)>,
    done: Option<Fin>,
    combat: bool,
    draws: bool,
    /// tout est connu : aucune branche coupée
    full: bool,
    dep: BTreeSet<&'static str>,
}

impl Eval {
    fn of(o: Obs) -> Eval {
        Eval {
            sure: o.dead.clone(),
            poss: o.dead,
            end: o.end,
            full: o.done.is_some(),
            done: o.done,
            combat: o.combat,
            draws: o.draws > 0,
            dep: BTreeSet::new(),
        }
    }
    fn same(&self, e: &Eval) -> bool {
        self.sure == e.sure && self.poss == e.poss && self.end == e.end && self.done == e.done && self.full == e.full
    }
    fn merge(&mut self, e: Eval) {
        self.sure = self.sure.intersection(&e.sure).copied().collect();
        self.poss.extend(e.poss);
        if self.end != e.end {
            self.end = None;
        }
        if self.done != e.done {
            self.done = None;
        }
        self.combat |= e.combat;
        self.draws |= e.draws;
        self.full &= e.full;
        self.dep.extend(e.dep);
    }
}

fn explore(run: &dyn Fn(&[usize]) -> Obs, me: usize, script: &mut Vec<usize>, left: &mut usize) -> Eval {
    *left = left.saturating_sub(1);
    let o = run(script);
    let (ask, hidden) = (o.ask, o.hidden);
    let mut here = Eval::of(o);
    if hidden {
        here.dep.insert("hid");
        return here;
    }
    let Some((pid, n)) = ask else { return here };
    let who = if pid == me { "me" } else { "opp" };
    if n > *left {
        here.dep.insert(who); // trop de possibilités : seul ce qui précède la question est certain
        return here;
    }
    let mut out: Option<Eval> = None;
    for i in 0..n {
        script.push(i);
        let e = explore(run, me, script, left);
        script.pop();
        match &mut out {
            None => out = Some(e),
            Some(x) => {
                if !x.same(&e) {
                    x.dep.insert(who);
                }
                x.merge(e);
            }
        }
    }
    out.unwrap()
}

/// `preview(i)` : i = indice du déplacement préparé (décision de phase principale), ou rien pendant un showdown de combat.
/// `null` : pas de prévision ici (pas de combat, question en cours, tour de l'IA, duel).
pub(super) fn preview(i: &Json) -> Result<String, String> {
    W.with(|w| {
        let w = w.borrow();
        let i = if i.is_null() { None } else { Some(jint(i)?) };
        Ok(preview_w(&w, i).unwrap_or(Json::Null).dumps(false))
    })
}

fn preview_w(w: &St, i: Option<i64>) -> Option<Json> {
    let me = ME();
    let (g, d) = (w.g.as_deref()?, w.d.as_ref()?);
    // en duel : absente (les deux joueurs n'ont pas forcément la même version de la page ni le même réglage)
    if DUEL() || w.retry.is_some() || w.rp.is_some() || d.player != me || g.winner.is_some() {
        return None;
    }
    let (act, bf) = match i {
        Some(i) => {
            let a = d.options.as_ref()?.get(usize::try_from(i).ok()?)?;
            let l = a.list();
            if d.kind != "main" || l[0].str() != "move" {
                return None;
            }
            (Some(a), rp::bf_of(&l[2])?)
        }
        None => (None, g.sd.as_ref().filter(|s| s.combat && s.stage == "open")?.bf),
    };
    let ctrl0 = g.bfs[bf].ctrl;
    let mut out: Option<Eval> = None;
    let mut worlds = WORLDS;
    let mut k = 0;
    while k < worlds {
        let mut base = copy(g);
        scramble(&mut base, me, k);
        let e = explore(&|s| replay_once(&base, act, bf, me, s), me, &mut vec![], &mut { BUDGET });
        if !e.combat {
            return None;
        }
        if e.draws {
            worlds = 2 * WORLDS;
        }
        match &mut out {
            None => out = Some(e),
            Some(x) => {
                if !x.same(&e) {
                    x.dep.insert("hid");
                }
                x.merge(e);
            }
        }
        k += 1;
    }
    let e = out?;
    let units = |s: &mut dyn Iterator<Item = &u32>| -> Json {
        // jetons créés pendant le combat puis morts : absents du plateau actuel, pas annoncés
        Json::Arr(
            s.filter_map(|&u| g.obj(u).filter(|&x| g.on_board(x)))
                .map(|x| jo! { "u" => g.o(x).uid, "n" => g.cname(x), "p" => g.o(x).ctrl })
                .collect(),
        )
    };
    let fd = g.bfs[bf].facedowns.iter().any(|&c| g.o(c).owner != me);
    Some(jo! {
        "me" => me, "bf" => bf, "bfn" => g.bfs[bf].name.clone(),
        "dead" => units(&mut e.sure.iter()), "maybe" => units(&mut e.poss.difference(&e.sure)),
        // fin du combat connue : `ctrl` (null : personne), `conq` : le contrôle change, `back` : l'attaquant est rappelé
        "end" => match e.end {
            Some((c, back)) => jo! { "ctrl" => c, "conq" => c.is_some() && c != ctrl0, "back" => back },
            None => Json::Null,
        },
        "pts" => match e.done { Some((p, ..)) => Json::Arr(vec![p[0].into(), p[1].into()]), None => Json::Null },
        "win" => match e.done { Some((_, w, _)) => w.into(), None => Json::Null },
        "last" => match e.done { Some((.., c)) => c.into(), None => Json::Null },
        "sure" => e.full && e.sure == e.poss && e.end.is_some() && e.done.is_some(),
        "dep" => Json::Arr(e.dep.iter().map(|x| Json::from(*x)).collect()),
        "draw" => e.draws, "fd" => fd,
    })
}
