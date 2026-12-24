//! Ce que `banc_deck` (BO1) et `banc_bo3` partagent : listes, adversaires, joueurs. Rangé sous `src/bin/` et pas dans
//! `outils` pour ne pas changer la version du moteur (`build.rs` ignore `bin/`).
use riftbound::game::{Agent, Decision, Game, Res, O};
use riftbound::outils::exp_search::{agents, Setup};
use riftbound::outils::valeur::Glouton;
use riftbound::plans::NoPlan;
use riftbound::train::{deck_arg, default_decks, tload, validate, TDeck};
use riftbound::value::{Map, Value};
use std::sync::Arc;

/// Adversaire qui refuse de rejouer Dancing Grenade.
#[derive(Clone)]
struct Refus(Box<dyn Agent>);

impl Agent for Refus {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        if kind == "may" && matches!(ctx.g("reason"), Value::Str(s) if &*s == "dancing_grenade") {
            return Ok(options.iter().position(|o| !o.truthy()).unwrap());
        }
        self.0.choose(g, pid, kind, options, ctx)
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        self.0.mulligan(g, pid)
    }
    fn start(&mut self, g: &mut Game) {
        self.0.start(g)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        self.0.decide(g, d)
    }
    fn every_choice(&self) -> bool {
        self.0.every_choice()
    }
    fn wide_choice(&self, card: &str) -> bool {
        self.0.wide_choice(card)
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

/// Listes à mesurer (tableau JSON, format de `check_decks`) : (clé, deck). Une liste illégale arrête l'outil.
pub fn lire_decks(chemin: &str) -> Vec<(String, TDeck)> {
    let texte = std::fs::read_to_string(chemin).expect("fichier illisible");
    let j = riftbound::json::parse(&texte).expect("JSON illisible");
    j.arr()
        .iter()
        .map(|d| {
            let k = d.g("key").str().expect("key").to_string();
            let e = validate(d);
            assert!(e.is_empty(), "{k} : {}", e.join(" | "));
            (k, deck_arg(d, riftbound::train::g2).expect("deck"))
        })
        .collect()
}

/// Decks par défaut des légendes dont le nom commence par chacun des `noms` (séparés par « ; »).
pub fn adversaires(noms: &str) -> Vec<(String, TDeck)> {
    let dd = default_decks();
    noms.split(';')
        .map(|v| {
            let l = dd.keys().find(|l| l.starts_with(v)).unwrap_or_else(|| panic!("légende inconnue : {v}"));
            (v.to_string(), tload(&dd[l]))
        })
        .collect()
}

/// Les deux joueurs d'une partie : « g:1 » = glouton, sinon une version d'`exp_search`. `RB_REFUS=1` : l'adversaire
/// refuse de rejouer Dancing Grenade.
pub fn joueurs(graine: i64, decks: [TDeck; 2], premier: usize, versions: [&str; 2]) -> Vec<Box<dyn Agent>> {
    let s = Setup { decks, plans: [Arc::new(NoPlan), Arc::new(NoPlan)], first: premier };
    let mut ag: Vec<Box<dyn Agent>> = (0..2)
        .map(|i| match versions[i].strip_prefix("g:") {
            Some(m) => Box::new(Glouton::new(graine as i128 * 2 + i as i128, m, 0.0)) as Box<dyn Agent>,
            None => Box::new(agents(graine, &s, versions[i], versions[i]).swap_remove(i)),
        })
        .collect();
    if std::env::var("RB_REFUS").is_ok_and(|x| x == "1") {
        let a = ag.pop().unwrap();
        ag.push(Box::new(Refus(a)));
    }
    ag
}
