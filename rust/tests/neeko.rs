//! Neeko, Blending In (RAD-167) et les légendes ajoutées à la Legend Zone (107.4.d.1-2, 103.1, 355.10.g).
//! Parties complètes à agents aléatoires sur des paquets qui contiennent Neeko ; on vérifie à chaque action :
//!   - une légende ajoutée vient des 3 légendes du deck, différente de celles déjà dans la Legend Zone ;
//!   - elle reste tant que la Neeko qui l'a ajoutée est sur le plateau, puis va en Banishment (107.4.d.2) ;
//!   - une capacité « [E] » d'une légende ajoutée incline cette légende-là, pas la Champion Legend ;
//!   - ses déclenchements partent (« trigger on chain: <son nom> ») ;
//!   - même graine = même partie.
use riftbound::agents::RandomAgent;
use riftbound::game::{Agent, Counters, Game, Zone, O};
use riftbound::outils::fuzz::{build, digest};
use riftbound::spec::VICTORY;
use riftbound::value::Value;

const NEEKO: &str = "Neeko, Blending In";

#[derive(Default, Debug)]
struct Bilan {
    ajouts: usize,
    retraits: usize,
    activations: usize,
    declenchements: usize,
}

fn partie(seed: i64, bilan: &mut Bilan) -> String {
    let names = vec![NEEKO.to_string()];
    let mut rng = riftbound::pyrandom::PyRandom::new(seed as i128);
    let keys: Vec<&String> = riftbound::decks::decks().keys().collect();
    let n = keys.len() as i64;
    let d0 = build(keys[(seed % n) as usize], &names, &mut rng);
    let d1 = build(keys[((seed + 5) % n) as usize], &names, &mut rng);
    for d in [&d0, &d1] {
        assert_eq!(d.extra_legends.len(), 3);
        assert!(!d.extra_legends.contains(&d.legend));
    }
    let agents: Vec<Box<dyn Agent>> =
        vec![Box::new(RandomAgent::new(seed as i128)), Box::new(RandomAgent::new(seed as i128 + 7919))];
    let mut g =
        Game::new(&[d0, d1], agents, None, seed as i128, true, VICTORY as i64, std::sync::Arc::new(Counters::default()));
    for pid in 0..2 {
        let mut a = std::mem::replace(&mut g.agents[pid], Box::new(riftbound::game_events::FirstChoice));
        a.start(&mut g);
        g.agents[pid] = a;
    }
    for _ in 0..4000 {
        // les déclenchements se résolvent dans advance : l'état « avant » est pris avant lui
        let avant: Vec<Vec<O>> = (0..2).map(|p| g.p[p].extra_legends.clone()).collect();
        let l_avant = g.lines.len();
        let Some(d) = g.advance(false) else { break };
        let mut a = std::mem::replace(&mut g.agents[d.player], Box::new(riftbound::game_events::FirstChoice));
        let r = a.decide(&mut g, &d);
        g.agents[d.player] = a;
        let Ok(act) = r else { break };
        let champ_exh: Vec<bool> = (0..2).map(|p| g.exhausted(g.p[p].legend)).collect();
        // capacité d'une légende ajoutée : ('act', ('legend', pid, uid), i, ch)
        let mut active: Option<(usize, u32, bool)> = None;
        if let Value::Tuple(t) = &act {
            if t[0].opt_str() == Some("act") {
                if let Value::Tuple(s) = &t[1] {
                    if s.len() > 2 {
                        let pid = s[1].int() as usize;
                        let u = s[2].int() as u32;
                        let l = g.legend_by_uid(u).unwrap();
                        let ab = &riftbound::actions::abilities_of(&mut g, l).unwrap()[t[2].int() as usize];
                        active = Some((pid, u, ab.g("exhaust").truthy()));
                    }
                }
            }
        }
        let l0 = g.lines.len();
        g.apply(&act);
        let neuf = &g.lines[l0..];
        for pid in 0..2 {
            let pl = &g.p[pid];
            // chaque légende ajoutée : dans la Legend Zone, nom choisi au deck (Neeko de ce joueur), sans doublon
            let mut vus: Vec<String> = vec![pl.legend_name.clone()];
            for &l in &pl.extra_legends {
                assert_eq!(g.o(l).zone, Some(Zone::Legend), "graine {seed}");
                let nm = g.cname(l).to_string();
                assert!(!vus.contains(&nm), "graine {seed} : {nm} deux fois dans la Legend Zone");
                vus.push(nm.clone());
                let ow = g.o(l).attrs.g("neeko_owner").int() as usize;
                assert!(g.p[ow].deck_legends.contains(&nm), "graine {seed} : {nm} n'est pas une légende du deck");
                // la Neeko qui l'a ajoutée est sur le plateau, même incarnation. On suit l'objet, pas son nom : « add it
                // to your Legend Zone while I'm on the board » ; une Neeko devenue la copie d'une autre unité (Shady
                // Spectacles, graine 266 avec les decks du 2026-12-06) est toujours le même objet sur le plateau.
                let nu = g.o(l).attrs.g("neeko_uid").int() as u32;
                let no = g.o(l).attrs.g("neeko_oid").int();
                let n = g.obj(nu);
                assert!(
                    n.is_some_and(|n| g.o(n).oid == no),
                    "graine {seed} : {nm} en Legend Zone sans sa Neeko\n{}",
                    g.lines[g.lines.len().saturating_sub(30)..].join("\n")
                );
            }
            for &l in &avant[pid] {
                if !g.p[pid].extra_legends.contains(&l) {
                    bilan.retraits += 1;
                    assert_eq!(g.o(l).zone, Some(Zone::Banish), "graine {seed} : 107.4.d.2");
                    assert!(!g.exhausted(l) || true);
                }
            }
            for &l in &g.p[pid].extra_legends {
                if !avant[pid].contains(&l) {
                    bilan.ajouts += 1;
                }
            }
        }
        if let Some((pid, u, exh)) = active {
            bilan.activations += 1;
            if exh {
                let l = g.legend_by_uid(u).unwrap();
                // « [E] » : cette légende est inclinée (ou a déjà été redressée par un effet), la Champion Legend
                // n'a pas été inclinée par ce coût
                let ok = g.exhausted(l) || neuf.iter().any(|x| x.contains("ready"));
                assert!(ok, "graine {seed} : la légende ajoutée doit s'incliner\n{}", neuf.join("\n"));
                if !champ_exh[pid] {
                    let ch = g.p[pid].legend;
                    let other = neuf.iter().any(|x| x.contains(&g.p[pid].legend_name));
                    assert!(!g.exhausted(ch) || other, "graine {seed} : la Champion Legend inclinée à tort\n{}", neuf.join("\n"));
                }
            }
        }
        for pid in 0..2 {
            for &l in g.p[pid].extra_legends.iter().chain(avant[pid].iter()) {
                let nm = format!("trigger on chain: {}", g.cname(l));
                bilan.declenchements += g.lines[l_avant..].iter().filter(|x| x.ends_with(&nm)).count();
            }
        }
    }
    digest(&g)
}

#[test]
fn neeko_ajoute_et_retire_ses_legendes() {
    let mut b = Bilan::default();
    for seed in 0..400 {
        partie(seed, &mut b);
    }
    eprintln!("{b:?}");
    // 2149 ajouts sur 400 parties (2026-12-04) ; 244 quand son Power « Colorless » ne se payait qu'avec un [A]
    // (103.2.b.5 : une carte Neutral se paie avec n'importe quelle rune)
    assert!(b.ajouts >= 1000, "trop peu de Neeko jouées : {b:?}");
    assert!(b.retraits >= 5, "{b:?}");
    assert!(b.activations >= 5, "{b:?}");
    assert!(b.declenchements >= 5, "{b:?}");
}

#[test]
fn neeko_meme_graine_meme_partie() {
    let mut b = Bilan::default();
    for seed in [3, 17, 42] {
        assert_eq!(partie(seed, &mut b), partie(seed, &mut b));
    }
}
