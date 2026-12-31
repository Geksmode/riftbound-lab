//! Agents de la table : humain, IA douce, IA scriptée.
#[allow(unused_imports)]
use crate::autojeu::agent::Alea;
use crate::autojeu::chercheur::{Chercheur, Recherche};
use super::*;

// ------------------------------------------------------------------ agents
/// `Human` : ne décide rien lui-même, lit les réponses déjà données ou lève NeedChoice. Le moteur lui propose tous
/// les choix légaux (`every_choice`).
#[derive(Clone, Default)]
pub struct Human {
    pub answers: Vec<Json>,
    pub k: usize,
}

impl Human {
    pub(super) fn next(&mut self, g: &Game, kind: &str, options: &[Value], ctx: &Map, pid: usize) -> Res<Json> {
        if self.k < self.answers.len() {
            self.k += 1;
            return Ok(self.answers[self.k - 1].clone());
        }
        let need = Need {
            kind: kind.to_string(),
            options: options.to_vec(),
            ctx: ctx.clone(),
            pid,
            ag: Box::new(g.clone()),
            seen: None,
        };
        // la première question gagne : en Python NeedChoice interrompt tout, même levée dans une simulation de l'IA
        PENDING.with(|p| {
            let mut p = p.borrow_mut();
            if p.is_none() {
                *p = Some(Interrupt::Need(Box::new(need)));
            }
        });
        Err(GameOver)
    }
}

/// `options[i]` de Python (indices négatifs compris) : l'indice réel, ou IndexError.
pub(super) fn py_index(i: &Json, n: usize) -> Result<usize, String> {
    let i = match i {
        Json::Int(i) => *i,
        Json::Bool(b) => *b as i64,
        Json::Float(_) => return Err("TypeError: list indices must be integers or slices, not float".into()),
        Json::Str(_) => return Err("TypeError: list indices must be integers or slices, not str".into()),
        Json::Null => return Err("TypeError: list indices must be integers or slices, not NoneType".into()),
        Json::Arr(_) => return Err("TypeError: list indices must be integers or slices, not list".into()),
        Json::Obj(_) => return Err("TypeError: list indices must be integers or slices, not dict".into()),
    };
    let j = if i < 0 { i + n as i64 } else { i };
    if j < 0 || j >= n as i64 {
        return Err("IndexError: list index out of range".into());
    }
    Ok(j as usize)
}

impl Agent for Human {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        let x = self.next(g, kind, options, ctx, pid)?;
        match py_index(&x, options.len()) {
            Ok(i) => Ok(i),
            Err(e) => raise(e),
        }
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        let hand = g.p[pid].hand.clone();
        let opts: Vec<Value> = hand.iter().map(|&c| Value::Obj(c)).collect();
        let out = self.next(g, "mulligan", &opts, &Map::new(), pid)?;
        let mut r = vec![];
        for i in out.arr() {
            match py_index(i, hand.len()) {
                Ok(j) => r.push(hand[j]),
                Err(e) => return raise(e),
            }
        }
        Ok(r)
    }
    fn every_choice(&self) -> bool {
        true
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
    fn as_any(&mut self) -> Option<&mut dyn std::any::Any> {
        Some(self)
    }
}

pub(super) fn human_of(a: &mut Box<dyn Agent>) -> Option<&mut Human> {
    a.as_any().and_then(|x| x.downcast_mut::<Human>())
}

/// `Gentle` : IA débutante du tutoriel : une décision sur WILD est prise au hasard parmi les coups légaux (comme
/// agents.RandomAgent), les autres par l'IA normale. Son générateur est copié avec l'état (Reprendre, rejeu).
#[derive(Clone)]
pub struct Gentle {
    pub inner: SearchAgent,
    pub wild: PyRandom,
}

pub(super) const WILD: f64 = 0.5;

impl Agent for Gentle {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        self.inner.choose(g, pid, kind, options, ctx)
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        self.inner.mulligan(g, pid)
    }
    fn start(&mut self, g: &mut Game) {
        self.inner.start(g)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        if self.wild.random() < WILD {
            let mut opts: Vec<Value> = d.options.clone().unwrap();
            if d.kind == "main" && opts.len() > 1 && self.wild.random() < 0.85 {
                opts.retain(|o| o.list()[0].str() != "end");
            }
            if d.kind != "main" && self.wild.random() < 0.6 {
                return Ok(Value::Tuple(vec!["pass".into()]));
            }
            return Ok(self.wild.choice(&opts).clone());
        }
        self.inner.decide(g, d)
    }
    fn wide_choice(&self, card: &str) -> bool {
        self.inner.wide_choice(card)
    }
    fn assigns(&self) -> bool {
        self.inner.assigns()
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

/// `ScriptAI` : l'IA rejoue les coups enregistrés d'une partie (journal `ailog`) ; au-delà du script, l'IA elle-même.
#[derive(Clone)]
pub struct ScriptAI {
    pub ag: Box<dyn Agent>,
    pub script: Vec<Json>,
    /// indices des décisions à copier au passage (banc des erreurs marquées, `banc/humain.py`) : rangées dans `CAUGHT`
    pub capture: Vec<usize>,
    /// règles de la partie enregistrée (`anciennes`)
    pub regles: i64,
}

/// Position copiée par `ScriptAI` : (partie, (Obj._n, Item._n), décision) ; `W["caught"]` de Python.
pub type Caught = (Game, (u32, u32), Decision);

thread_local! {
    pub(super) static CAUGHT: RefCell<BTreeMap<usize, Caught>> = const { RefCell::new(BTreeMap::new()) };
}

/// `ai_replay(script, capture)` (`regles` : celles de la partie, `regles_de`) : après `new()`, l'IA suit les coups enregistrés (le script est un tableau JSON) ;
/// les décisions d'indice `capture` sont copiées au passage (`caught`).
pub fn ai_replay_capture(script: &Json, capture: &[usize], regles: i64) -> Result<(), String> {
    with_w(|w| {
        ai_replay(w, script, regles)?;
        let ai = AI();
        let g = w.g();
        if let Some(s) = g.agents.0[ai].as_any().and_then(|a| a.downcast_mut::<ScriptAI>()) {
            s.capture = capture.to_vec();
        }
        Ok(())
    })
}

/// `W["caught"]` : positions copiées par `ai_replay_capture`, par indice de décision de l'IA.
pub fn caught() -> BTreeMap<usize, Caught> {
    CAUGHT.with(|c| c.borrow().clone())
}

/// `W["decks"]` : (deck de la table, deck de l'IA) de la partie en cours.
pub fn current_decks() -> Vec<TDeck> {
    W.with(|w| w.borrow().decks.clone())
}

/// `_plan_for(deck)` : plan de jeu de la table pour la légende de ce deck.
pub fn table_plan_for(d: &TDeck) -> Arc<dyn Plan> {
    plan_for(d)
}

// Mémoire de l'IA après chacune de ses décisions (5e élément d'une entrée « d » du journal, 2026-12-21) : mots tirés de
// ses deux générateurs, et suite prévue du tour s'il en reste une. Une partie reprise après un rechargement continue
// ainsi exactement comme si elle n'avait pas été interrompue, sans recalculer les coups déjà joués.
fn chercheur(a: &mut Box<dyn Agent>) -> Option<&mut SearchAgent> {
    let x = a.as_any()?;
    if x.is::<ScriptAI>() {
        return chercheur(&mut x.downcast_mut::<ScriptAI>().unwrap().ag);
    }
    x.downcast_mut::<SearchAgent>()
}

/// (indice, nombre de coups) de la ligne du journal que l'IA scriptée est en train de rejouer.
pub(super) fn ligne_enregistree(a: &mut Box<dyn Agent>) -> Option<(usize, usize)> {
    let s = a.as_any()?.downcast_mut::<ScriptAI>()?;
    let e = s.suivant()?.arr();
    Some((e.get(1)?.int()? as usize, e.get(3)?.int()? as usize))
}

/// Ligne du journal enregistré pour la question `kind` que l'IA scriptée vient de suivre.
pub(super) fn reponse_enregistree(a: &mut Box<dyn Agent>, kind: &str) -> Option<Json> {
    let s = a.as_any()?.downcast_mut::<ScriptAI>()?;
    s.suivant().filter(|e| e.arr().get(2).and_then(|x| x.str()) == Some(kind)).cloned()
}

/// L'IA de niveau 9, 10 ou 11 et ce que le robot `verif_vs` en lit ([mondes, rien, rien]).
pub fn appris(niveau: i64, graine: u64) -> (Box<dyn Agent>, Json) {
    use crate::autojeu::reseau::{du_niveau, livre};
    let r = Recherche::du_niveau(niveau);
    let meta = Json::Arr(vec![Json::Int(r.mondes as i64), Json::Null, Json::Null]);
    (Box::new(Chercheur::new(livre(du_niveau(niveau).unwrap_or(0)), graine, r)), meta)
}

/// Réglages lus sur l'IA réellement en jeu (robot `verif_vs`) : le niveau 9, 10 ou 11 remplacé en route par un autre joueur se verrait.
pub fn reglages_en_jeu(g: &mut Game) -> Json {
    for a in g.agents.0.iter_mut() {
        if let Some(c) = joueur_appris(a) {
            return Json::Arr(vec![Json::Int(c.r.mondes as i64), Json::Null, Json::Null]);
        }
        if let Some(s) = chercheur(a) {
            return super::agent_meta(s);
        }
    }
    Json::Null
}

/// Joueur appris (niveaux 9 à 11), lui-même ou derrière `ScriptAI`.
fn joueur_appris(a: &mut Box<dyn Agent>) -> Option<&mut Chercheur> {
    let x = a.as_any()?;
    if x.is::<ScriptAI>() {
        return joueur_appris(&mut x.downcast_mut::<ScriptAI>().unwrap().ag);
    }
    x.downcast_mut::<Chercheur>()
}

/// Mémoire de l'agent `a`, à la décision de (tour, joueur) `qui` (Null : agent sans mémoire de recherche).
pub(super) fn memoire(a: &mut Box<dyn Agent>, qui: (i64, usize)) -> Json {
    if let Some(c) = joueur_appris(a) {
        return Json::Arr(vec![Json::Str(c.base.alea.etat().to_string())]); // texte : un entier de 64 bits se perdrait dans la page
    }
    let Some(s) = chercheur(a) else { return Json::Null };
    let mut m = vec![Json::Int(s.rng.tires() as i64), Json::Int(s.wrng.tires() as i64)];
    if let Some((_, suite)) = s.tplan.as_ref().filter(|t| t.0 == qui && !t.1.is_empty()) {
        if let Some(v) = suite.iter().map(coup_json).collect::<Option<Vec<_>>>() {
            m.push(Json::Arr(v));
        }
    }
    Json::Arr(m)
}

/// Coup du moteur → JSON, sans perte (`val_json` confond liste et tuple) ; None : valeur qui ne s'écrit pas.
fn coup_json(v: &Value) -> Option<Json> {
    let l = |x: &[Value]| x.iter().map(coup_json).collect::<Option<Vec<_>>>().map(Json::Arr);
    Some(match v {
        Value::None => Json::Null,
        Value::Bool(b) => Json::Bool(*b),
        Value::Int(n) => Json::Int(*n),
        Value::Str(s) => Json::from(&**s),
        Value::Obj(o) => jo! { "o" => o.0 },
        Value::Rune(r) => jo! { "r" => r.0 },
        Value::Item(i) => jo! { "i" => i.0 },
        Value::Loc(Loc::Base) => jo! { "b" => -1i64 },
        Value::Loc(Loc::Bf(i)) => jo! { "b" => *i },
        Value::List(x) => l(x)?,
        Value::Tuple(x) => jo! { "t" => l(x)? },
        // choix d'une carte (cibles, options) : oublié jusqu'au 2026-12-30, la suite du tour se perdait à la reprise
        Value::Map(m) => {
            let kv = m.0.iter().map(|(k, x)| Some(Json::Arr(vec![Json::from(&**k), coup_json(x)?])));
            jo! { "m" => Json::Arr(kv.collect::<Option<Vec<_>>>()?) }
        }
        _ => return None,
    })
}

fn json_coup(j: &Json) -> Option<Value> {
    let l = |x: &Json| x.arr().iter().map(json_coup).collect::<Option<Vec<_>>>();
    let n = |k: &str| j.g(k).int();
    Some(match j {
        Json::Null => Value::None,
        Json::Bool(b) => Value::Bool(*b),
        Json::Int(n) => Value::Int(*n),
        Json::Str(s) => Value::from(s.as_str()),
        Json::Arr(_) => Value::List(l(j)?),
        Json::Obj(_) => {
            if let Some(x) = j.get("t") {
                Value::Tuple(l(x)?)
            } else if let Some(x) = j.get("m") {
                let mut m = Map::new();
                for e in x.arr() {
                    m.set(e.arr().first()?.str()?, json_coup(e.arr().get(1)?)?);
                }
                Value::Map(m)
            } else if let Some(x) = n("o") {
                Value::Obj(O(x as u32))
            } else if let Some(x) = n("r") {
                Value::Rune(crate::game::R(x as u32))
            } else if let Some(x) = n("i") {
                Value::Item(crate::game::ItemId(x as u32))
            } else {
                let x = n("b")?;
                Value::Loc(if x < 0 { Loc::Base } else { Loc::Bf(x as usize) })
            }
        }
        Json::Float(_) => return None,
    })
}

/// Partie enregistrée avant le 2026-12-22 : son journal ne dit pas ce que l'IA a rendu au mulligan.
pub(super) fn sans_mulligan(a: &mut Box<dyn Agent>) -> bool {
    a.as_any().and_then(|x| x.downcast_mut::<ScriptAI>()).is_some_and(|s| s.ancien())
}

impl ScriptAI {
    fn ancien(&self) -> bool {
        self.regles < 1 && !self.script.is_empty() && !self.script.iter().any(|e| e.arr().first().and_then(|x| x.str()) == Some("m"))
    }

    /// L'IA vient de suivre le coup enregistré `a` : sa mémoire devient celle qu'elle avait dans la partie d'origine
    /// (`m` ; absente des parties enregistrées avant le 2026-12-21 : ses générateurs restent où ils sont).
    fn souvenir(&mut self, g: &mut Game, d: &Decision, a: &Value, m: Option<&Json>) {
        if let Some(c) = joueur_appris(&mut self.ag) {
            if let Some(e) = m.and_then(|m| m.arr().first()).and_then(|x| x.str()).and_then(|x| x.parse().ok()) {
                c.base.alea = Alea::reprend(e);
            }
            return;
        }
        let Some(s) = chercheur(&mut self.ag) else { return };
        s.suivre(g, d, a);
        let Some(Json::Arr(m)) = m else { return };
        let k = |i: usize| m.get(i).and_then(|x| x.int()).unwrap_or(0).max(0) as u64;
        s.rng.avancer(k(0));
        s.wrng.avancer(k(1));
        if let Some(suite) = m.get(2).and_then(|x| x.arr().iter().map(json_coup).collect::<Option<Vec<_>>>()) {
            s.tplan = Some(((g.turn_no, d.player), suite));
        }
    }

    pub(super) fn e(&self, typ: &str, kind: &str, n: usize) -> Res<Option<Json>> {
        let i = AILOG.with(|l| l.borrow().len());
        if i >= self.script.len() {
            return Ok(None);
        }
        let e = &self.script[i];
        let ea = e.arr();
        let ok = ea.len() >= 4 && ea[0].str() == Some(typ) && ea[2].str() == Some(kind) && ea[3].int() == Some(n as i64);
        if !ok {
            let mut want: Vec<Json> = ea.iter().take(1).cloned().collect();
            want.extend(ea.iter().skip(2).take(2).cloned());
            return raise(format!(
                "AIDesync: coup {i} de l'IA : attendu {}, vu {}",
                py_repr_json(&Json::Arr(want)),
                py_repr_json(&Json::Arr(vec![typ.into(), kind.into(), n.into()]))
            ));
        }
        Ok(Some(e.clone()))
    }
}

impl ScriptAI {
    /// ligne du journal attendue maintenant, None au-delà du script
    fn suivant(&self) -> Option<&Json> {
        self.script.get(AILOG.with(|l| l.borrow().len()))
    }

    /// Partie d'avant le 2026-12-30 : l'IA voyait plus de coups (cibles du mauvais camp) ; d'avant les règles 2 : moins (`sans_accelerate_cachee`).
    /// Quand le nombre de coups enregistré ne se retrouve qu'avec l'ancienne liste, c'est elle que l'indice enregistré désigne.
    fn coups_d_avant(&self, g: &mut Game, d: &Decision) -> Res<Option<Vec<Value>>> {
        if self.regles >= 2 {
            return Ok(None);
        }
        let n = self.suivant().and_then(|e| e.arr().get(3)).and_then(|x| x.int());
        if n.is_none() {
            return Ok(None);
        }
        let sans = |o: &[Value]| sans_accelerate_cachee(o).into_iter().map(|i| o[i].clone()).collect::<Vec<_>>();
        let o = sans(d.options.as_deref().unwrap_or(&[]));
        // Heedless Resurrection en main change aussi le nombre de coups : la vieille liste pourrait tomber juste par hasard
        let heedless = g.p[d.player].hand.iter().any(|&c| g.cname(c) == "Heedless Resurrection");
        if Some(o.len() as i64) == n || self.regles >= 1 || heedless {
            return Ok(Some(o)); // un autre nombre de coups : `e` arrête le rejeu
        }
        g.larges = true;
        let o = match d.kind {
            "main" => g.options_main(d.player),
            "focus" => g.options_focus(d.player),
            _ => g.options_priority(d.player),
        };
        g.larges = false;
        Ok(Some(sans(&o?)))
    }

    /// Promising Future d'avant les règles 2 : l'indice enregistré désigne une façon de jouer sans coût additionnel ; une seule, et la question
    /// n'était pas posée.
    fn promising_d_avant(&self, options: &[Value]) -> Option<usize> {
        let e = self.suivant()?.arr();
        let a = sans_couts_en_plus(options);
        if e.get(2).and_then(|x| x.str()) != Some("promising_play") {
            let i = *a.first().filter(|_| a.len() == 1)?;
            PAS_NOTEE.with(|x| x.set(true));
            return Some(i);
        }
        if e.get(3)?.int()? != a.len() as i64 {
            return None;
        }
        Some(a[dec(&e[1], &a.iter().map(|&i| options[i].clone()).collect::<Vec<_>>())?])
    }
}

impl Agent for ScriptAI {
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        let avant = self.coups_d_avant(g, d)?;
        let opts = avant.as_ref().or(d.options.as_ref()).unwrap();
        match self.e("d", d.kind, opts.len())? {
            None => self.ag.decide(g, d),
            Some(e) => {
                let i = AILOG.with(|l| l.borrow().len());
                if self.capture.contains(&i) && !CAUGHT.with(|c| c.borrow().contains_key(&i)) {
                    let n = (g.counters.obj.load(std::sync::atomic::Ordering::Relaxed), g.counters.item.load(std::sync::atomic::Ordering::Relaxed));
                    let c = g.clone_game();
                    CAUGHT.with(|m| m.borrow_mut().insert(i, (c, n, d.clone())));
                }
                match py_index(&e.arr()[1], opts.len()) {
                    Ok(i) => {
                        self.souvenir(g, d, &opts[i], e.arr().get(4));
                        Ok(opts[i].clone())
                    }
                    Err(x) => raise(x),
                }
            }
        }
    }
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        // Viktor, Lillia : leur jeton allait toujours à la base, sans question
        if self.regles < 1 && kind == "token_location" && self.suivant().is_some_and(|e| e.arr().get(2).and_then(|x| x.str()) != Some(kind)) {
            return Ok(0);
        }
        if self.regles < 2 && kind == "promising_play" && self.suivant().is_some() {
            return match self.promising_d_avant(options) {
                Some(i) => Ok(i),
                None => raise("AIDesync: Promising Future ne propose plus les mêmes façons de jouer".to_string()),
            };
        }
        let e = self.e("a", kind, options.len())?;
        let r = e.and_then(|e| dec(&e.arr()[1], options));
        match r {
            Some(i) => Ok(i),
            None => self.ag.choose(g, pid, kind, options, ctx),
        }
    }
    /// Mulligan enregistré ; partie plus ancienne : celui que l'IA avait alors, avant `mull2` et `mull3`.
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        if self.ancien() {
            if let Some(s) = chercheur(&mut self.ag) {
                let cfg = s.cfg.clone();
                let c = std::sync::Arc::make_mut(&mut s.cfg);
                c.set("mull2", crate::ai::CfgV::Num(0.0));
                c.set("mull3", crate::ai::CfgV::Num(0.0));
                let r = s.mulligan(g, pid);
                s.cfg = cfg;
                return r;
            }
            return self.ag.mulligan(g, pid);
        }
        let hand = g.p[pid].hand.clone();
        // L'IA commence : son mulligan est refait après la réponse du joueur (`run` reprend l'étape), donc noté deux fois.
        // Journal coupé entre les deux : la première ligne vaut pour la seconde.
        let deja = || self.script.iter().rev().find(|e| e.arr().first().and_then(|x| x.str()) == Some("m")).cloned();
        match self.e("m", "mulligan", hand.len())?.or_else(deja) {
            None => self.ag.mulligan(g, pid),
            Some(e) => {
                let mut r = vec![];
                for i in e.arr()[1].arr() {
                    match py_index(i, hand.len()) {
                        Ok(j) => r.push(hand[j]),
                        Err(x) => return raise(x),
                    }
                }
                Ok(r)
            }
        }
    }
    fn start(&mut self, g: &mut Game) {
        self.ag.start(g)
    }
    fn every_choice(&self) -> bool {
        self.ag.every_choice()
    }
    /// Sans cela, une IA qui tient Star-Crossed voyait moins de coups au rejeu que dans la partie : « Revoir » s'arrêtait là (2026-12-29).
    fn wide_choice(&self, card: &str) -> bool {
        self.ag.wide_choice(card)
    }
    /// Partie enregistrée avant le 2026-12-30 : son journal n'a pas de `damage_pick`, le rejeu garde l'ancienne répartition.
    fn assigns(&self) -> bool {
        let i = AILOG.with(|l| l.borrow().len());
        match self.script.get(i) {
            Some(e) if self.regles < 1 => e.arr().get(2).and_then(|x| x.str()) == Some("damage_pick"),
            _ => self.ag.assigns(),
        }
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
    fn as_any(&mut self) -> Option<&mut dyn std::any::Any> {
        Some(self)
    }
}

/// `_dec(e, options)` : indice de l'option, None = `_BAD` (l'IA décide elle-même).
pub(super) fn dec(e: &Json, options: &[Value]) -> Option<usize> {
    let a = e.arr();
    match a.first().and_then(|x| x.str()) {
        Some("i") => {
            let i = a[1].int()?;
            if i >= 0 && (i as usize) < options.len() {
                Some(i as usize)
            } else if i < 0 && ((-i) as usize) <= options.len() {
                Some((options.len() as i64 + i) as usize)
            } else {
                None
            }
        }
        Some("v") => {
            let v = json_value(&a[1]);
            options.iter().position(|o| *o == v)
        }
        _ => None,
    }
}

pub(super) fn json_value(j: &Json) -> Value {
    match j {
        Json::Null => Value::None,
        Json::Bool(b) => Value::Bool(*b),
        Json::Int(n) => Value::Int(*n),
        Json::Float(f) => Value::Float(*f),
        Json::Str(s) => Value::from(s.as_str()),
        Json::Arr(v) => Value::List(v.iter().map(json_value).collect()),
        Json::Obj(v) => {
            let mut m = Map::new();
            for (k, x) in v {
                m.set(k, json_value(x));
            }
            Value::Map(m)
        }
    }
}

/// `repr()` Python d'une valeur JSON (messages d'erreur, `str(x)`).
pub fn py_repr_json(j: &Json) -> String {
    match j {
        Json::Null => "None".into(),
        Json::Bool(b) => if *b { "True" } else { "False" }.into(),
        Json::Int(n) => n.to_string(),
        Json::Float(f) => crate::json::py_float(*f).replace("Infinity", "inf").replace("NaN", "nan"),
        Json::Str(s) => py_quote(s),
        Json::Arr(v) => format!("[{}]", v.iter().map(py_repr_json).collect::<Vec<_>>().join(", ")),
        Json::Obj(v) => {
            format!("{{{}}}", v.iter().map(|(k, x)| format!("{}: {}", py_quote(k), py_repr_json(x))).collect::<Vec<_>>().join(", "))
        }
    }
}

/// `str(x)` Python d'une valeur JSON.
pub fn py_str_json(j: &Json) -> String {
    match j {
        Json::Str(s) => s.clone(),
        j => py_repr_json(j),
    }
}

pub(super) fn py_quote(s: &str) -> String {
    let q = if s.contains('\'') && !s.contains('"') { '"' } else { '\'' };
    let mut out = String::new();
    out.push(q);
    for c in s.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if c == q => {
                out.push('\\');
                out.push(c)
            }
            c => out.push(c),
        }
    }
    out.push(q);
    out
}
