//! Anti-boucle de l'IA (`ai::SearchAgent::no_repeat`, 2026-11-29). Graine 920045, decks par défaut (Vi contre Ziggs),
//! IA de la table au niveau 8 d'alors (« niv8@h=2 », avec simulation) : avant la correction, le joueur 0 envoyait 658 fois Jhin, Murderous Artist sur Packed
//! Amphitheater au tour 9 (combo légal d'énergie avec Fiora, Worthy, jamais dépensée). Après : 9 fois.
use riftbound::game::Agent;
use riftbound::outils::exp_search::{agents, setup};
use riftbound::replay_rec::play_rec;

#[test]
fn pas_de_coup_repete_sans_fin() {
    let seed = 920045;
    let s = setup(seed, "defaut");
    let ag: Vec<Box<dyn Agent>> = agents(seed, &s, "niv8@h=2", "niv8@h=2").into_iter().map(|x| Box::new(x) as Box<dyn Agent>).collect();
    let g = play_rec([s.decks[0].list(), s.decks[1].list()], ag, seed, s.first);
    // nombre de lignes « déplace » par (tour, texte de la ligne)
    let mut n: std::collections::BTreeMap<(i64, String), usize> = Default::default();
    for f in &g.rec.as_ref().expect("partie enregistrée").frames {
        let t = f.g("st").g("t").int().unwrap();
        for e in f.g("ev").arr() {
            let tx = e.arr()[1].str().unwrap();
            if tx.contains(" déplace ") {
                *n.entry((t, tx.to_string())).or_default() += 1;
            }
        }
    }
    let ((t, tx), k) = n.iter().max_by_key(|(_, &k)| k).expect("aucun déplacement");
    assert!(*k <= 30, "tour {t} : « {tx} » joué {k} fois");
}

/// Agent enveloppé qui compte les décisions : une boucle devient un échec de test au lieu d'une partie sans fin.
struct Compteur {
    inner: Box<dyn Agent>,
    n: std::sync::Arc<std::sync::atomic::AtomicUsize>,
}
impl Agent for Compteur {
    fn choose(
        &mut self,
        g: &mut riftbound::game::Game,
        pid: usize,
        kind: &str,
        options: &[riftbound::value::Value],
        ctx: &riftbound::value::Map,
    ) -> riftbound::game::Res<usize> {
        self.inner.choose(g, pid, kind, options, ctx)
    }
    fn mulligan(&mut self, g: &mut riftbound::game::Game, pid: usize) -> riftbound::game::Res<Vec<riftbound::game::O>> {
        self.inner.mulligan(g, pid)
    }
    fn start(&mut self, g: &mut riftbound::game::Game) {
        self.inner.start(g)
    }
    fn decide(&mut self, g: &mut riftbound::game::Game, d: &riftbound::game::Decision) -> riftbound::game::Res<riftbound::value::Value> {
        let k = self.n.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        assert!(k < 3000, "plus de 3000 décisions au tour {} : boucle", g.turn_no);
        self.inner.decide(g, d)
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(Compteur { inner: self.inner.clone(), n: self.n.clone() })
    }
}

/// Graine 970085 (2026-11-30), niveau 8 contre `open=12` + `react_utile` : au tour 11, le joueur 1 déplaçait deux
/// unités à tour de rôle vers le même battlefield, sans fin (état strictement répété, énergie basse : l'anti-boucle
/// du 2026-11-29 ne s'activait pas). Le test séquentiel `sprt` est resté bloqué 2 h 30. Après : 158 décisions.
#[test]
fn pas_d_etat_repete_sans_fin() {
    partie_bornee(970085);
}

/// Graine 980078 (2026-12-01), mêmes versions : au tour 8, le niveau 8 (Vi) a Jhin, Murderous Artist et Fiora, Worthy.
/// Chaque simulation interne de la recherche refaisait l'attaque de Jhin jusqu'à sa limite de 600 coups : une seule
/// décision durait des minutes et `sprt` est resté bloqué une heure. Après (`ai::rollout_policy`, même déplacement
/// borné à 3 par tour simulé) : partie finie en moins d'une minute, 178 décisions.
#[test]
fn simulations_bornees_sur_un_deplacement_repete() {
    let t0 = std::time::Instant::now();
    partie_bornee(980078);
    assert!(t0.elapsed().as_secs() < 600, "partie trop longue : {} s", t0.elapsed().as_secs());
}

fn partie_bornee(seed: i64) {
    let s = setup(seed, "defaut");
    let n = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let a = "turn@n=6,turn_w=6,react_n=3,ambush=0.5,tie_react=1,open=12,react_utile=1";
    let ag: Vec<Box<dyn Agent>> = agents(seed, &s, "niv8@h=2", a)
        .into_iter()
        .map(|x| Box::new(Compteur { inner: Box::new(x), n: n.clone() }) as Box<dyn Agent>)
        .collect();
    let g = riftbound::outils::exp_search::play_out([s.decks[0].list(), s.decks[1].list()], ag, seed, s.first);
    assert!(g.winner.is_some(), "partie sans gagnant");
}
