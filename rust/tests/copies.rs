//! Copies de partie et fiches de cartes (2026-12-30) : une copie partage ses objets avec l'original jusqu'à la première écriture, et
//! chaque objet porte la fiche de son nom.
use std::sync::Arc;

use riftbound::ai::PolicyAgent;
use riftbound::cards::{crochet, fiche, impl_of, registry, HOOK_FIELDS};
use riftbound::game::{Agent, Counters, Game};
use riftbound::outils::exp_search::setup;
use riftbound::spec::{spec, specs, ugear_spec};
use riftbound::value::Loc;

#[test]
fn ecrire_dans_une_copie_ne_change_pas_l_original() {
    let s = setup(71800000, "meta");
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(PolicyAgent::new()), Box::new(PolicyAgent::new())];
    let mut g = Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), 1, false, 8, Arc::new(Counters::default()));
    let o = g.new_obj("Pakaa Cub", 0, false);
    g.enter_board(o, 0, Loc::Base, true);
    let mut c = g.clone_game();
    c.o_mut(o).damage = 1;
    c.o_mut(o).name = "Defy".into();
    assert_eq!((g.o(o).damage, g.cname(o), g.spec(o).type_.as_str()), (0, "Pakaa Cub", "Unit"));
    assert_eq!((c.o(o).damage, c.cname(o), c.spec(o).type_.as_str()), (1, "Defy", "Spell"));
    g.o_mut(o).buff = 1;
    assert_eq!((g.o(o).buff, c.o(o).buff), (1, 0));
    // un nom copié change la fiche lue, pas le nom imprimé
    g.o_mut(o).copy = Some("Defy".to_string());
    assert_eq!((g.cname(o), g.spec(o).type_.as_str(), g.o(o).name.as_str()), ("Defy", "Spell", "Pakaa Cub"));
}

#[test]
fn chaque_fiche_dit_la_meme_chose_que_le_registre() {
    let r = registry();
    for n in specs().keys() {
        let f = fiche(n);
        assert!(std::ptr::eq(f.spec, spec(n)) && std::ptr::eq(f.ugear, ugear_spec(n)), "{n}");
        assert_eq!(f.im.map(|x| x as *const _), impl_of(n).map(|x| x as *const _), "{n}");
        assert_eq!(f.aura, r.aura.contains(n), "{n}");
        for h in HOOK_FIELDS.iter().chain(&["tie_recall_all", "might_watch"]) {
            assert_eq!(f.crochets & crochet(h) != 0, r.hook_names(h).is_some_and(|s| s.contains(n)), "{n} {h}");
        }
    }
    assert_eq!(crochet("inconnu"), 0);
}
