//! Politique de simulation (`PolicyAgent`, `rollout_policy`).
#[allow(unused_imports)]
use super::*;

// ---------------------------------------------------------------------- politique de simulation
/// `best_target_score(g, pid)`
pub fn best_target_score(_g: &Game, _pid: usize) -> i64 {
    0
}

/// `PolicyAgent` (et `plans.PlanPolicy` quand `plan` est posé : choix de résolution du plan). Jeu à règles fixes,
/// sans copie : politique des simulations et adversaire de référence.
#[derive(Clone, Default)]
pub struct PolicyAgent {
    pub cfg: Arc<Cfg>,
    pub plan: Option<Arc<dyn Plan>>,
}

impl PolicyAgent {
    pub fn new() -> PolicyAgent {
        PolicyAgent::default()
    }

    fn pol_react(&self) -> bool {
        self.cfg.truthy("pol_react", conf().pol_react)
    }

    fn ambush(&self) -> bool {
        match self.cfg.get("ambush") {
            None => conf().pol_ambush != 0.0,
            Some(v) => v.truthy(),
        }
    }

    /// `decide(g, d)` (sans `&mut self` : la politique n'a pas d'état)
    pub fn decide_pol(&self, g: &mut Game, d: &Decision) -> Res<Value> {
        if conf().lazy_check && d.options.is_none() {
            return self.lazy_check(g, d);
        }
        if d.kind != "main" {
            return self.react(g, d);
        }
        self.main(g, d)
    }

    /// `_lazy_check(g, d)` : RB_LAZY_CHECK=1 : le coup choisi sans la liste des coups doit être celui choisi avec la
    /// liste complète (contrôle, lent).
    pub fn lazy_check(&self, g: &mut Game, d: &Decision) -> Res<Value> {
        let r = if d.kind != "main" { self.react(g, d)? } else { self.main(g, d)? };
        if d.kind != "main" && !self.pol_react() {
            return Ok(r);
        }
        let opts = match d.kind {
            "main" => g.options_main(d.player)?,
            "focus" => g.options_focus(d.player)?,
            _ => g.options_priority(d.player)?,
        };
        let full = Decision { kind: d.kind, player: d.player, options: Some(opts) };
        let r2 = if d.kind != "main" { self.react(g, &full)? } else { self.main(g, &full)? };
        if r != r2 {
            panic!("coup sans liste {r:?} != coup avec la liste {r2:?} ({})", d.kind);
        }
        Ok(r)
    }

    /// `combat_margin(g, pid, bf, extra)`
    pub fn combat_margin(&self, g: &mut Game, pid: usize, bf: usize, extra: &[O]) -> Res<(i64, i64)> {
        let mut mine = 0;
        for u in g.units(Some(pid), Some(Loc::Bf(bf))) {
            if !g.o(u).stunned {
                mine += 0.max(g.might(u)?);
            }
        }
        let mut ex = 0;
        for &u in extra {
            ex += 0.max(g.might(u)?);
        }
        mine += ex;
        let mut theirs = 0;
        for u in g.units(Some(1 - pid), Some(Loc::Bf(bf))) {
            if !g.o(u).stunned {
                theirs += 0.max(g.might(u)?);
            }
        }
        Ok((mine, theirs))
    }

    /// `main(g, d)`
    pub fn main(&self, g: &mut Game, d: &Decision) -> Res<Value> {
        // Decision sans coups (Game.advance(lazy=True), simulations) : on génère seulement les familles de coups dont la
        // politique a besoin, dans l'ordre où elle les regarde (mêmes décisions qu'avec la liste complète).
        self.main_inner(g, d.player, d.options.as_deref())
    }

    /// `_main(g, pid, opts)`
    pub fn main_inner(&self, g: &mut Game, pid: usize, opts: Option<&[Value]>) -> Res<Value> {
        let (mut plays, mut moves, acts): (Vec<Value>, Vec<Value>, Vec<Value>);
        match opts {
            None => {
                acts = crate::actions::ability_options(g, pid, false, false, true, false)?;
                plays = vec![];
                moves = vec![];
            }
            Some(o) => {
                plays = o.iter().filter(|x| kind_of(x) == "play").cloned().collect();
                moves = o.iter().filter(|x| kind_of(x) == "move").cloned().collect();
                acts = o.iter().filter(|x| kind_of(x) == "act").cloned().collect();
            }
        }
        // 1. valeur gratuite : capacités qui piochent / rampent (Hook)
        for o in &acts {
            if let Value::Int(uid) = o.list()[1] {
                if let Some(src) = g.obj(uid as u32) {
                    if g.cname(src) == "Baited Hook" {
                        return Ok(o.clone());
                    }
                }
            }
        }
        // 2. attaquer ou conquérir
        if opts.is_none() {
            moves = crate::actions::move_options(g, pid)?;
        }
        let tempo = conf().tempo;
        let (mut best, mut bv): (Option<Value>, f64) = (None, 0.0);
        for o in &moves {
            let l = o.list();
            let units: Vec<O> = l[1].list().iter().map(|u| g.obj(u.int() as u32).expect("g.obj None")).collect();
            let Some(Loc::Bf(dest)) = loc_of(&l[2]) else { continue };
            let bctrl = g.bfs[dest].ctrl;
            let (mine, theirs) = self.combat_margin(g, pid, dest, &units)?;
            let mut v = if theirs == 0 {
                if bctrl != Some(pid) {
                    5.0
                } else {
                    0.0
                }
            } else if mine > theirs {
                3.0 + 0.2 * (mine - theirs) as f64
            } else {
                -1.0
            };
            if tempo && bctrl == Some(1 - pid) && g.p[1 - pid].points >= g.victory - 1 && mine > theirs {
                v += 4.0; // casser la tenue gagnante avant de conquérir ailleurs
            }
            v -= 0.1 * units.len() as f64;
            if v > bv {
                best = Some(o.clone());
                bv = v;
            }
        }
        if let Some(b) = best {
            return Ok(b);
        }
        // 3. jouer la plus grosse unité possible
        if opts.is_none() {
            if let Some(o) = self.play_lazy(g, pid)? {
                return Ok(o);
            }
            plays = vec![];
        }
        if !plays.is_empty() && self.ambush() {
            plays.retain(|o| {
                let c = self.card_of(g, o).expect("card_of None (Python : AttributeError)");
                !holds_ambush(g, pid, g.spec(c))
            });
        }
        let mut units: Vec<Value> = plays.iter().filter(|o| self.is_unit(g, o)).cloned().collect();
        if !units.is_empty() {
            units.sort_by_key(|o| -(g.spec(self.card_of(g, o).unwrap()).might.unwrap_or(0) as i64));
            return Ok(units[0].clone());
        }
        // 4. équipements / sorts
        if !plays.is_empty() && self.cfg.truthy("pol_keep", false) {
            // (essai) garder les sorts [Reaction] pour les fenêtres de réaction
            plays.retain(|o| !self.reaction_card(g, o));
        }
        if !plays.is_empty() && self.cfg.truthy("pol_trick", conf().pol_trick) {
            // (2026-10-10) garder les sorts de combat (is_trick) pour les showdowns
            plays.retain(|o| !self.trick_card(g, o));
        }
        plays.retain(|o| crate::vod::coup_utile(&self.cfg, g, pid, o));
        if let Some(p) = plays.first() {
            return Ok(p.clone());
        }
        if let Some(o) = acts.iter().find(|o| crate::vod::coup_utile(&self.cfg, g, pid, o)) {
            return Ok(o.clone());
        }
        Ok(tup(&["end"]))
    }

    /// `_play_lazy(g, pid)` : étapes 3 et 4 de _main sans la liste complète des cartes jouables.
    pub fn play_lazy(&self, g: &mut Game, pid: usize) -> Res<Option<Value>> {
        let mut cands: Vec<(O, &'static str, Option<O>)> = vec![];
        let mut seen: Vec<(String, &'static str)> = vec![];
        for (c, src) in crate::actions::playable_cards(g, pid) {
            let key = (g.cname(c).to_string(), src);
            if seen.contains(&key) && src != "facedown" {
                continue;
            }
            seen.push(key);
            let k = self.card_of(g, &Value::Tuple(vec!["play".into(), g.o(c).uid.into()]));
            cands.push((c, src, k));
        }
        let mut units: Vec<(O, &'static str, O)> =
            cands.iter().filter_map(|&(c, s, k)| k.filter(|&k| g.spec(k).type_ == "Unit").map(|k| (c, s, k))).collect();
        if self.ambush() {
            units.retain(|x| !holds_ambush(g, pid, g.spec(x.2)));
        }
        units.sort_by_key(|x| -(g.spec(x.2).might.unwrap_or(0) as i64)); // tri stable : l'ordre des cartes à égalité
        for (c, src, _) in units {
            let chs = crate::actions::card_choices(g, pid, c, src, false, false, false)?;
            if let Some(ch) = chs.into_iter().next() {
                return Ok(Some(Value::Tuple(vec!["play".into(), g.o(c).uid.into(), src.into(), ch.into()])));
            }
        }
        let keep = self.cfg.truthy("pol_keep", false);
        let trick = self.cfg.truthy("pol_trick", conf().pol_trick);
        for (c, src, k) in cands {
            if k.is_some_and(|k| g.spec(k).type_ == "Unit") {
                continue; // (aucun choix : vu ci-dessus)
            }
            let o = Value::Tuple(vec!["play".into(), g.o(c).uid.into()]);
            if keep && self.reaction_card(g, &o) || trick && self.trick_card(g, &o) || !crate::vod::coup_utile(&self.cfg, g, pid, &o) {
                continue;
            }
            let chs = crate::actions::card_choices(g, pid, c, src, false, false, false)?;
            if let Some(ch) = chs.into_iter().next() {
                return Ok(Some(Value::Tuple(vec!["play".into(), g.o(c).uid.into(), src.into(), ch.into()])));
            }
        }
        Ok(None)
    }

    /// `reaction_card(g, o)`
    pub fn reaction_card(&self, g: &Game, o: &Value) -> bool {
        self.card_of(g, o).is_some_and(|c| g.spec(c).type_ == "Spell" && kw(g.spec(c), "Reaction"))
    }

    /// `trick_card(g, o)`
    pub fn trick_card(&self, g: &Game, o: &Value) -> bool {
        self.card_of(g, o).is_some_and(|c| is_trick(g.spec(c)))
    }

    /// `is_unit(g, o)`
    pub fn is_unit(&self, g: &Game, o: &Value) -> bool {
        self.card_of(g, o).is_some_and(|c| g.spec(c).type_ == "Unit")
    }

    /// `card_of(g, o)` : carte d'une action `("play", uid, ...)` (main, champion, défausse, cartes cachées).
    pub fn card_of(&self, g: &Game, o: &Value) -> Option<O> {
        let uid = &o.list()[1];
        for pl in &g.p {
            for z in [&pl.hand, &pl.champ, &pl.trash] {
                for &c in z {
                    if Value::from(g.o(c).uid) == *uid {
                        return Some(c);
                    }
                }
            }
        }
        for b in &g.bfs {
            for &c in &b.facedowns {
                if Value::from(g.o(c).uid) == *uid {
                    return Some(c);
                }
            }
        }
        None
    }

    /// `react(g, d)` : une carte ou « passer » (`react_cartes`), puis, avec `h_sortie`, la capacité de ma légende si elle vaut mieux.
    pub fn react(&self, g: &mut Game, d: &Decision) -> Res<Value> {
        let a = self.react_cartes(g, d)?;
        if d.kind == "focus" && g.tp == d.player && self.cfg.truthy("h_sortie", false) {
            return self.capacite_legende(g, d, a);
        }
        Ok(a)
    }

    /// `react` sans la légende.
    pub fn react_cartes(&self, g: &mut Game, d: &Decision) -> Res<Value> {
        let pid = d.player;
        let pass = tup(&["pass"]);
        let bf = match &g.sd {
            Some(sd) if sd.stage == "open" => sd.bf,
            _ => return Ok(if self.cfg.truthy("h_contre", false) { self.contre(g, d)?.unwrap_or(pass) } else { pass }),
        };
        let pr = self.pol_react();
        if pr && g.units(Some(pid), Some(Loc::Bf(bf))).is_empty() {
            return Ok(pass); // (react_best passerait : inutile de générer les cartes)
        }
        let plays: Vec<Value> = match &d.options {
            None => {
                // Game.advance(lazy=True) : seulement les cartes (timed_options)
                let closed = d.kind == "priority";
                crate::actions::play_options(g, pid, closed, true, false)?
            }
            Some(o) => o.iter().filter(|x| kind_of(x) == "play").cloned().collect(),
        };
        if plays.is_empty() {
            return Ok(pass);
        }
        if pr {
            return self.react_best(g, pid, bf, &plays);
        }
        let (mine, theirs) = self.combat_margin(g, pid, bf, &[])?;
        let losing = mine <= theirs && !g.units(Some(pid), Some(Loc::Bf(bf))).is_empty();
        if losing && g.rng.random() < 0.8 {
            return Ok(plays[0].clone());
        }
        Ok(pass)
    }

    /// cfg `h_sortie` (2026-12-24, éteint) : à mon tour, showdown ouvert, activer ma légende (Akali, Rogue Assassin : ramener l'unité à
    /// la base) au lieu de `sinon`, la carte ou le « passer » de `react_cartes`. Chaque coup est joué, mon tour fini aussitôt, et la
    /// position notée au début du tour suivant, comme au niveau 8 ; à égalité, `sinon`. Sans ce réglage, la recherche croit qu'une unité
    /// envoyée au combat y reste. Dans ces essais le réglage est éteint : pas de récursion, mais une sortie plus tard dans le même
    /// showdown n'y est pas vue. Les essais lisent la main adverse de `g` : dans une vraie partie, passer une copie `determinize`.
    fn capacite_legende(&self, g: &mut Game, d: &Decision, sinon: Value) -> Res<Value> {
        let pid = d.player;
        let acts = match &d.options {
            None => crate::actions::ability_options(g, pid, false, true, false, false)?,
            Some(o) => o.iter().filter(|x| kind_of(x) == "act").cloned().collect(),
        };
        let mut opts = vec![sinon.clone()];
        opts.extend(acts.into_iter().filter(|a| matches!(a.list()[1], Value::Tuple(_)))); // ('legend', pid)
        if opts.len() == 1 {
            return Ok(sinon);
        }
        let mut cfg = (*self.cfg).clone();
        cfg.set("h_sortie", CfgV::Num(0.0));
        let pol = PolicyAgent { cfg: Arc::new(cfg), plan: None };
        let mut ev = conf().ev.clone();
        ev.val = self.cfg.num("val", 0.0) as usize;
        let agents: Vec<Box<dyn Agent>> = g.agents.0.iter().map(|x| x.clone_box()).collect();
        let n0 = counters(g);
        let r = replique::Replique { pol: &pol, ev: Some(&ev), agents: &agents }.meilleur(g, pid, &opts);
        set_counters(g, n0);
        Ok(r.unwrap_or(sinon)) // Err : la partie simulée finit pendant un calcul
    }

    /// cfg `h_contre` (2026-12-22, 12 matchs de pros) : hors showdown, le joueur simulé contre un gros sort adverse (4 en
    /// énergie et power, ou qui vise une de ses unités de coût 4) avec son contre le moins cher. Les mondes tirés
    /// (`determinize`) donnent la probabilité qu'il en ait un.
    fn contre(&self, g: &mut Game, d: &Decision) -> Res<Option<Value>> {
        let pid = d.player;
        let Some(&it) = g.chain.last() else { return Ok(None) };
        let i = g.it(it);
        if i.ctrl == pid || i.kind != "spell" || i.uncounterable {
            return Ok(None);
        }
        let Some(c) = i.card else { return Ok(None) };
        let sp = g.spec(c);
        let chere = i.targets.iter().filter_map(|t| t.0).filter_map(|u| g.obj(u)).any(|u| g.o(u).ctrl == pid && g.spec(u).e >= 4);
        if sp.e + sp.p < 4 && !chere {
            return Ok(None);
        }
        if !g.p[pid].hand.iter().any(|&h| g.spec(h).type_ == "Spell" && g.spec(h).text.contains("Counter")) {
            return Ok(None);
        }
        let plays: Vec<Value> = match &d.options {
            None => crate::actions::play_options(g, pid, true, false, false)?,
            Some(o) => o.iter().filter(|x| kind_of(x) == "play").cloned().collect(),
        };
        Ok(plays
            .into_iter()
            .filter(|p| matches!(p.list().get(3), Some(Value::Map(m)) if m.get("item").is_some()))
            .min_by_key(|p| self.card_of(g, p).map_or(99, |c| g.spec(c).e + g.spec(c).p)))
    }

    /// `react_best(g, pid, bf, plays)` : chaque sort jouable (REACT_CANDS au plus) est essayé sur une copie, la chaîne
    /// résolue, puis noté par l'écart de Might au battlefield ; on joue le meilleur s'il améliore l'écart obtenu en
    /// passant et que, sans lui, pid ne gagne pas le combat.
    pub fn react_best(&self, g: &mut Game, pid: usize, bf: usize, plays: &[Value]) -> Res<Value> {
        let pass = tup(&["pass"]);
        if g.units(Some(pid), Some(Loc::Bf(bf))).is_empty() {
            return Ok(pass);
        }
        let base =
            if !g.chain.is_empty() { self.react_margin(g, pid, bf, &pass)? } else { Some(self.margin_now(g, pid, bf)? as f64) };
        let Some(base) = base else { return Ok(pass) };
        if base > 0.0 {
            return Ok(pass);
        }
        let (mut best, mut bv) = (None, base);
        for o in plays.iter().take(REACT_CANDS) {
            let v = self.react_margin(g, pid, bf, o)?;
            if let Some(v) = v {
                if v > bv + 1e-9 {
                    best = Some(o.clone());
                    bv = v;
                }
            }
        }
        Ok(best.unwrap_or(pass))
    }

    /// `margin_now(g, pid, bf)`
    pub fn margin_now(&self, g: &mut Game, pid: usize, bf: usize) -> Res<i64> {
        let (mine, theirs) = self.combat_margin(g, pid, bf, &[])?;
        Ok(mine - theirs)
    }

    /// Après `a` et la résolution de la chaîne (sur une copie, comme `react_margin`), l'adversaire de `pid` n'a plus
    /// aucune unité à `bf` (ou `pid` a gagné) : la conquête est empêchée.
    pub fn denies_conquest(&self, g: &mut Game, pid: usize, bf: usize, a: &Value) -> Res<bool> {
        let n0 = counters(g);
        let r = (|| {
            let mut c = g.clone_game();
            c.agents = Agents(g.agents.0.iter().map(|x| x.clone_box()).collect());
            c.apply(a);
            for _ in 0..80 {
                if c.chain.is_empty() && c.chain_origin.is_none() && c.trigq.is_empty() {
                    break;
                }
                let Some(dd) = c.advance(true) else {
                    return Ok(c.winner == Some(pid as i64));
                };
                if dd.kind != "priority" {
                    break;
                }
                c.apply(&tup(&["pass"]));
            }
            Ok(c.units(Some(1 - pid), Some(Loc::Bf(bf))).is_empty())
        })();
        set_counters(g, n0);
        r
    }

    /// `react_margin(g, pid, bf, a)` : écart de Might à bf pour pid après a et la résolution de la chaîne (copie ;
    /// compteurs d'objets restaurés). +1000 / −1000 si la partie finit ; None si a n'a pas pu être joué.
    pub fn react_margin(&self, g: &mut Game, pid: usize, bf: usize, a: &Value) -> Res<Option<f64>> {
        let n0 = counters(g);
        let r = (|| {
            let mut c = g.clone_game();
            // c.agents = g.agents : les mêmes agents (dans la partie réelle, ceux des joueurs)
            c.agents = Agents(g.agents.0.iter().map(|x| x.clone_box()).collect());
            c.apply(a);
            for _ in 0..80 {
                if c.chain.is_empty() && c.chain_origin.is_none() && c.trigq.is_empty() {
                    break;
                }
                let dd = c.advance(true);
                let Some(dd) = dd else {
                    return Ok(Some(if c.winner == Some(pid as i64) { 1000.0 } else { -1000.0 }));
                };
                if dd.kind != "priority" {
                    break;
                }
                c.apply(&tup(&["pass"]));
            }
            Ok(Some(self.margin_now(&mut c, pid, bf)? as f64))
        })();
        set_counters(g, n0);
        r
    }
}

impl Agent for PolicyAgent {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        if let Some(p) = &self.plan {
            if let Some(r) = p.choose(g, pid, kind, options, ctx)? {
                return Ok(r);
            }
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
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        heur_mulligan(&self.cfg, g, pid)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        self.decide_pol(g, d)
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

/// `rollout_policy(g, horizon, max_steps, cfg)` : la politique joue jusqu'à ce que `horizon` tours soient passés (ou
/// la fin de la partie).
pub fn rollout_policy(g: &mut Game, horizon: i64, max_steps: usize, cfg: Option<&Arc<Cfg>>) {
    rollout_suite(g, horizon, max_steps, cfg, 0, &[])
}

/// `rollout_policy`, mais les coups « main » de `me` pendant le tour en cours sont d'abord ceux de `suite` (cfg
/// `react_plan`), tant qu'ils sont légaux ; au premier coup illégal, ou la suite finie, la politique reprend la main.
pub fn rollout_suite(g: &mut Game, horizon: i64, max_steps: usize, cfg: Option<&Arc<Cfg>>, me: usize, suite: &[Value]) {
    let (t0, mut suite) = (g.turn_no, suite.iter());
    let pol = PolicyAgent { cfg: cfg.cloned().unwrap_or_default(), plan: None };
    let stop = g.turn_no + horizon;
    // Même déplacement refait plus de `SAME_MOVE` fois dans un tour simulé : le tour est terminé à la place. Sans cela,
    // un combo qui redresse une unité à volonté (Jhin, Murderous Artist + Fiora, Worthy : graines 920045 et 980078)
    // occupe les `max_steps` coups de chaque simulation et une seule décision de l'IA dure des minutes (2026-12-01).
    const SAME_MOVE: usize = 3;
    let mut moves: (i64, Vec<Value>) = (g.turn_no, vec![]);
    for _ in 0..max_steps {
        let Some(d) = g.advance(true) else { return }; // coups générés par la politique, selon son besoin
        if d.kind == "main" && g.turn_no > stop {
            return;
        }
        if d.kind == "main" && d.player == me && g.turn_no == t0 {
            if let Some(a) = suite.next() {
                match g.options_main(me) {
                    Ok(o) if o.contains(a) => {
                        g.apply(a);
                        continue;
                    }
                    Ok(_) => suite = [].iter(),
                    Err(_) => return,
                }
            }
        }
        match pol.decide_pol(g, &d) {
            Ok(mut a) => {
                if d.kind == "main" && kind_of(&a) == "move" {
                    if moves.0 != g.turn_no {
                        moves = (g.turn_no, vec![]);
                    }
                    if moves.1.iter().filter(|m| **m == a).count() >= SAME_MOVE {
                        a = tup(&["end"]);
                    } else {
                        moves.1.push(a.clone());
                    }
                }
                g.apply(&a)
            }
            Err(_) => return,
        }
    }
}
