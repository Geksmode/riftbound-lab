//! Rejouer un tour tel qu'il a été joué (2026-12-31, demande de l'utilisateur : « il ne fait pas du tout le tour que je fais »).
//!
//! La suite jugée ne contenait que les coups « main » : le réseau choisissait à la place de l'humain ses réactions, ses cibles et ses runes. Ici,
//! chaque coup « main » porte ce qui l'a suivi dans la partie (`Segment`), et `Fidele` le rejoue. Une décision se reconnaît à sa fenêtre
//! (`Fenetre`) : sorte, carte à laquelle on répond, battlefield. Dans un monde où l'adversaire fait autre chose, la fenêtre n'a pas
//! d'équivalent dans la partie, ou le coup n'est plus permis : le réseau décide, comme avant.
use crate::autojeu::agent::Joueur;
use crate::game::{Agent, Decision, Game, Res};
use crate::value::{Map, Value};

/// Où une décision a été prise : sorte (« focus », « priority », ou celle d'une question), carte du dessus de la chaîne ou en cours de résolution
/// et son joueur, battlefield du showdown.
#[derive(Clone, Debug, PartialEq)]
pub struct Fenetre {
    sorte: String,
    carte: Option<(String, usize)>,
    lieu: Option<usize>,
}

impl Fenetre {
    fn de(g: &Game, sorte: &str, item: Option<crate::game::ItemId>) -> Fenetre {
        let carte = item.map(|i| (g.it(i).name.clone(), g.it(i).ctrl));
        Fenetre { sorte: sorte.to_string(), carte, lieu: g.sd.as_ref().map(|s| s.bf) }
    }
    pub fn decision(g: &Game, sorte: &str) -> Fenetre {
        Fenetre::de(g, sorte, g.chain.last().copied())
    }
    pub fn question(g: &Game, sorte: &str) -> Fenetre {
        Fenetre::de(g, sorte, g.resolving)
    }
}

/// Une décision de la partie, hors coups « main ».
#[derive(Clone, Debug)]
pub enum Fait {
    /// réaction, passer compris
    Reaction(Fenetre, Value),
    /// réponse à une question
    Reponse(Fenetre, Value),
    /// réponse de l'IA, comme son journal la garde : sorte, rang, nombre d'options. Pour le vrai monde seulement
    Rang(String, usize, usize),
}

/// Ce qui a suivi un coup « main », jusqu'au suivant : mes décisions, puis celles de l'adversaire, chacune dans l'ordre.
#[derive(Clone, Debug, Default)]
pub struct Segment {
    pub moi: Vec<Fait>,
    pub lui: Vec<Fait>,
}

/// Le réseau, qui refait d'abord ce que ce joueur a fait dans la partie.
#[derive(Clone)]
pub(super) struct Fidele {
    pub base: Joueur,
    pub faits: Vec<Fait>,
    /// l'humain voit tous les choix légaux (questions de paiement, dégâts…), tant qu'il lui reste une décision à refaire
    pub humain: bool,
    /// le vrai monde : ce qui a été joué est permis
    pub vrai: bool,
}

impl Agent for Fidele {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        let ici = Fenetre::question(g, kind);
        let k = self.faits.iter().position(|f| match f {
            Fait::Reponse(o, _) => *o == ici,
            Fait::Rang(s, _, n) => s == kind && *n == options.len(),
            Fait::Reaction(..) => false,
        });
        let i = k.and_then(|k| match self.faits.remove(k) {
            Fait::Rang(_, i, _) => Some(i),
            Fait::Reponse(_, v) => options.iter().position(|o| *o == v),
            Fait::Reaction(..) => None,
        });
        match i {
            Some(i) => Ok(i),
            None => self.base.choose(g, pid, kind, options, ctx),
        }
    }

    /// `g` ne tient pas cet agent pendant l'appel : les listes demandées ici sont celles de l'IA.
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        if self.faits.is_empty() {
            return self.base.decide(g, d);
        }
        if d.kind == "main" {
            self.faits.clear(); // la suite est finie : le réseau joue le reste du tour
        }
        let ici = Fenetre::decision(g, d.kind);
        if let Some(k) = self.faits.iter().position(|f| matches!(f, Fait::Reaction(o, _) if *o == ici)) {
            if let Fait::Reaction(_, a) = self.faits.remove(k) {
                if self.vrai || super::propose(g, d, &a)? {
                    return Ok(a);
                }
            }
        }
        if !self.humain {
            return self.base.decide(g, d);
        }
        let o = match d.kind {
            "main" => g.options_main(d.player)?,
            "focus" => g.options_focus(d.player)?,
            _ => g.options_priority(d.player)?,
        };
        self.base.decide(g, &Decision { kind: d.kind, player: d.player, options: Some(o) })
    }

    fn every_choice(&self) -> bool {
        self.humain && !self.faits.is_empty()
    }
    fn assigns(&self) -> bool {
        self.base.assigns()
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}
