//! Recherche : `rollout`, `SearchOpts`, `SearchAgent` (pick, crn/sh, turn_search, no_repeat).
#[allow(unused_imports)]
use super::*;

/// `settle_pass(c, max_steps)` : les deux joueurs passent jusqu'à la prochaine décision « main » (chaîne résolue,
/// combat du showdown compris).
pub fn settle_pass(c: &mut Game, max_steps: usize) {
    let pass = tup(&["pass"]);
    for _ in 0..max_steps {
        let Some(d) = c.advance(false) else { return };
        if d.kind == "main" {
            return;
        }
        let opts = d.options.unwrap();
        let a = if opts.contains(&pass) { pass.clone() } else { opts[0].clone() };
        c.apply(&a);
    }
}

/// `rollout(g, max_steps)`
pub fn rollout(g: &mut Game, max_steps: usize) {
    for _ in 0..max_steps {
        let Some(d) = g.advance(false) else { return };
        if d.kind == "main" {
            return;
        }
        let mut fa = std::mem::replace(&mut g.agents[0], Box::new(FastAgent));
        let a = fa.decide(g, &d);
        g.agents[0] = fa;
        match a {
            Ok(a) => g.apply(&a),
            Err(_) => return,
        }
    }
}

/// Options de construction de SearchAgent (arguments nommés de Python ; None = valeur par défaut).
#[derive(Clone, Debug)]
pub struct SearchOpts {
    pub samples: usize,
    pub max_cands: usize,
    pub name: String,
    pub horizon: i64,
    pub cfg: Cfg,
    pub search: Option<String>,
    pub sh_extra: Option<f64>,
}

impl Default for SearchOpts {
    fn default() -> Self {
        SearchOpts { samples: 1, max_cands: 40, name: String::new(), horizon: 2, cfg: Cfg::new(), search: None, sh_extra: None }
    }
}

/// `SearchAgent` (et `plans.PlanAgent` quand `plan` est posé : mêmes simulations, seul le score change).
#[derive(Clone)]
pub struct SearchAgent {
    pub cfg: Arc<Cfg>,
    pub rng: PyRandom,
    pub samples: usize,
    pub max_cands: usize,
    pub name: String,
    pub horizon: i64,
    pub search: String,
    pub ev: Option<Ev>,
    pub sh_extra: f64,
    /// mode "turn" : ((tour, joueur), coups restants de la suite choisie)
    pub tplan: Option<((i64, usize), Vec<Value>)>,
    /// cfg `h_ordre` : sorts de combat retenus pour le showdown que l'on vient d'ouvrir (tour, coup)
    pub retenus: Vec<(i64, Value)>,
    /// cfg `h_replan` : ce que l'on savait en choisissant la suite (`vu`)
    pub tvu: (std::collections::BTreeSet<u32>, usize),
    /// cfg `h_surprise` : ce que l'on savait en choisissant la suite (`connu`) ; vrai si j'ai joué depuis une carte ou une capacité en réaction
    pub tadv: (std::collections::BTreeSet<u32>, usize, bool),
    /// cfg `enclume` : cartes bannies jouables quand la suite a été choisie (`vod::bannies`)
    pub tban: std::collections::BTreeSet<i64>,
    /// PlanAgent : plan du joueur (None : SearchAgent simple)
    pub plan: Option<Arc<dyn Plan>>,
    /// PlanAgent : plan prêté à l'adversaire dans les simulations
    pub opp_plan: Option<Arc<dyn Plan>>,
    /// niveaux 1 à 5 de la table (cfg `wild`) : générateur des coups pris au hasard, séparé de celui de la recherche
    pub wrng: PyRandom,
    /// anti-boucle (2026-11-29) : (tour, joueur) et, pour ce tour, (état visible, coup joué) à chaque décision « main »
    pub seen: ((i64, usize), Vec<(String, Value)>),
    /// enregistreur de replays (`RecAgent`, 2026-12-18) : si vrai, `tie_break` garde le dernier `pick` dans `note`
    /// (sans effet sur les tirages ni sur le coup choisi)
    pub noter: bool,
    pub note: Option<Picked>,
    /// décision hors « main » en cours, cfg `react_plan` : suite prévue du tour, jouée par la simulation (`one`)
    pub suite_react: Vec<Value>,
    /// décision hors « main » en cours, cfg `react_mix` : part de la note prise plus loin (`one`)
    pub mix_react: f64,
}

/// Résultat de `pick` : (meilleur coup, sa valeur, [(valeur, coup)]).
pub type Picked = (Value, f64, Vec<(f64, Value)>);

/// Borne de `h_mix`, en points de note (un peu moins de 6 points de partie).
const H_MIX_BORNE: f64 = 40.0;
/// Note moyenne au-dessus de laquelle une suite gagne dans tous les mondes : une victoire vaut 10 000 - 25 par tour (9 000 au tour 40),
/// et cinq mondes gagnés sur six font au plus 8 333.
const GAGNE_PARTOUT: f64 = 8800.0;

/// Note moyenne d'une suite sur les mondes tirés. Avec `rep`, une partie gagnée ou perdue dans quelques mondes seulement y compte ±250
/// (`replique::borne`) et non ±10 000 : sinon une suite qui gagne dans un monde sur six passe avant toutes les autres dans le
/// faisceau. Gagnée ou perdue partout : note entière, pour choisir la meilleure victoire ou la défaite la plus tardive.
fn moyenne(vals: &[f64], rep: bool) -> f64 {
    let n = vals.len() as f64;
    let m = fsum(vals.iter().copied()) / n;
    if rep && m.abs() < GAGNE_PARTOUT {
        return fsum(vals.iter().map(|v| replique::borne(*v))) / n;
    }
    m
}

/// Uids de sa main et nombre de cartes de la main adverse.
fn vu(g: &Game, me: usize) -> (std::collections::BTreeSet<u32>, usize) {
    (g.p[me].hand.iter().map(|&c| g.o(c).uid).collect(), g.p[1 - me].hand.len())
}

/// Uids de ma main et nombre de cartes que l'adversaire a jouées ce tour (visible des deux joueurs). `finalized` et non `played` : une carte
/// contrée a été jouée elle aussi (419.4.b). Une carte jouée face cachée compte, la cacher ne compte pas (811.1.c.1).
fn connu(g: &Game, me: usize) -> (std::collections::BTreeSet<u32>, usize, bool) {
    (vu(g, me).0, g.finalized[1 - me].len(), false)
}

/// Nœud du faisceau de `turn_search`.
pub(super) struct Node {
    seq: Vec<Value>,
    states: Vec<Game>,
    options: Vec<Value>,
    pri: f64,
    /// cfg `jetons` : compteurs d'objets propres à chaque monde (vide sans le réglage)
    ctr: Vec<(u32, u32)>,
}

impl SearchAgent {
    /// `SearchAgent(seed, samples, max_cands, name, horizon, cfg, search, sh_extra)`
    pub fn new(seed: i128, o: SearchOpts) -> SearchAgent {
        let cf = conf();
        let cfg = o.cfg;
        // cfg `ev_fin` : poids selon le trait (`Ev::fin`) à la place de `EV`
        let base: Option<Ev> = cfg.truthy("ev_fin", false).then(Ev::fin);
        let mut ev: Option<Ev> = match cfg.get("ev") {
            Some(CfgV::Ev(kv)) if !kv.is_empty() => {
                let mut e = base.unwrap_or_else(|| cf.ev.clone());
                for (k, v) in kv {
                    e.partout(|e| {
                        e.set(k, *v);
                    });
                }
                Some(e)
            }
            _ => base,
        };
        let amb = match cfg.get("ambush") {
            None => cf.pol_ambush,
            Some(v) => {
                if v.truthy() {
                    cfg.num("ambush", 0.0)
                } else {
                    0.0
                }
            }
        };
        if amb != 0.0 {
            let mut e = ev.unwrap_or_else(|| cf.ev.clone());
            e.partout(|e| e.amb_hold = Some(amb));
            ev = Some(e);
        }
        let val = cfg.num("val", 0.0) as usize;
        if val != 0 {
            let mut e = ev.unwrap_or_else(|| cf.ev.clone());
            e.val = val;
            ev = Some(e);
        }
        SearchAgent {
            cfg: Arc::new(cfg),
            rng: PyRandom::new(seed),
            samples: o.samples,
            max_cands: o.max_cands,
            name: o.name,
            horizon: o.horizon,
            search: o.search.filter(|s| !s.is_empty()).unwrap_or_else(|| cf.search.clone()),
            ev,
            sh_extra: o.sh_extra.unwrap_or(cf.sh_extra),
            tplan: None,
            retenus: vec![],
            tvu: Default::default(),
            tadv: Default::default(),
            tban: Default::default(),
            plan: None,
            opp_plan: None,
            wrng: PyRandom::new(seed * 31 + 7),
            seen: ((0, 0), vec![]),
            noter: false,
            note: None,
            suite_react: vec![],
            mix_react: 0.0,
        }
    }

    /// Anti-boucle (2026-11-29). Un coup déjà joué ce tour depuis le même état visible, à l'énergie flottante près, y
    /// a ramené : le rejouer n'apporte que de l'énergie flottante. Il reste permis tant que la main peut la dépenser
    /// (énergie flottante < coût en énergie de toute la main + `LOOP_MARGIN` pour les capacités), puis il est retiré.
    /// Vu sur la graine 920045 (niv8, decks par défaut), combo légal : Jhin, Murderous Artist (« When I move, [Add] 1
    /// energy and 1 rune of any type ») devient [Mighty] sur Packed Amphitheater, Fiora, Worthy le redresse pour cette
    /// rune, le combat ne tue rien, il rentre à la base : 658 attaques dans le tour, 1 énergie flottante de plus à
    /// chacune, jamais dépensée. Renvoie la décision privée de ces coups (None : rien à retirer, ou il ne resterait
    /// aucun coup) et l'état visible à noter.
    fn no_repeat(&mut self, g: &mut Game, d: &Decision) -> (Option<Decision>, Vec<String>) {
        const LOOP_MARGIN: i64 = 4;
        let Some(all) = d.options.as_ref().filter(|o| o.len() > 1 && d.kind == "main") else {
            return (None, vec![]);
        };
        let me = d.player;
        if self.seen.0 != (g.turn_no, me) {
            self.seen = ((g.turn_no, me), vec![]);
        }
        let mut st = crate::replay::snap(g);
        // État strictement identique (énergie comprise) : rejouer le même coup est une boucle pure, quelle que soit
        // l'énergie (graine 970085 : deux unités déplacées à tour de rôle sans fin, 2026-11-30).
        let exact = format!("={}", st.dump());
        if let Some(p) = st.get_mut("p") {
            p.arr_mut()[me].set("pe", 0);
        }
        let sig = st.dump();
        let hand_e: i64 = g.p[me].hand.iter().map(|&c| g.spec(c).e as i64).sum();
        let rich = g.p[me].pool_e >= hand_e + LOOP_MARGIN;
        let left: Vec<Value> = all
            .iter()
            .filter(|a| !self.seen.1.iter().any(|(s, b)| b == *a && (*s == exact || (rich && *s == sig))))
            .cloned()
            .collect();
        if left.is_empty() || left.len() == all.len() {
            return (None, vec![sig, exact]);
        }
        self.tplan = None; // la suite prévue du tour passait par le coup retiré
        (Some(Decision { kind: d.kind, player: d.player, options: Some(left) }), vec![sig, exact])
    }

    /// cfg `h_surprise` : `a` est-il une carte ou une capacité jouée en réaction ?
    fn reagi(&mut self, d: &Decision, a: &Value) {
        if d.kind != "main" && kind_of(a) != "pass" {
            self.tadv.2 = true;
        }
    }

    /// Reprise d'une partie enregistrée (`train::ScriptAI`) : la décision `a` vient du journal de l'IA ; seules la mémoire
    /// de l'anti-boucle et celle de `h_surprise` sont tenues à jour, comme si l'agent l'avait prise lui-même. `tires` : nombres tirés
    /// par `rng` après cette décision dans la partie d'origine ; en « main », seule une recherche en tire, donc une suite vient d'être choisie.
    pub fn suivre(&mut self, g: &mut Game, d: &Decision, a: &Value, tires: u64) {
        if d.kind == "main" && tires > self.rng.tires() {
            self.tadv = connu(g, d.player);
        }
        self.rng.avancer(tires);
        self.reagi(d, a);
        let (_, sig) = self.no_repeat(g, d);
        for s in sig {
            self.seen.1.push((s, a.clone()));
        }
        self.tplan = None;
    }

    /// Niveaux faibles de la table (cfg `wild` = p) : avec la probabilité p, la décision est prise au hasard parmi
    /// les coups légaux (même procédé que `train::Gentle`, l'IA du tutoriel) : en « main », rarement « end » s'il y a
    /// autre chose ; hors « main », souvent « pass ». La suite prévue du tour (tplan) est alors abandonnée.
    fn wild_move(&mut self, d: &Decision) -> Option<Value> {
        let p = self.cfg.num("wild", 0.0);
        if p <= 0.0 || self.wrng.random() >= p {
            return None;
        }
        let mut opts: Vec<Value> = d.options.clone()?;
        if opts.len() < 2 {
            return None;
        }
        self.tplan = None;
        if d.kind == "main" && self.wrng.random() < 0.85 {
            opts.retain(|o| o.list()[0].str() != "end");
        }
        if d.kind != "main" && self.wrng.random() < 0.6 {
            return Some(Value::Tuple(vec!["pass".into()]));
        }
        Some(self.wrng.choice(&opts).clone())
    }

    /// `risky_attack(g, me, a)` : attaque d'un battlefield où l'adversaire a des unités et de quoi poser une unité
    /// [Ambush].
    pub fn risky_attack(&self, g: &Game, me: usize, a: &Value) -> bool {
        let l = a.list();
        if l[0].str() != "move" {
            return false;
        }
        let dest = loc_of(&l[2]);
        if dest == Some(Loc::Base) {
            return false;
        }
        let opp = 1 - me;
        if g.units(Some(opp), dest).is_empty() {
            return false;
        }
        let ready = g.p[opp].runes.iter().filter(|&&r| !g.r(r).exhausted).count();
        ready >= 5 && !g.p[opp].hand.is_empty()
    }

    /// `policies(me)` : agents des simulations (PlanAgent : politiques du plan, `PlanPolicy`).
    pub fn policies(&self, me: usize) -> Vec<Box<dyn Agent>> {
        if self.plan.is_some() {
            let mut ag: Vec<Box<dyn Agent>> = vec![];
            for pid in 0..2 {
                let plan = if pid == me { self.plan.clone() } else { self.opp_plan.clone() };
                ag.push(Box::new(PolicyAgent { cfg: self.cfg.clone(), plan }));
            }
            return ag;
        }
        let pol = PolicyAgent { cfg: self.cfg.clone(), plan: None };
        vec![Box::new(pol.clone()), Box::new(pol)]
    }

    /// `value(c, me)` (PlanAgent : plus `plan.shape`)
    pub fn value(&self, c: &mut Game, me: usize) -> Res<f64> {
        let mut v = evaluate_res(c, me, self.ev.as_ref())?;
        // cfg `lutte` = x (2026-12-21, BO3 de l'utilisateur) : une défaite prévue vaut -10000 + 25 par tour gagné, la même
        // note pour tous les coups qui perdent au même tour ; « finir son tour », premier de la liste, était alors choisi
        // (3 tours vides, dont un à 1-5 avec 12 runes et 11 cartes). On départage par la position au moment de la défaite.
        // Bornes ±300 et x = 0,04 : écart de 24 au plus, donc jamais plus qu'un tour gagné (25) ni qu'une partie gagnée.
        let lutte = self.cfg.num("lutte", 0.0);
        if lutte != 0.0 && c.winner == Some(1 - me as i64) {
            let w = c.winner.take();
            let pos = evaluate_res(c, me, self.ev.as_ref());
            c.winner = w;
            v += lutte * pos?.clamp(-300.0, 300.0);
        }
        // cfg `gagne_net` = x (2026-12-23, marque de l'utilisateur) : le miroir de `lutte`. Toutes les suites qui gagnent au même
        // tour avaient la même note, et la première trouvée était jouée, coups inutiles ou pertes compris.
        let net = self.cfg.num("gagne_net", 0.0);
        if net != 0.0 && c.winner == Some(me as i64) {
            let w = c.winner.take();
            let pos = evaluate_res(c, me, self.ev.as_ref());
            c.winner = w;
            v += net * pos?.clamp(-300.0, 300.0);
        }
        match &self.plan {
            Some(p) => Ok(v + p.shape(c, me)?),
            None => Ok(v),
        }
    }

    /// `prior_of(g, me, a)` (PlanAgent : `plan.prior`, annulé s'il est négatif à portée de défaite)
    pub fn prior_of(&self, g: &mut Game, me: usize, a: &Value) -> Res<f64> {
        // règles tirées des VOD humaines (`vod.rs`, interrupteurs vod_*), annulées comme le plan à portée de défaite
        let mut v = crate::vod::prior(&self.cfg, g, me, a)?;
        if v < 0.0 && danger(g, me) {
            v = 0.0;
        }
        let Some(p) = &self.plan else { return Ok(v) };
        let mut pr = p.prior(g, me, a)?;
        if conf().tempo && pr < 0.0 && danger(g, me) {
            pr = 0.0; // à portée de défaite, les principes du plan ne tiennent plus
        }
        Ok(pr + v)
    }

    /// `one(g, me, a, rng, world)` : valeur d'un rollout. `world` (graine) : le monde caché et l'aléa du jeu sont
    /// fixés par la graine, et les compteurs d'identifiants remis à l'identique.
    pub fn one(&self, g: &Game, me: usize, a: &Value, rng: &mut PyRandom, world: Option<i128>) -> Res<f64> {
        let n0 = counters(g);
        let mut c = g.clone_game();
        if !self.cfg.truthy("voit", false) {
            determinize(&mut c, me, rng);
        }
        if let Some(w) = world {
            c.rng = PyRandom::new(w * 2 + 1);
        }
        c.agents = Agents(self.policies(me));
        c.apply(a);
        rollout_suite(&mut c, self.horizon, 600, Some(&self.cfg), me, &self.suite_react);
        let mut r = self.value(&mut c, me);
        if self.mix_react != 0.0 && c.winner.is_none() {
            // cfg `react_mix` = m (2026-12-22) : `h_mix` pour les réactions. À l'horizon 0, une réaction jouée à mon tour est
            // notée au début de la phase principale adverse : la contre-attaque n'est pas vue (graine 73000007, tour 12, à
            // 6-6 : Gust sur sa propre unité qui tient un battlefield, même note que passer).
            let v0 = r?;
            rollout_policy(&mut c, 2, 600, Some(&self.cfg));
            let v2 = self.value(&mut c, me)?.clamp(v0 - H_MIX_BORNE, v0 + H_MIX_BORNE);
            r = Ok((1.0 - self.mix_react) * v0 + self.mix_react * v2);
        }
        if world.is_some() {
            set_counters(g, n0);
        }
        r
    }

    /// `score(g, me, a)` : ancienne recherche, s.samples mondes tirés avec s.rng.
    pub fn score(&mut self, g: &Game, me: usize, a: &Value) -> Res<f64> {
        let mut tot = 0.0;
        for _ in 0..self.samples {
            let mut rng = std::mem::replace(&mut self.rng, PyRandom::new(0));
            let r = self.one(g, me, a, &mut rng, None);
            self.rng = rng;
            tot += r?;
        }
        let mut gg = g.clone();
        Ok(tot / self.samples as f64 + self.prior_of(&mut gg, me, a)?)
    }

    /// `tie_break(g, d, opts, picked)` : avec tie_react, une réaction dont toutes les options ont la même note suit la
    /// politique (react_best).
    pub fn tie_break(&mut self, g: &mut Game, d: &Decision, opts: &[Value], picked: Picked) -> Res<Value> {
        if self.noter {
            self.note = Some(picked.clone());
        }
        let (best, _, scored) = picked;
        if d.kind != "main" && self.cfg.truthy("tie_react", conf().tie_react) {
            let vals: Vec<f64> = scored.iter().map(|x| x.0).collect();
            if vals.len() == opts.len() && opts.len() > 1 {
                let mx = vals.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
                let mn = vals.iter().cloned().fold(f64::INFINITY, f64::min);
                if mx - mn < 1e-6 {
                    let pol = PolicyAgent { cfg: self.cfg.clone(), plan: None };
                    let a = pol.react_cartes(g, d)?; // vraie partie : jamais `h_sortie`, qui lirait la main adverse
                    if opts.contains(&a) {
                        return Ok(a);
                    }
                }
            }
        }
        Ok(best)
    }

    /// `urgent(g, d, me, best_v)`
    pub fn urgent(&self, g: &Game, d: &Decision, me: usize, best_v: f64) -> bool {
        conf().tempo && d.kind == "main" && self.samples < URGENT_SAMPLES && (best_v < -5000.0 || danger(g, me))
    }

    /// `pick(g, d, opts)` : meilleure option et scores [(v, a)] ; en danger ou si tout perd, on refait avec plus de
    /// tirages.
    pub fn pick(&mut self, g: &mut Game, d: &Decision, opts: &[Value]) -> Res<Picked> {
        if self.search == "turn" && d.kind == "main" {
            return self.pick_turn(g, d, opts);
        }
        if self.search != "old" {
            return self.pick_crn(g, d, opts);
        }
        let me = d.player;
        let mut scored = vec![];
        for a in opts {
            scored.push((self.score(g, me, a)?, a.clone()));
        }
        let best_v = scored.iter().map(|x| x.0).fold(f64::NEG_INFINITY, f64::max);
        if self.urgent(g, d, me, best_v) {
            // gagner à tout prix : un seul tirage dit « tout perd » au hasard ; on mesure la chance de survie
            let n0 = self.samples;
            self.samples = URGENT_SAMPLES;
            let mut sc = vec![];
            let mut err = None;
            for a in opts {
                match self.score(g, me, a) {
                    Ok(v) => sc.push((v, a.clone())),
                    Err(e) => {
                        err = Some(e);
                        break;
                    }
                }
            }
            self.samples = n0;
            if let Some(e) = err {
                return Err(e);
            }
            scored = sc;
        }
        let (mut best, mut best_v) = (Value::None, -1e18);
        for (v, a) in &scored {
            if *v > best_v + 1e-9 {
                best = a.clone();
                best_v = *v;
            }
        }
        Ok((best, best_v, scored))
    }

    /// `pick_crn(g, d, opts)` : tirages communs ; mode "sh" : élimination en plusieurs passes.
    pub fn pick_crn(&mut self, g: &mut Game, d: &Decision, opts: &[Value]) -> Res<Picked> {
        let me = d.player;
        let n = opts.len();
        let mut worlds: Vec<i128> = vec![];
        let mut tot = vec![0.0f64; n];
        let mut cnt = vec![0usize; n];
        let mut pri = vec![];
        for a in opts {
            pri.push(self.prior_of(g, me, a)?);
        }
        let gr: &Game = g;

        let run = |s: &mut SearchAgent, i: usize, k: usize, worlds: &mut Vec<i128>, tot: &mut [f64], cnt: &mut [usize]| -> Res<()> {
            while worlds.len() < k {
                worlds.push(s.rng.getrandbits(30) as i128);
            }
            for j in cnt[i]..k {
                tot[i] += s.one(gr, me, &opts[i], &mut PyRandom::new(worlds[j]), Some(worlds[j]))?;
            }
            cnt[i] = cnt[i].max(k);
            Ok(())
        };
        let val = |i: usize, tot: &[f64], cnt: &[usize]| tot[i] / cnt[i] as f64 + pri[i];
        let ranked = |idx: &[usize], tot: &[f64], cnt: &[usize]| {
            let mut v: Vec<usize> = idx.to_vec();
            v.sort_by(|&a, &b| {
                (-val(a, tot, cnt)).partial_cmp(&-val(b, tot, cnt)).unwrap_or(std::cmp::Ordering::Equal).then(a.cmp(&b))
            });
            v
        };

        let mut k0 = self.samples;
        for i in 0..n {
            run(self, i, k0, &mut worlds, &mut tot, &mut cnt)?;
        }
        let mx = (0..n).map(|i| val(i, &tot, &cnt)).fold(f64::NEG_INFINITY, f64::max);
        if self.urgent(gr, d, me, mx) {
            k0 = URGENT_SAMPLES; // mêmes premiers mondes, on complète jusqu'à 6
            for i in 0..n {
                run(self, i, k0, &mut worlds, &mut tot, &mut cnt)?;
            }
        }
        let mut surv = ranked(&(0..n).collect::<Vec<_>>(), &tot, &cnt);
        if (self.search == "sh" || self.search == "turn") && n > 1 {
            let mut sizes = vec![];
            let mut m = n;
            while m > 2 {
                m = 2.max(m / 2);
                sizes.push(m);
            }
            if sizes.is_empty() {
                sizes.push(2);
            }
            let budget = (self.sh_extra * n as f64 * self.samples as f64) as i64;
            let per = budget.div_euclid(sizes.len() as i64);
            let mut carry = budget.rem_euclid(sizes.len() as i64);
            let mut k = k0;
            for &m in &sizes {
                surv.truncate(m);
                carry += per;
                let add = carry.div_euclid(m as i64);
                if add != 0 {
                    k = (k as i64 + add) as usize;
                    carry -= add * m as i64;
                    for &i in &surv.clone() {
                        run(self, i, k, &mut worlds, &mut tot, &mut cnt)?;
                    }
                }
                surv = ranked(&surv, &tot, &cnt);
            }
        }
        let scored: Vec<(f64, Value)> = (0..n).map(|i| (val(i, &tot, &cnt), opts[i].clone())).collect();
        let b = surv[0];
        Ok((opts[b].clone(), val(b, &tot, &cnt), scored))
    }

    /// `pick_turn(g, d, opts)` : suite de coups du tour (jusqu'à « end ») au lieu du seul premier coup ; la suite
    /// complète va dans s.tplan. En danger (ou si tout perd), on refait avec URGENT_SAMPLES mondes.
    pub fn pick_turn(&mut self, g: &mut Game, d: &Decision, opts: &[Value]) -> Res<Picked> {
        let res = self.pick_turn_inner(g, d, opts)?;
        if crate::probe::active() {
            // sonde de combats_parties (hors jeu)
            let rp = |g: &Game, v: &Value| crate::outils::empreinte::repr_value(g, v);
            let plan: Vec<String> = self.tplan.as_ref().map(|t| t.1.iter().map(|x| rp(g, x)).collect()).unwrap_or_default();
            crate::probe::on_pick_turn(g.turn_no, rp(g, &res.0), res.1, plan);
        }
        Ok(res)
    }

    fn pick_turn_inner(&mut self, g: &mut Game, d: &Decision, opts: &[Value]) -> Res<Picked> {
        let me = d.player;
        let nw = self.samples.max(URGENT_SAMPLES);
        let worlds: Vec<i128> = (0..nw).map(|_| self.rng.getrandbits(30) as i128).collect();
        let n0 = counters(g);
        let r = (|| {
            let (mut seq, mut v, mut scored) = self.turn_search(g, me, opts, &worlds[..self.samples])?;
            if self.urgent(g, d, me, v) && self.samples < URGENT_SAMPLES {
                (seq, v, scored) = self.turn_search(g, me, opts, &worlds[..URGENT_SAMPLES])?;
            }
            Ok((seq, v, scored))
        })();
        set_counters(g, n0);
        let (seq, v, scored) = r?;
        self.tplan = Some(((g.turn_no, me), seq[1..].to_vec()));
        self.tvu = vu(g, me);
        self.tadv = connu(g, me);
        if self.cfg.num("enclume", 0.0) > 0.0 {
            self.tban = crate::vod::bannies(g, me);
        }
        Ok((seq[0].clone(), v, scored))
    }

    /// `turn_search(g, me, opts, worlds)` : faisceau (largeur turn_w, profondeur turn_d) sur les suites de coups de
    /// `me`, chaque suite jouée dans les MÊMES mondes déterminisés ; « end » ferme la suite.
    pub fn turn_search(&mut self, g: &Game, me: usize, opts: &[Value], worlds: &[i128]) -> Res<(Vec<Value>, f64, Vec<(f64, Value)>)> {
        let wid = self.cfg.num("turn_w", 3.0) as usize;
        let depth = self.cfg.num("turn_d", 5.0) as usize;
        let pol = PolicyAgent { cfg: self.cfg.clone(), plan: None };
        let ags = self.policies(me);
        let set_ags = |c: &mut Game| c.agents = Agents(ags.iter().map(|a| a.clone_box()).collect());
        let racine = |w: i128| -> Game {
            let mut c = g.clone_game();
            set_ags(&mut c);
            // `voit=1` (diagnostic seulement, ia-apprentissage.md) : l'IA voit la vraie main adverse et l'ordre des decks
            if !self.cfg.truthy("voit", false) {
                determinize(&mut c, me, &mut PyRandom::new(w));
            }
            c.rng = PyRandom::new(w * 2 + 1);
            c
        };
        let roots: Vec<Game> = worlds.iter().map(|&w| racine(w)).collect();
        let n0 = counters(g);
        // cfg `jetons` (2026-12-22) : les mondes partagent le compteur d'objets (`Arc<Counters>`), donc un jeton créé pendant la
        // suite avait un numéro différent dans chaque monde ; aucun coup qui le nomme (le déplacer, le cibler) n'était commun
        // aux 6 mondes, et l'IA ne les prévoyait jamais. Avec le réglage, chaque monde reprend son propre compteur, parti de
        // celui de la vraie partie : mêmes numéros partout, et la suite retenue reste jouable telle quelle.
        let jetons = self.cfg.truthy("jetons", false);

        // avance jusqu'à la prochaine décision « main » de me (fenêtres de réaction : politique de simulation)
        let settle = |c: &mut Game| -> Res<Option<Decision>> {
            for _ in 0..300 {
                let dd = c.advance(true);
                match dd {
                    None => return Ok(None),
                    Some(dd) => {
                        if dd.kind == "main" && dd.player == me {
                            return Ok(Some(dd));
                        }
                        let a = pol.decide_pol(c, &dd)?;
                        c.apply(&a);
                    }
                }
            }
            Ok(None)
        };

        let w_open = self.ev.as_ref().unwrap_or(&conf().ev).open;
        // cfg `open_ctx` = n (2026-11-29, `docs/wiki/pages/tenir-runes.md`) : le bonus des runes gardées ne vaut que
        // si `me` tient un battlefield et que l'adversaire a n unités ou plus ailleurs pour l'attaquer. Dans 69
        // replays humains, la réaction payable est gardée dans 61 % ± 4 des tours quand l'adversaire a 2 unités ou
        // plus pour attaquer, 50 % ± 3 sinon ; un battlefield attaqué est perdu 74 % ± 5 contre 88 % ± 3 sans elle.
        let open_ctx = self.cfg.num("open_ctx", 0.0) as usize;
        // cfg `renfort` = x (2026-12-01, `docs/wiki/pages/attaques-humaines.md`) : bonus de fin de tour par unité en
        // plus de la première sur un battlefield tenu seul. Les humains renforcent 0,37 ± 0,03 fois par tour (77
        // replays ; 0,49 ± 0,09 sur 8 replays neufs), le niveau 8 0,22 ± 0,02 : avec `on_bf` = -4,6 (Texel), une
        // seconde unité sur un battlefield déjà tenu ne rapporte rien à l'évaluation.
        let w_renfort = self.cfg.num("renfort", 0.0);
        let w_menace = self.cfg.num("h_menace", 0.0); // `vod::menace`
        let h_mix = self.cfg.num("h_mix", 0.0);
        let men_mix = self.cfg.truthy("h_men_mix", false);
        let w_cle = self.cfg.num("h_cle", 0.0); // `vod::cles_exposees`
        let pioche = if self.cfg.truthy("h_replan", false) { 0.5 } else { 0.0 };
        let w_humain = self.cfg.num("h_humain", 0.0); // préférences des humains : `ai::humain`
        let net = self.cfg.num("gagne_net", 0.0);
        let m_rep = self.cfg.num("rep", 0.0); // réponse adverse cherchée : plus bas
        // cfg `note_tous` (coach) : la meilleure suite de CHAQUE premier coup va jusqu'à la réponse adverse ; sinon un coup hors des
        // `rep_k` finalistes reçoit la note de la pire finaliste, et une grosse faute paraît petite
        let note_tous = self.cfg.truthy("note_tous", false);
        let (pts0, adv0) = (g.p[me].points, g.units(Some(1 - me), None).len());
        let end = tup(&["end"]);
        let value = |s: &SearchAgent, st: &Game, a: &Value| -> Res<f64> {
            let mut bonus = if *a == end && w_open != 0.0 && (open_ctx == 0 || held_and_threatened(st, me, open_ctx)) {
                // fin du tour : bonus des runes laissées prêtes pour les sorts [Action]/[Reaction] en main
                w_open * open_count(st, me) as f64
            } else {
                0.0
            };
            if *a == end && w_renfort != 0.0 {
                bonus += w_renfort * extra_defenders(st, me) as f64;
            }
            let mut c = st.clone_game();
            set_ags(&mut c);
            if *a == end && w_cle != 0.0 {
                bonus -= w_cle * crate::vod::cles_exposees(&mut c, me, s.cfg.truthy("cle2", false))? as f64;
            }
            if *a == end && w_humain != 0.0 {
                bonus += w_humain * humain::score(&mut c, me, pts0, adv0)?;
            }
            c.apply(a);
            if kind_of(a) != "end" {
                settle(&mut c)?;
            }
            rollout_policy(&mut c, s.horizon, 600, Some(&s.cfg));
            if h_mix != 0.0 && s.horizon == 0 && c.winner.is_none() {
                // cfg `h_mix` = m : m fois la note après trois tours simulés (adverse, moi, adverse), bornée à
                // ±H_MIX_BORNE autour de la note de fin de tour : la simulation avertit (défaite, contre-attaque) sans imposer ses erreurs
                let v0 = s.value(&mut c, me)?;
                // cfg `h_men_mix` (2026-12-22) : sans lui, `h_menace` n'est jamais lu quand `h_mix` est allumé (retour ci-dessous)
                if men_mix && w_menace != 0.0 && crate::vod::menace(&mut c, me)? {
                    bonus -= w_menace;
                }
                rollout_policy(&mut c, 2, 600, Some(&s.cfg));
                let v2 = s.value(&mut c, me)?.clamp(v0 - H_MIX_BORNE, v0 + H_MIX_BORNE);
                return Ok((1.0 - h_mix) * v0 + h_mix * v2 + bonus);
            }
            if w_menace != 0.0 && s.horizon == 0 && crate::vod::menace(&mut c, me)? {
                bonus -= w_menace;
            }
            Ok(s.value(&mut c, me)? + bonus)
        };
        let advance = |st: &Game, a: &Value| -> Res<(Game, Option<Decision>)> {
            let mut c = st.clone_game();
            set_ags(&mut c);
            c.apply(a);
            let mut dd = settle(&mut c)?;
            if let Some(d) = dd.as_mut() {
                let mut o = c.options_main(me)?;
                o.retain(|a| crate::vod::coup_utile(&self.cfg, &c, me, a));
                d.options = Some(o);
            }
            Ok((c, dd))
        };

        let ctr0 = if jetons { vec![n0; roots.len()] } else { vec![] };
        let mut beam = vec![Node { seq: vec![], states: roots, options: opts.to_vec(), pri: 0.0, ctr: ctr0 }];
        let mut done: Vec<(f64, Vec<Value>, bool)> = vec![]; // [valeur, suite, complète]
        let mut pris: Vec<f64> = vec![]; // a priori de chaque suite de `done`
        for lvl in 0..depth {
            // (v, rang, nœud, coup, a priori, indice dans done)
            let mut kids: Vec<(f64, usize, usize, Value, f64, usize)> = vec![];
            for (ni, nd) in beam.iter_mut().enumerate() {
                let mut acts = nd.options.clone();
                if m_rep > 0.0 && !(note_tous && lvl == 0) {
                    acts = replique::sans_jumeaux(&nd.states[0], &acts);
                }
                if lvl > 0 {
                    acts.truncate(self.max_cands);
                }
                for a in acts {
                    let mut pri = nd.pri + self.prior_of(&mut nd.states[0], me, &a)?;
                    if pioche != 0.0 && crate::vod::fait_piocher(&nd.states[0], &a) {
                        pri += pioche - 0.1 * lvl as f64; // piocher d'abord : la suite est recalculée avec la carte (`h_replan`)
                    }
                    pri += crate::vod::enclume_dabord(&self.cfg, &nd.states[0], me, &a, lvl);
                    let mut vals = Vec::with_capacity(nd.states.len());
                    for (i, st) in nd.states.iter().enumerate() {
                        if let Some(&n) = nd.ctr.get(i) {
                            set_counters(g, n);
                        }
                        vals.push(value(self, st, &a)?);
                    }
                    let v = moyenne(&vals, m_rep > 0.0) + pri;
                    let mut seq = nd.seq.clone();
                    seq.push(a.clone());
                    // cfg `gagne_net` : entre deux suites qui gagnent partout, la plus courte, sauf si l'autre garde 25 points de position
                    // de plus par coup (pas d'unités posées pour rien avant de gagner)
                    let v = if net != 0.0 && v > GAGNE_PARTOUT { v - 25.0 * net * seq.len() as f64 } else { v };
                    done.push((v, seq, a == end || lvl == depth - 1));
                    pris.push(pri);
                    if a != end {
                        kids.push((v, kids.len(), ni, a, pri, done.len() - 1));
                    }
                }
            }
            kids.sort_by(|x, y| (-x.0).partial_cmp(&-y.0).unwrap_or(std::cmp::Ordering::Equal).then(x.1.cmp(&y.1)));
            let mut nbeam = vec![];
            for (_, _, ni, a, pri, di) in kids.into_iter().take(wid) {
                let nd = &beam[ni];
                let mut nxt = vec![];
                let mut ctr = vec![];
                for (i, st) in nd.states.iter().enumerate() {
                    if let Some(&n) = nd.ctr.get(i) {
                        set_counters(g, n);
                    }
                    nxt.push(advance(st, &a)?);
                    if jetons {
                        ctr.push(counters(g));
                    }
                }
                if nxt.iter().any(|(_, dd)| dd.is_none()) {
                    done[di].2 = true;
                    continue; // partie finie dans un des mondes : valeur déjà comptée
                }
                let o0 = nxt[0].1.as_ref().unwrap().options.as_ref().unwrap();
                let common: Vec<Value> = o0
                    .iter()
                    .filter(|x| nxt.iter().all(|(_, dd)| dd.as_ref().unwrap().options.as_ref().unwrap().contains(x)))
                    .cloned()
                    .collect();
                if common.contains(&end) {
                    let mut seq = nd.seq.clone();
                    seq.push(a);
                    nbeam.push(Node { seq, states: nxt.into_iter().map(|(c, _)| c).collect(), options: common, pri, ctr });
                } else {
                    done[di].2 = true; // (pas de suite commune possible : on la garde telle quelle)
                }
            }
            beam = nbeam;
            if beam.is_empty() {
                break;
            }
        }
        // Suites retenues (2026-10-10) : seulement les suites complètes (« end », partie finie, profondeur atteinte).
        let full = self.cfg.truthy("turn_full", conf().turn_full) && done.iter().any(|x| x.2);
        // cfg `rep` = m (2026-12-23, `ai::replique`) : les `rep_k` meilleures suites (8 par défaut) sont rejouées dans les mêmes
        // mondes jusqu'à la fin de mon tour, puis l'adversaire CHERCHE sa meilleure réponse au lieu de suivre la politique. La
        // note devient une chance de gagner, moyenne des mondes : (1 - m) × celle de la fin de mon tour + m × celle d'après la réponse.
        // En chances, l'IA assure quand elle mène et prend des risques quand elle est menée. La chance se calcule monde par monde : une
        // moyenne de notes ferait d'une victoire dans un seul monde sur six (10 000 / 6) une victoire sûre. `rep_d=2` : mon tour
        // suivant est cherché aussi. Rien à départager si une suite gagne dans tous les mondes.
        let mut rejugees = false;
        if m_rep > 0.0 {
            let mut cand: Vec<usize> = (0..done.len()).filter(|&i| !full || done[i].2).collect();
            cand.sort_by(|&x, &y| done[y].0.partial_cmp(&done[x].0).unwrap_or(std::cmp::Ordering::Equal).then(x.cmp(&y)));
            // même note au bit près : mêmes coups dans un autre ordre, une seule suite suffit
            cand.dedup_by(|b, a| (done[*a].0 - done[*b].0).abs() < 1e-9);
            cand.truncate((self.cfg.num("rep_k", 8.0) as usize).max(1));
            if note_tous {
                // les suites complètes d'abord ; un coup que le faisceau n'a pas prolongé compte avec sa suite d'un seul coup
                let mut toutes: Vec<usize> = (0..done.len()).collect();
                toutes.sort_by(|&x, &y| done[y].2.cmp(&done[x].2).then(done[y].0.partial_cmp(&done[x].0).unwrap_or(std::cmp::Ordering::Equal)).then(x.cmp(&y)));
                for i in toutes {
                    if !cand.iter().any(|&k| done[k].1[0] == done[i].1[0]) {
                        cand.push(i);
                    }
                }
            }
            if cand.len() > 1 && done[cand[0]].0 < GAGNE_PARTOUT {
                let rep = replique::Replique { pol: &pol, ev: self.ev.as_ref(), agents: &ags };
                let loin = self.cfg.num("rep_d", 1.0) >= 2.0;
                // cfg `rep_voit` : l'adversaire voit ma main en cherchant sa réponse (trop pessimiste : il évite tous mes pièges)
                let voit = self.cfg.truthy("rep_voit", false);
                let mut notes: Vec<(usize, f64)> = vec![];
                for &i in &cand {
                    let mut tot = 0.0;
                    let mut perdus = 0; // mondes où l'adversaire a gagné après sa réponse
                    let mut fins = Vec::with_capacity(worlds.len()); // note de la fin de mon tour, monde par monde
                    for &w in worlds {
                        set_counters(g, n0);
                        let mut alea = PyRandom::new(w * 7 + 3);
                        let mut c = racine(w);
                        let mut legal: Option<Vec<Value>> = None;
                        for a in &done[i].1 {
                            if *a == end {
                                c.apply(a);
                                break;
                            }
                            if legal.as_ref().is_some_and(|l| !l.contains(a)) {
                                continue;
                            }
                            let (c2, dd) = advance(&c, a)?;
                            c = c2;
                            let Some(dd) = dd else { break };
                            legal = dd.options;
                        }
                        rollout_policy(&mut c, 0, 600, Some(&self.cfg)); // fin de mon tour (déjà finie : début du tour suivant)
                        fins.push(self.value(&mut c, me)?);
                        if c.winner.is_none() && c.tp == me {
                            c = rep.tour(c, me, (!voit).then_some(&mut alea))?; // tour supplémentaire (Time Warp)
                        }
                        if c.winner.is_none() && c.tp != me {
                            c = rep.tour(c, 1 - me, (!voit).then_some(&mut alea))?;
                        }
                        if loin && c.winner.is_none() && c.tp == me {
                            c = rep.tour(c, me, (!voit).then_some(&mut alea))?;
                        }
                        perdus += (c.winner == Some(1 - me as i64)) as usize;
                        tot += replique::chance(self.value(&mut c, me)?);
                    }
                    let n = worlds.len() as f64;
                    // bonus de la suite (a priori, runes gardées, menace…) : ce que le faisceau a ajouté à la note moyenne
                    let bonus = (done[i].0 - moyenne(&fins, true)).clamp(-60.0, 60.0);
                    let p0 = fsum(fins.iter().map(|v| replique::chance(v + bonus))) / n;
                    // chances arrondies à 1 (ou à 0) : la note brute départage, pour que l'IA continue d'avancer quand elle écrase
                    let brute = 1e-5 * fsum(fins.iter().copied()) / n;
                    let v = replique::note_de((1.0 - m_rep) * p0 + m_rep * tot / n) + brute;
                    // coach : une suite perdue dans tous les mondes tombe au plancher, sans perdre son rang (`hint_w` : « perd la partie »)
                    notes.push((i, if note_tous && perdus == worlds.len() { replique::PERDU + v * 1e-3 } else { v }));
                }
                let pire = notes.iter().map(|x| x.1).fold(f64::INFINITY, f64::min);
                // les autres suites ne sont plus éligibles ; leur note reste sous celles des suites rejugées (affichage)
                for x in done.iter_mut() {
                    x.0 = x.0.min(pire - 0.01);
                    x.2 = false;
                }
                for (i, v) in notes {
                    done[i].0 = v;
                    done[i].2 = true;
                }
                rejugees = true;
            }
        }
        let full = full || rejugees;
        // cfg `renote` = m (2026-12-22) : la meilleure note parmi des dizaines de suites, toutes jouées dans les mêmes mondes, est
        // surestimée (malédiction de l'optimiseur). Les `renote_k` meilleures suites (5 par défaut) sont rejouées dans m mondes
        // NEUFS, les mêmes pour toutes, et l'on choisit parmi elles sur la moyenne de tous les mondes. Les
        // graines sortent de celles du faisceau : aucun tirage de plus dans `self.rng`.
        let m = self.cfg.num("renote", 0.0) as usize;
        if m > 0 {
            // Rejoue une suite dans un monde neuf (graine `w`) et la note comme le faisceau ; un coup impossible dans ce monde est
            // sauté.
            let rejoue = |s: &SearchAgent, seq: &[Value], w: i128| -> Res<f64> {
                set_counters(g, n0);
                let mut c = racine(w);
                let (last, debut) = seq.split_last().expect("suite vide");
                let mut legal: Option<Vec<Value>> = None;
                for a in debut {
                    if legal.as_ref().is_some_and(|l| !l.contains(a)) {
                        continue;
                    }
                    let (c2, dd) = advance(&c, a)?;
                    let Some(dd) = dd else {
                        // partie finie avant la fin de la suite
                        c = c2;
                        rollout_policy(&mut c, s.horizon, 600, Some(&s.cfg));
                        return s.value(&mut c, me);
                    };
                    (c, legal) = (c2, dd.options);
                }
                let ok = legal.is_none_or(|l| l.contains(last));
                value(s, &c, if ok { last } else { &end })
            };
            let mut cand: Vec<usize> = (0..done.len()).filter(|&i| !full || done[i].2).collect();
            cand.sort_by(|&x, &y| done[y].0.partial_cmp(&done[x].0).unwrap_or(std::cmp::Ordering::Equal).then(x.cmp(&y)));
            cand.truncate((self.cfg.num("renote_k", 5.0) as usize).max(1));
            if cand.len() > 1 {
                let mut r = PyRandom::new(worlds[0] * 31 + 17);
                let neufs: Vec<i128> = (0..m).map(|_| r.getrandbits(30) as i128).collect();
                let n = worlds.len() as f64;
                for &i in &cand {
                    let mut tot = 0.0;
                    for &w in &neufs {
                        tot += rejoue(self, &done[i].1, w)? + pris[i];
                    }
                    done[i].0 = (n * done[i].0 + tot) / (n + m as f64);
                }
            }
            // les autres suites gardent leur note du faisceau mais ne sont plus éligibles
            for (i, x) in done.iter_mut().enumerate() {
                x.2 = cand.contains(&i);
            }
        }
        let full = full || m > 0;
        let (mut best_v, mut best) = (-1e18, None);
        let mut first: Vec<(String, (f64, Value))> = vec![];
        let mut part: Vec<(String, (f64, Value))> = vec![];
        fn upd(m: &mut Vec<(String, (f64, Value))>, k: String, v: f64, a: &Value) {
            match m.iter_mut().find(|x| x.0 == k) {
                Some(e) => {
                    if v > e.1 .0 {
                        e.1 = (v, a.clone());
                    }
                }
                None => m.push((k, (v, a.clone()))),
            }
        }
        for (v, seq, ok) in &done {
            if full && !ok {
                upd(&mut part, py_repr(g, &seq[0]), *v, &seq[0]);
                continue;
            }
            if *v > best_v + 1e-9 {
                best_v = *v;
                best = Some(seq.clone());
            }
            upd(&mut first, py_repr(g, &seq[0]), *v, &seq[0]);
        }
        let mut scored = vec![];
        for a in opts {
            let k = py_repr(g, a);
            if let Some(e) = first.iter().find(|x| x.0 == k) {
                scored.push(e.1.clone());
            } else if let Some(e) = part.iter().find(|x| x.0 == k) {
                scored.push(e.1.clone());
            }
        }
        Ok((best.expect("turn_search : aucune suite"), best_v, scored))
    }

    /// Réactions utiles (cfg `react_utile`, 2026-11-29). Sur 99 parties avec `open=12` (graines 920000-920099,
    /// `riftbound/replays/riftatlas/reactions_detail.js`), l'IA jouait des sorts de combat pour rien : Stupefy ou
    /// Discipline sans showdown ouvert, En Garde à 2 de Might contre 6. Hors décision « main », on retire :
    /// 1. un sort de combat de la main (Might « this turn », ou « stun ») quand aucun showdown n'est ouvert ;
    /// 2. un sort de combat quand, après lui, l'écart de Might au battlefield reste négatif pour `me`
    ///    (`PolicyAgent::react_margin` : la carte jouée sur une copie, chaîne résolue) ;
    /// 3. un sort de combat dans un showdown où `me` n'a aucune unité sur le battlefield.
    /// Une carte qui n'est pas dans la main (carte cachée révélée) et « pass » restent toujours.
    fn useful_reactions(&self, g: &mut Game, me: usize, opts: Vec<Value>) -> Res<Vec<Value>> {
        let open_bf = match &g.sd {
            Some(sd) if sd.stage == "open" => Some(sd.bf),
            _ => None,
        };
        let pol = PolicyAgent { cfg: self.cfg.clone(), plan: None };
        let mut out = vec![];
        for a in opts {
            let card = if kind_of(&a) == "play" {
                let uid = a.list()[1].clone();
                g.p[me].hand.iter().copied().find(|&x| Value::from(g.o(x).uid) == uid)
            } else {
                None
            };
            let Some(c) = card else {
                out.push(a);
                continue;
            };
            // règle 4 (demande de l'utilisateur, 2026-11-29 : « régler le problème des réactions sans unité à
            // défendre, c'est-à-dire des sorts jetés dans le vent »). Showdown ouvert à un battlefield où `me` n'a
            // aucune unité, chaîne vide (on ne répond pas à une carte) : un sort n'est gardé que s'il empêche la
            // conquête, c'est-à-dire si l'adversaire n'a plus d'unité sur ce battlefield une fois le sort résolu.
            // Vu avec les règles 1 à 3 : 27 sorts joués ainsi sans empêcher la conquête (Hidden Blade, Wages of
            // Pain, Star-Crossed, Show of Strength, Block sur une unité ailleurs…).
            if let Some(bf) = open_bf {
                if g.spec(c).type_ == "Spell" && g.chain.is_empty() && g.units(Some(me), Some(Loc::Bf(bf))).is_empty() {
                    if pol.denies_conquest(g, me, bf, &a)? {
                        out.push(a);
                    }
                    continue;
                }
            }
            let (trick, stun) = {
                let sp = g.spec(c);
                (is_trick(sp), sp.type_ == "Spell" && sp.text.to_lowercase().contains("stun"))
            };
            if !trick && !stun {
                out.push(a);
                continue;
            }
            match open_bf {
                None => {
                    // règle 1, avec l'exception donnée par l'utilisateur (2026-11-29) : « on utilise Discipline avant
                    // tout pour la Might, c'est + la draw ; cependant quand on n'a pas de play, on peut utiliser
                    // Discipline pour draw pour trouver des solutions ». Pas de play = aucune autre carte de la main
                    // payable avec toutes ses runes, sorts de combat mis à part.
                    let draws = g.spec(c).text.to_lowercase().contains("draw");
                    let runes = g.p[me].runes.len() as i64;
                    let other_play = g.p[me].hand.iter().any(|&x| {
                        let sp = g.spec(x);
                        x != c
                            && (sp.e + sp.p) as i64 <= runes
                            && !(is_trick(sp) || sp.type_ == "Spell" && sp.text.to_lowercase().contains("stun"))
                    });
                    if draws && !other_play {
                        out.push(a);
                    }
                    continue;
                }
                Some(bf) => {
                    // règle 3 (même jour, après 100 parties avec les règles 1 et 2 : Stupefy ×23 et Discipline ×11
                    // joués dans un showdown perdu quand même, la moitié sans unité à soi sur le battlefield) : un
                    // sort de combat ne sert à rien là où `me` n'a aucune unité.
                    if g.units(Some(me), Some(Loc::Bf(bf))).is_empty() {
                        continue;
                    }
                    // règle 2, étendue à l'étourdissement
                    if pol.react_margin(g, me, bf, &a)?.is_some_and(|m| m < 0.0) {
                        continue;
                    }
                    out.push(a);
                }
            }
        }
        Ok(out)
    }

    /// `react_plan` et `react_mix` d'une décision hors « main » (voir `decide_search`) ; le coach, qui appelle `pick`, s'en sert aussi.
    pub fn prepare_reaction(&mut self, g: &Game, d: &Decision) {
        self.suite_react = match &self.tplan {
            Some((t, s)) if d.kind != "main" && *t == (g.turn_no, d.player) && self.cfg.truthy("react_plan", false) => s.clone(),
            _ => vec![],
        };
        self.mix_react = if d.kind != "main" { self.cfg.num("react_mix", 0.0) } else { 0.0 };
    }

    /// `decide(g, d)` de SearchAgent / PlanAgent.
    fn decide_search(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        let all = d.options.as_ref().expect("décision sans options");
        if all.len() == 1 {
            return Ok(all[0].clone());
        }
        let mut opts = all.clone();
        let me = d.player;
        opts.retain(|a| crate::vod::coup_utile(&self.cfg, g, me, a)); // « end » ou « pass » reste toujours
        if opts.len() == 1 {
            return Ok(opts[0].clone());
        }
        if d.kind != "main" && self.cfg.truthy("react_utile", false) {
            let f = self.useful_reactions(g, me, opts.clone())?;
            if !f.is_empty() {
                opts = f;
            }
            if opts.len() == 1 {
                return Ok(opts[0].clone());
            }
        }
        if d.kind != "main" {
            opts = crate::vod::filtre_reactions(&self.cfg, g, me, opts);
            if opts.len() == 1 {
                return Ok(opts[0].clone());
            }
        }
        if self.search == "turn" && d.kind == "main" && !self.cfg.truthy("turn_replan", false) {
            // cfg `h_replan` (2026-12-22, 9 matchs de pros) : une carte piochée ou une réaction adverse depuis le plan : on
            // cherche à nouveau
            if self.cfg.truthy("h_replan", false) && self.tplan.as_ref().is_some_and(|t| t.0 == (g.turn_no, me)) {
                let v = vu(g, me);
                if v.0.iter().any(|u| !self.tvu.0.contains(u)) || v.1 < self.tvu.1 {
                    self.tplan = None;
                }
            }
            // cfg `h_surprise` (2026-12-24, éteint) : la suite prévue reste légale (« finir » l'est toujours) quand elle n'a plus de sens. On
            // cherche à nouveau si, depuis qu'elle est choisie, l'adversaire a joué une carte (de sa main ou face cachée, contrée ou non), si
            // j'ai joué une carte ou une capacité pendant un showdown, ou si j'ai pioché.
            if self.cfg.truthy("h_surprise", false) && self.tplan.as_ref().is_some_and(|t| t.0 == (g.turn_no, me)) {
                let (main, jouees, _) = connu(g, me);
                if self.tadv.2 || jouees > self.tadv.1 || !main.is_subset(&self.tadv.0) {
                    self.tplan = None;
                }
            }
            // cfg `enclume` (2026-12-25, éteint) : une carte vient d'être bannie et n'est jouable que ce tour ; la suite prévue ne la connaît pas
            if self.cfg.num("enclume", 0.0) > 0.0 && self.tplan.is_some() && !crate::vod::bannies(g, me).is_subset(&self.tban) {
                self.tplan = None;
            }
            // on suit la suite choisie tant que son prochain coup est légal
            if let Some(tp) = self.tplan.as_mut() {
                if tp.0 == (g.turn_no, me) && !tp.1.is_empty() && opts.contains(&tp.1[0]) {
                    let a = tp.1.remove(0);
                    return Ok(self.ordre(g, me, a, all));
                }
            }
        }
        if self.cfg.truthy("respect_ambush", false) && d.kind == "main" {
            let f: Vec<Value> = opts.iter().filter(|a| !self.risky_attack(g, me, a)).cloned().collect();
            if !f.is_empty() {
                opts = f;
            }
        }
        if opts.len() > self.max_cands {
            let mut o2 = vec![opts[0].clone()];
            o2.extend(self.rng.sample(&opts[1..], self.max_cands - 1));
            opts = o2;
        }
        if d.kind != "main" {
            if let Some(a) = self.retenu(g, me, all) {
                return Ok(a);
            }
        }
        // Réglages des décisions hors « main » (2026-12-22, éteints par défaut), lus par `one` :
        // - `react_plan` : à mon tour, la simulation joue la suite déjà choisie par `turn_search` au lieu de la politique, qui
        //   vide la main (« passer » semblait alors ne rien garder) ;
        // - `react_mix` = m : part de la note prise trois tours simulés plus loin (horizon 2 de plus), comme `h_mix`.
        self.prepare_reaction(g, d);
        if self.cfg.truthy("react_n", false) && d.kind != "main" {
            // « Très fort » (2026-10-27) : budget réduit (react_n tirages) pour les décisions autres que « main »
            let n0 = self.samples;
            self.samples = self.cfg.num("react_n", 0.0) as usize;
            let r = self.pick(g, d, &opts).and_then(|p| self.tie_break(g, d, &opts, p));
            self.samples = n0;
            return r;
        }
        let p = self.pick(g, d, &opts)?;
        let a = self.tie_break(g, d, &opts, p)?;
        Ok(if d.kind == "main" { self.ordre(g, me, a, all) } else { a })
    }

    /// cfg `h_ordre` (2026-12-22, marques « mauvais moment » de l'utilisateur) : la suite choisie joue un sort de combat
    /// puis envoie des unités au battlefield concerné ; un humain attaque d'abord et joue le sort pendant le showdown, une
    /// fois l'adversaire engagé. Renvoie le déplacement et retient le sort (`retenu` le joue au showdown).
    fn ordre(&mut self, g: &Game, me: usize, a: Value, opts: &[Value]) -> Value {
        if !self.cfg.truthy("h_ordre", false) || g.sd.is_some() || !g.chain.is_empty() || !crate::vod::est_sort_de_combat(g, &a) {
            return a;
        }
        let uids = self.cfg.truthy("ordre2", false);
        let Some(tp) = self.tplan.as_mut().filter(|t| t.0 == (g.turn_no, me)) else { return a };
        // le sort attend si un déplacement prévu plus loin dans la suite mène au combat qu'il sert ; en attendant, la suite
        // continue avec son prochain coup (unités posées avant l'attaque comprises)
        if !tp.1.iter().any(|mv| kind_of(mv) == "move" && crate::vod::sert_a_l_attaque(g, &a, mv, uids)) {
            return a;
        }
        let Some(j) = tp.1.iter().position(|x| !crate::vod::est_sort_de_combat(g, x)) else { return a };
        if !opts.contains(&tp.1[j]) {
            return a;
        }
        let suite = tp.1.remove(j);
        let avant: Vec<Value> = tp.1.drain(..j).collect();
        self.retenus.retain(|x| x.0 == g.turn_no);
        self.retenus.push((g.turn_no, a));
        self.retenus.extend(avant.into_iter().map(|x| (g.turn_no, x)));
        suite
    }

    /// Sort retenu par `ordre` : joué au showdown ouvert par `me`, quand la chaîne est vide, si sa cible y est encore et
    /// qu'il reste un défenseur ; sinon il est gardé en main.
    fn retenu(&mut self, g: &Game, me: usize, opts: &[Value]) -> Option<Value> {
        if self.retenus.is_empty() || g.tp != me || !g.chain.is_empty() {
            return None;
        }
        g.sd.as_ref()?;
        self.retenus.retain(|x| x.0 == g.turn_no);
        while !self.retenus.is_empty() {
            let a = self.retenus.remove(0).1;
            if let Some(o) = opts.iter().find(|o| crate::vod::meme_carte_et_cibles(o, &a)) {
                if crate::vod::utile_au_showdown(g, me, o) {
                    return Some(o.clone());
                }
            }
        }
        None
    }
}

impl Agent for SearchAgent {
    fn start(&mut self, _g: &mut Game) {}
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        // `mull2=2` : la règle remplace aussi le mulligan des plans de légende (ceux de la table)
        if let Some(p) = self.plan.as_ref().filter(|_| self.cfg.num("mull2", 0.0) < 2.0) {
            if let Some(r) = p.mulligan(g, pid)? {
                return Ok(r);
            }
        }
        heur_mulligan(&self.cfg, g, pid)
    }
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        if let Some(p) = &self.plan {
            if let Some(r) = p.choose(g, pid, kind, options, ctx)? {
                return Ok(r);
            }
        }
        if crate::vod::log_on() {
            crate::vod::log_choose(g, kind, options);
        }
        if let Some(i) = crate::vod::choose(&self.cfg, g, kind, options) {
            return Ok(i);
        }
        if let Some(i) = crate::vod::cible_epee(&self.cfg, g, pid, kind, options, ctx.g("gear").opt_obj())? {
            return Ok(i);
        }
        if self.cfg.truthy("choix", false) {
            if let Some(i) = choix::choisir(g, pid, kind, options, ctx)? {
                return Ok(i);
            }
        }
        heur_choose(g, pid, kind, options, ctx)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        let (cut, sig) = self.no_repeat(g, d);
        let d = cut.as_ref().unwrap_or(d);
        let a = match self.wild_move(d) {
            Some(a) => a,
            None => self.decide_search(g, d)?,
        };
        if crate::vod::log_on() {
            if let Some(o) = d.options.as_ref().filter(|o| o.len() > 1) {
                crate::vod::log_decision(g, d.player, &d.kind, o, &a)?;
            }
        }
        self.reagi(d, &a);
        for s in sig {
            self.seen.1.push((s, a.clone()));
        }
        Ok(a)
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
    fn wide_choice(&self, card: &str) -> bool {
        card == "Star-Crossed" && self.cfg.truthy("vod_sc", false)
    }
    fn as_any(&mut self) -> Option<&mut dyn std::any::Any> {
        Some(self)
    }
}
