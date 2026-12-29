//! Revue de partie : `replay_judge`, ce que donnent deux coups d'une de tes décisions, et pourquoi (2026-12-28).
//!
//! Le conseil (`replay_hint`) classe les coups ; ici, les coups demandés sont rejoués dans les MÊMES mondes neufs (cartes non vues
//! mélangées, `SearchAgent::juger`) : fin du tour, puis réponse cherchée de l'adversaire. Ce qui est rendu est compté sur ces
//! rejeux, rien n'est déduit : chance de gagner, points, battlefields, unités, Might, mains, coups de l'adversaire. Les écarts sont
//! appariés monde par monde, avec leur erreur type. La partie rejouée n'est pas touchée, la vraie main adverse n'est jamais lue.
//! `replay_turn` : la même chose pour un TOUR ENTIER, ta suite de coups contre celle de l'IA, suivies deux tours plus loin.
#[allow(unused_imports)]
use super::*;
use crate::ai::{etalonner, Inconnues, Moment, Regles, PENTE_JUGE};

/// Critères comptés, dans l'ordre des listes `fin` et `rep` : chacun pour toi puis pour l'adversaire.
/// points, battlefields contrôlés, unités, Might totale des unités, cartes en main
const NC: usize = 10;

fn criteres(g: &mut Game, me: usize) -> Res<[f64; NC]> {
    let mut f = [0.0; NC];
    for (i, pid) in [me, 1 - me].into_iter().enumerate() {
        f[i] = g.p[pid].points as f64;
        f[2 + i] = g.bfs.iter().filter(|b| b.ctrl == Some(pid)).count() as f64;
        for u in g.units(Some(pid), None) {
            f[4 + i] += 1.0;
            f[6 + i] += g.might(u)?.max(0) as f64;
        }
        f[8 + i] = g.p[pid].hand.len() as f64;
    }
    Ok(f)
}

/// Moyenne et erreur type.
fn moy(v: &[f64]) -> (f64, f64) {
    let n = v.len() as f64;
    let m = v.iter().sum::<f64>() / n;
    let e = if v.len() > 1 { (v.iter().map(|x| (x - m) * (x - m)).sum::<f64>() / (n - 1.0) / n).sqrt() } else { 0.0 };
    (m, e)
}

fn arr(x: f64) -> Json {
    Json::Float((x * 1000.0).round() / 1000.0)
}

/// Résultats d'une suite, un élément par monde.
#[derive(Default)]
struct Bilan {
    p: Vec<f64>,
    /// chance au dernier état suivi
    loin: Vec<f64>,
    /// critères par étape (fin du tour, réponse, puis les tours suivis), et par monde
    etapes: Vec<Vec<[f64; NC]>>,
    gagne: usize,
    perdu: usize,
    /// texte des coups de la suite (premier monde où elle est jouée en entier, sinon la plus longue)
    suite: Vec<String>,
    /// coup adverse → nombre de mondes où il est joué ; mondes où l'adversaire finit son tour sans rien jouer
    adv: BTreeMap<String, usize>,
    rien: usize,
}

/// Graine de base des mondes d'une image.
fn base(k: usize, graine: i64) -> i128 {
    k as i128 * 1_000_003 + graine as i128 * 7_919 + 17
}

/// Les `n` mondes tirés d'une base.
fn mondes(base: i128, n: usize) -> Vec<i128> {
    let mut r = PyRandom::new(base);
    (0..n).map(|_| r.getrandbits(30) as i128).collect()
}

/// Exécute `f` sur la partie remise à l'image k, puis rend la partie telle qu'elle était.
fn a_l_image(w: &mut St, k: usize, f: impl FnOnce(&mut St, &[(f64, Vec<Value>)]) -> Result<String, String>) -> Result<String, String> {
    let Some(sv) = w.rp.as_ref().ok_or("KeyError: 'rp'")?.svs.get(&k).cloned().flatten() else { return Ok("null".into()) };
    // suites du conseil déjà demandé ; sans lui, on le demande une fois
    if sv.d.as_ref().is_some_and(|d| d.kind == "main") && !w.rp.as_ref().unwrap().suites.contains_key(&k) {
        drop(replay_hint_w(w, k, 1)?);
    }
    let suites = w.rp.as_ref().unwrap().suites.get(&k).cloned().unwrap_or_default();
    let cur = save(w);
    restore(w, &sv);
    PENDING.with(|p| *p.borrow_mut() = None);
    let r = f(w, &suites);
    let pend = PENDING.with(|p| p.borrow_mut().take());
    restore(w, &cur);
    match pend {
        Some(Interrupt::Err(e)) => Err(e),
        Some(Interrupt::Need(_)) => Err("NeedChoice: ".into()),
        None => r,
    }
}

/// `replay_judge(k, [i, …], n, graine)` : les coups d'indices donnés (options de ta décision de l'image k), jugés dans `n` mondes
/// neufs communs, tirés de `graine` : même graine, mêmes chiffres. Le premier coup sert de référence aux écarts (`d`).
pub(super) fn replay_judge(k: &Json, is: &Json, n: &Json, graine: &Json) -> Result<String, String> {
    let k = jint(k)? as usize;
    let n = if n.is_null() { 12 } else { jint(n)?.clamp(2, 200) as usize };
    let graine = if graine.is_null() { 0 } else { jint(graine)? };
    let is: Vec<usize> = is.arr().iter().map(|i| jint(i).map(|i| i as usize)).collect::<Result<_, _>>()?;
    with_w(|w| {
        a_l_image(w, k, |w, suites| {
            let Some(d) = w.d.clone() else { return Ok("null".into()) };
            let opts = d.options.clone().unwrap_or_default();
            if d.player != ME() || is.is_empty() || is.iter().any(|&i| i >= opts.len()) {
                return Ok("null".into());
            }
            let principale = d.kind == "main";
            let seqs: Vec<Vec<Value>> = is.iter().map(|&i| if principale { suite_de(&opts[i], suites) } else { vec![opts[i].clone()] }).collect();
            let bil = bilans(w, &d, &seqs, n, base(k, graine), 0, &[])?;
            let c = is.iter().zip(&bil).map(|(&i, b)| {
                let mut o = bilan_json(b, &bil[0], n);
                o.set("i", i);
                o
            });
            // à qui était le tour : la « réponse » est celle du joueur suivant
            Ok(jo! { "n" => n, "main" => principale, "tour" => w.g().tp == ME(), "c" => Json::Arr(c.collect()) }.dumps(false))
        })
    })
}

/// Mondes tirés pour « jouer autour ».
const N_PARADE: usize = 6;
/// Baisse de mes chances à partir de laquelle une carte « casse » ma suite.
const CASSE: f64 = 0.10;

/// « Jouer autour » d'une suite (`ai::parade`). `p` : chance s'il ne réagit pas pendant mon tour ; `e` : en comptant ses réactions possibles (il
/// joue la pire de celles qu'il a) ; `passe` : probabilité qu'il ne tienne aucune carte qui casse la suite, pendant mon tour ou à son prochain
/// tour ; `c` : les cartes qui coûtent, la plus coûteuse en moyenne d'abord : [nom, probabilité qu'il l'ait, copies non vues, copies du deck,
/// baisse de mes chances, son coup, 0 pendant mon tour / 1 à son tour, casse].
fn parer(w: &mut St, d: &Decision, seq: &[Value], base: i128, pioches: &[O], inc: &Inconnues) -> Result<Json, String> {
    let me = ME();
    let g = deep(w.g());
    let c = w.coach.as_mut().ok_or("conseil indisponible")?;
    c.prepare_reaction(&g, d);
    let err = |_| "GameOver".to_string();
    let et = |x: f64| etalonner(x, PENTE_JUGE);
    let mut p0 = 0.0;
    // (nom, moment) → baisse par monde ; coup le plus coûteux et sa baisse
    let mut avec: BTreeMap<(String, bool), (Vec<f64>, String, f64)> = BTreeMap::new();
    for (i, m) in mondes(base, N_PARADE).into_iter().enumerate() {
        let (fin, coups) = c.parades(&g, me, pioches, seq, m).map_err(err)?;
        let mut note = |k: (String, bool), b: f64, t: String| {
            let e = avec.entry(k).or_insert((vec![0.0; N_PARADE], String::new(), f64::NEG_INFINITY));
            e.0[i] = b;
            if b > e.2 && !t.is_empty() {
                (e.1, e.2) = (t, b);
            }
        };
        for (nom, x) in c.apres_avec(&fin, me, m).map_err(err)? {
            if !x.coups.is_empty() {
                let t = x.coups.iter().find(|t| t.contains(&nom)).cloned().unwrap_or_default();
                note((nom, true), et(x.sans) - et(x.avec), t);
            }
        }
        let p = et(c.chance_apres(fin, me, m).map_err(err)?);
        p0 += p / N_PARADE as f64;
        for (nom, x) in coups {
            let b = p - et(c.chance_apres(x.fin, me, m).map_err(err)?);
            note((nom, false), b, x.texte);
        }
    }
    // baisse moyenne ; à son tour, il faut aussi qu'elle dépasse 2 erreurs types (deux tours cherchés diffèrent par plus que cette carte)
    let mut l: Vec<(String, bool, f64, String)> = vec![];
    for ((nom, apres), (v, t, _)) in avec {
        let (m, s) = moy(&v);
        if m > 0.0 && (!apres || m >= 2.0 * s) {
            l.push((nom, apres, m, t));
        }
    }
    l.sort_by(|a, b| b.2.total_cmp(&a.2).then((&a.0, a.1).cmp(&(&b.0, b.1))));
    // pendant mon tour, il joue la pire qu'il a : probabilité que ce soit la i-ième
    let pend: Vec<(&str, f64)> = l.iter().filter(|x| !x.1).map(|x| (x.0.as_str(), x.2)).collect();
    let noms: Vec<&str> = pend.iter().map(|x| x.0).collect();
    let e = p0 - (0..pend.len()).map(|i| (inc.sans(&noms[..i]) - inc.sans(&noms[..=i])) * pend[i].1).sum::<f64>();
    let cassent = |ap: bool| l.iter().filter(|x| x.1 == ap && x.2 >= CASSE).map(|x| x.0.as_str()).collect::<Vec<&str>>();
    let passe = inc.sans_tout(&cassent(false), &cassent(true));
    let proba = |n: &str, ap: bool| 1.0 - if ap { inc.sans_tout(&[], &[n]) } else { inc.sans(&[n]) };
    let mut cher: Vec<&(String, bool, f64, String)> = l.iter().filter(|x| x.2 >= CLE).collect();
    cher.sort_by(|a, b| (b.2 * proba(&b.0, b.1)).total_cmp(&(a.2 * proba(&a.0, a.1))).then(a.0.cmp(&b.0)));
    let cartes = cher.iter().take(6).map(|(n, ap, b, t)| {
        let (r, tot) = inc.cartes.get(n).copied().unwrap_or((0, 0));
        Json::Arr(vec![n.as_str().into(), arr(proba(n, *ap)), r.into(), tot.into(), arr(*b), t.as_str().into(), (*ap as usize).into(), ((*b >= CASSE) as usize).into()])
    });
    Ok(jo! { "p" => arr(p0), "e" => arr(e), "passe" => arr(passe), "c" => Json::Arr(cartes.collect()) })
}

/// Baisse minimale pour qu'une carte soit citée (comme `RV_CLE` dans la page).
const CLE: f64 = 0.04;

/// Suites complètes proposées par l'IA pour le tour qui commence, les plus souvent trouvées puis les mieux notées.
fn lignes_ia(suites: &[(f64, Vec<Value>)], max: usize) -> Vec<Vec<Value>> {
    let mut par: Vec<(&Vec<Value>, usize, f64)> = vec![];
    for (v, s) in suites {
        match par.iter_mut().find(|x| x.0 == s) {
            Some(x) => {
                x.1 += 1;
                x.2 = x.2.max(*v);
            }
            None => par.push((s, 1, *v)),
        }
    }
    par.sort_by(|a, b| b.2.partial_cmp(&a.2).unwrap_or(std::cmp::Ordering::Equal).then(b.1.cmp(&a.1)));
    par.truncate(max);
    par.into_iter().map(|x| x.0.clone()).collect()
}

/// Mondes de la première passe (choix de la ligne de l'IA), lignes comparées, tours suivis après la réponse.
const N_CHOIX: usize = 12;
const LIGNES: usize = 6;
const SUIVI: usize = 2;

/// `replay_turn(k, [[image, i], …], conseils, n, graine)` : ton tour entier. `k` : image de ta première décision du tour ; la liste : tes
/// coups « main » du tour, dans l'ordre (coups repris exclus). L'IA cherche `conseils` fois ses suites depuis le début du tour ; les
/// meilleures et la tienne sont jouées dans `N_CHOIX` mondes communs, la première devient sa ligne ; puis les deux sont rejouées
/// dans `n` mondes NEUFS et suivies `SUIVI` tours après la réponse adverse, avec mes vraies pioches des deux côtés : l'IA choisit sa ligne
/// sans connaître celles des tours suivants, mais la suite ne se joue jamais avec une carte que je n'ai pas eue. Rend `{n, meme, moi, ia}` (`meme` : rien ne bat ta suite).
pub(super) fn replay_turn(k: &Json, coups: &Json, conseils: &Json, n: &Json, graine: &Json) -> Result<String, String> {
    let k = jint(k)? as usize;
    let (conseils, n) = (jint(conseils)?.clamp(1, 20), jint(n)?.clamp(2, 200) as usize);
    let graine = if graine.is_null() { 0 } else { jint(graine)? };
    let coups: Vec<(usize, usize)> = coups.arr().iter().map(|c| Ok((jint(&c.arr()[0])? as usize, jint(&c.arr()[1])? as usize))).collect::<Result<_, String>>()?;
    with_w(|w| {
        let me = ME();
        let mut mienne: Vec<Value> = vec![];
        let mut fin: Option<usize> = None; // cartes restant dans mon deck à mon dernier coup du tour
        {
            let rp = w.rp.as_ref().ok_or("KeyError: 'rp'")?;
            for &(j, i) in &coups {
                let Some(Some(sv)) = rp.svs.get(&j) else { return Ok("null".into()) };
                let Some(d) = sv.d.as_ref().filter(|d| d.kind == "main" && d.player == me) else { return Ok("null".into()) };
                let Some(a) = d.options.as_ref().and_then(|o| o.get(i)) else { return Ok("null".into()) };
                mienne.push(a.clone());
                fin = Some(sv.g.p[me].deck.len());
            }
        }
        if mienne.is_empty() {
            return Ok("null".into());
        }
        for _ in 0..conseils {
            drop(replay_hint_w(w, k, 1)?);
        }
        a_l_image(w, k, |w, suites| {
            let Some(d) = w.d.clone().filter(|d| d.kind == "main" && d.player == me) else { return Ok("null".into()) };
            let deck = w.g().p[me].deck.clone();
            let pioches: Vec<O> = deck.iter().copied().take(deck.len().saturating_sub(fin.unwrap_or(deck.len()))).collect();
            let mut seqs = vec![mienne.clone()];
            seqs.extend(lignes_ia(suites, LIGNES).into_iter().filter(|s| *s != mienne));
            let choix = bilans(w, &d, &seqs, N_CHOIX, base(k, graine * 2), 0, &pioches)?;
            let m = |b: &Bilan| moy(&b.p).0;
            let mut mieux = 0;
            for (i, b) in choix.iter().enumerate() {
                if m(b) > m(&choix[mieux]) + 1e-9 {
                    mieux = i;
                }
            }
            let ia = seqs[mieux].clone();
            let bil = bilans(w, &d, &[ia.clone(), mienne.clone()], n, base(k, graine * 2 + 1), SUIVI, &deck)?;
            let montre = typique(&bil[1], &bil[0], n);
            let monde = mondes(base(k, graine * 2 + 1), n)[montre];
            let (fm, fi) = (film(w, &d, &mienne, monde, SUIVI, &deck)?, film(w, &d, &ia, monde, SUIVI, &deck)?);
            // les autres suites essayées, de la meilleure à la moins bonne (première passe : `N_CHOIX` mondes)
            let mut autres: Vec<usize> = (1..seqs.len()).filter(|&i| i != mieux).collect();
            autres.sort_by(|&a, &b| m(&choix[b]).total_cmp(&m(&choix[a])).then(a.cmp(&b)));
            autres.truncate(3);
            // jouer autour : les mêmes mondes pour toutes les suites
            let inc = Inconnues::de(w.g(), me);
            let bp = base(k, graine * 2 + 1) + 5;
            let (am, ai) = (parer(w, &d, &mienne, bp, &pioches, &inc)?, if mieux == 0 { Json::Null } else { parer(w, &d, &ia, bp, &pioches, &inc)? });
            let mut l = vec![];
            for i in autres {
                let suite = Json::Arr(choix[i].suite.iter().map(|s| s.as_str().into()).collect());
                l.push(Json::Arr(vec![suite, arr(m(&choix[i])), parer(w, &d, &seqs[i], bp, &pioches, &inc)?]));
            }
            let autres = l;
            let adv = jo! { "main" => inc.main, "vues" => inc.montree.is_some(), "cachees" => inc.cachees, "reste" => inc.total };
            if let Some(rp) = w.rp.as_mut() {
                rp.lignes = Some((k, mienne.clone(), ia.clone(), pioches.clone()));
            }
            // De quoi dessiner les flèches, sans texte : la position est celle du début du tour, où une carte ou un battlefield venus en route
            // (Baron Nashor) n'existent pas encore. Le texte de chaque coup, écrit au moment où il est joué, est dans `s`.
            let pas = |s: &[Value]| Json::Arr(s.iter().map(fleches).collect());
            let (pm, pi) = (pas(&mienne), pas(&ia));
            let (mut jm, mut ji) = (bilan_json(&bil[1], &bil[0], n), bilan_json(&bil[0], &bil[0], n));
            jm.set("pas", pm);
            ji.set("pas", pi);
            jm.set("film", fm);
            ji.set("film", fi);
            jm.set("autour", am);
            ji.set("autour", ai);
            Ok(jo! { "n" => n, "meme" => mieux == 0, "essais" => seqs.len(), "autres" => Json::Arr(autres), "adv" => adv, "moi" => jm, "ia" => ji }.dumps(false))
        })
    })
}

/// Un coup sans son texte : sorte, carte, unités déplacées, destination et cibles.
fn fleches(a: &Value) -> Json {
    let l = a.list();
    let k = l[0].str();
    let mut o = jo! { "k" => k, "src" => src(a), "us" => if k == "move" { val_json(&l[1]) } else { Json::Null } };
    if let Json::Obj(kv) = info(a, None) {
        for (kk, vv) in kv {
            o.set(&kk, vv);
        }
    }
    o
}

/// La suite jugée pour un premier coup : la plus souvent trouvée par les conseils, puis la mieux notée. Les mondes du juge sont
/// neufs : ce choix ne gonfle pas sa note.
fn suite_de(a: &Value, suites: &[(f64, Vec<Value>)]) -> Vec<Value> {
    let mut par: Vec<(&Vec<Value>, usize, f64)> = vec![];
    for (v, s) in suites.iter().filter(|(_, s)| s.first() == Some(a)) {
        match par.iter_mut().find(|x| x.0 == s) {
            Some(x) => {
                x.1 += 1;
                x.2 = x.2.max(*v);
            }
            None => par.push((s, 1, *v)),
        }
    }
    let mut best: Option<(&Vec<Value>, usize, f64)> = None;
    for x in par {
        if best.is_none_or(|b| (x.1, x.2) > (b.1, b.2)) {
            best = Some(x);
        }
    }
    best.map(|b| b.0.clone()).unwrap_or_else(|| vec![a.clone()])
}

/// La position en petit, pour le mini-plateau de la page : points, battlefields (contrôle, unités), bases, nombre de cartes en main.
/// Une unité : [uid, nom, camp, Might, épuisée].
fn vignette(g: &mut Game, me: usize) -> Res<Json> {
    let unites = |g: &mut Game, pid: usize, l: Loc| -> Res<Vec<Json>> {
        let mut out = vec![];
        for u in g.units(Some(pid), Some(l)) {
            let m = g.might(u)?;
            let o = g.o(u);
            out.push(Json::Arr(vec![(o.uid as usize).into(), g.cname(u).into(), ((pid != me) as usize).into(), Json::Int(m), Json::Int(o.exh as i64)]));
        }
        Ok(out)
    };
    let mut bfs = vec![];
    for b in 0..g.bfs.len() {
        let mut u = unites(g, me, Loc::Bf(b))?;
        u.extend(unites(g, 1 - me, Loc::Bf(b))?);
        let c = g.bfs[b].ctrl.map(|c| (c != me) as i64);
        bfs.push(jo! { "c" => c.map_or(Json::Null, Json::Int), "u" => Json::Arr(u) });
    }
    let base = vec![Json::Arr(unites(g, me, Loc::Base)?), Json::Arr(unites(g, 1 - me, Loc::Base)?)];
    Ok(jo! {
        "pts" => Json::Arr(vec![Json::Int(g.p[me].points), Json::Int(g.p[1 - me].points)]), "bfs" => Json::Arr(bfs), "base" => Json::Arr(base),
        "main" => Json::Arr(vec![g.p[me].hand.len().into(), g.p[1 - me].hand.len().into()]),
        "fin" => g.winner.map_or(Json::Null, |w| Json::Int((w != me as i64) as i64)),
    })
}

/// Poids des critères (points, battlefields, unités, Might, cartes) quand il faut les comparer, comme dans la page (`RV_POIDS`).
const POIDS: [f64; NC / 2] = [1.0, 1.0, 0.35, 0.15, 0.25];

/// Le monde à montrer : celui qui ressemble le plus à la moyenne, pour les deux suites et leur écart, à chaque étape. Un monde qui contredit le
/// sens d'un écart net (points, battlefields, unités au bout de la suite, chances) est écarté tant qu'un autre ne le fait pas : l'image ne doit
/// jamais dire l'inverse des chiffres.
fn typique(moi: &Bilan, ia: &Bilan, n: usize) -> usize {
    let mut cout = vec![0.0; n];
    let mut ajoute = |v: Vec<f64>, poids: f64| {
        let (m, _) = moy(&v);
        for (c, x) in cout.iter_mut().zip(v) {
            *c += poids * (x - m).abs();
        }
    };
    let mut nets: Vec<(Vec<f64>, f64)> = vec![];
    let ecart = |a: &[f64], b: &[f64]| a.iter().zip(b).map(|(x, y)| x - y).collect::<Vec<f64>>();
    for e in 0..moi.etapes.len() {
        for j in 0..NC {
            let col = |b: &Bilan| b.etapes[e].iter().map(|x| x[j]).collect::<Vec<f64>>();
            let (a, b, p) = (col(moi), col(ia), POIDS[j / 2]);
            let d = ecart(&a, &b);
            if e + 1 == moi.etapes.len() && j < 6 {
                nets.push((d.clone(), p));
            }
            ajoute(d, 2.0 * p);
            ajoute(a, 0.5 * p);
            ajoute(b, 0.5 * p);
        }
    }
    let dp = ecart(&moi.p, &ia.p);
    nets.push((dp.clone(), 2.0));
    ajoute(dp, 4.0);
    // l'avance en points, telle qu'on la lit sur les deux plateaux
    let avance = |b: &Bilan| b.etapes.last().unwrap().iter().map(|x| x[0] - x[1]).collect::<Vec<f64>>();
    nets.push((ecart(&avance(moi), &avance(ia)), 2.0));
    for (d, p) in nets {
        let (m, s) = moy(&d);
        if m.abs() < 0.25 && p < 2.0 || m.abs() < 2.0 * s || m == 0.0 {
            continue;
        }
        for (c, x) in cout.iter_mut().zip(d) {
            if x * m < 0.0 {
                *c += 100.0 * p;
            } else if x == 0.0 {
                *c += 3.0 * p;
            }
        }
    }
    (0..n).min_by(|&a, &b| cout[a].total_cmp(&cout[b]).then(a.cmp(&b))).unwrap_or(0)
}

/// Le monde `m` rejoué pour être montré : à chaque étape (fin du tour, réponse, tours suivis), les coups joués depuis la précédente et la
/// position. Mêmes tirages que dans le jugement.
fn film(w: &mut St, d: &Decision, seq: &[Value], m: i128, tours: usize, pioches: &[O]) -> Result<Json, String> {
    let me = ME();
    let g = deep(w.g());
    let c = w.coach.as_mut().ok_or("conseil indisponible")?;
    c.prepare_reaction(&g, d);
    let (mut out, mut coups): (Vec<Json>, Vec<Json>) = (vec![], vec![]);
    c.juger(&g, me, Regles { principale: true, tours, pioches }, seq, m, &mut |g, quoi| {
        match quoi {
            Moment::Coup(pid, a) => coups.push(describe(g, a, pid, None).into()),
            Moment::FinTour | Moment::Reponse => {
                let mut v = vignette(g, me)?;
                v.set("coups", Json::Arr(std::mem::take(&mut coups)));
                out.push(v);
            }
        }
        Ok(())
    })
    .map_err(|_| "GameOver".to_string())?;
    Ok(Json::Arr(out))
}

/// Joue chaque suite dans les mêmes `n` mondes tirés de `base` ; la partie de `w` est à la décision `d`.
fn bilans(w: &mut St, d: &Decision, seqs: &[Vec<Value>], n: usize, base: i128, tours: usize, pioches: &[O]) -> Result<Vec<Bilan>, String> {
    let me = ME();
    let g = deep(w.g());
    let c = w.coach.as_mut().ok_or("conseil indisponible")?;
    c.tplan = None;
    c.prepare_reaction(&g, d);
    let regles = Regles { principale: d.kind == "main", tours, pioches };
    let mondes = mondes(base, n);
    let mut bil: Vec<Bilan> = vec![];
    for seq in seqs {
        let mut b = Bilan { etapes: vec![vec![]; 2 + tours], ..Default::default() };
        for &m in &mondes {
            let mut mienne: Vec<String> = vec![];
            let mut siens: BTreeSet<String> = BTreeSet::new();
            let mut etats: Vec<[f64; NC]> = vec![];
            let mut fini = None;
            let (p, loin) = c
                .juger(&g, me, regles, seq, m, &mut |g, quoi| {
                    match quoi {
                        Moment::Coup(pid, a) if pid == me && etats.is_empty() => mienne.push(describe(g, a, me, None)),
                        Moment::Coup(pid, a) if pid != me && etats.len() == 1 => {
                            siens.insert(describe(g, a, pid, None));
                        }
                        Moment::Coup(..) => {}
                        Moment::FinTour | Moment::Reponse => {
                            etats.push(criteres(g, me)?);
                            if etats.len() <= 2 {
                                fini = g.winner;
                            }
                        }
                    }
                    Ok(())
                })
                .map_err(|_| "GameOver".to_string())?;
            b.p.push(etalonner(p, PENTE_JUGE));
            b.loin.push(etalonner(loin, PENTE_JUGE));
            for (e, x) in b.etapes.iter_mut().zip(etats) {
                e.push(x);
            }
            b.gagne += (fini == Some(me as i64)) as usize;
            b.perdu += (fini == Some(1 - me as i64)) as usize;
            if mienne.len() > b.suite.len() {
                b.suite = mienne;
            }
            b.rien += siens.is_empty() as usize;
            for x in siens {
                *b.adv.entry(x).or_default() += 1;
            }
        }
        bil.push(b);
    }
    Ok(bil)
}

/// Moyennes d'une suite, et ses écarts avec la suite `r` monde par monde : [moyenne, erreur type].
fn bilan_json(b: &Bilan, r: &Bilan, n: usize) -> Json {
    let col = |v: &[[f64; NC]], j: usize| v.iter().map(|x| x[j]).collect::<Vec<f64>>();
    let duo = |v: &[f64]| {
        let (m, e) = moy(v);
        Json::Arr(vec![arr(m), arr(e)])
    };
    let diff = |a: &[f64], b: &[f64]| duo(&a.iter().zip(b).map(|(x, y)| x - y).collect::<Vec<f64>>());
    let etape = |e: usize| Json::Arr((0..NC).map(|j| arr(moy(&col(&b.etapes[e], j)).0)).collect());
    let ecart = |e: usize| Json::Arr((0..NC).map(|j| diff(&col(&b.etapes[e], j), &col(&r.etapes[e], j))).collect());
    // coups adverses les plus fréquents, vus dans un quart des mondes au moins
    let mut adv: Vec<(&String, &usize)> = b.adv.iter().filter(|(_, &k)| k * 4 >= n).collect();
    adv.sort_by(|x, y| y.1.cmp(x.1).then(x.0.cmp(y.0)));
    let mut o = jo! {
        "p" => duo(&b.p), "gagne" => b.gagne, "perdu" => b.perdu,
        "suite" => Json::Arr(b.suite.iter().map(|s| s.as_str().into()).collect()),
        "adv" => Json::Arr(adv.into_iter().take(3).map(|(s, &k)| Json::Arr(vec![s.as_str().into(), k.into()])).collect()),
        "rien" => b.rien, "fin" => etape(0), "rep" => etape(1),
        "d" => jo! { "p" => diff(&b.p, &r.p), "fin" => ecart(0), "rep" => ecart(1) },
    };
    if b.etapes.len() > 2 {
        o.set("traj", Json::Arr((0..b.etapes.len()).map(etape).collect()));
        o.set("dtraj", Json::Arr((0..b.etapes.len()).map(ecart).collect()));
        o.set("loin", duo(&b.loin));
        o.set("dloin", diff(&b.loin, &r.loin));
    }
    o
}

// ------------------------------------------------------------------ banc d'essai de la revue (`outils::banc_revue`)
/// Le coup que `ag` jouerait à la décision en cours, comme indice d'option : un joueur simulé tient la place de l'humain.
pub fn coup_de(ag: &mut SearchAgent) -> Option<usize> {
    W.with(|w| {
        let w = &mut *w.borrow_mut();
        let d = w.d.clone()?;
        let (n0, i0) = get_counters();
        let mut g2 = deep(w.g());
        PENDING.with(|p| *p.borrow_mut() = None);
        let a = ag.decide(&mut g2, &d);
        set_counters(n0, i0);
        PENDING.with(|p| *p.borrow_mut() = None);
        let a = a.ok()?;
        d.options.as_ref()?.iter().position(|x| *x == a)
    })
}

/// La vérité sur le dernier tour jugé : depuis son début, ma suite et celle de l'IA sont jouées dans `n` mondes neufs (les mêmes pour les
/// deux, mêmes règles que le jugement), puis deux joueurs `agent` finissent la partie. Rend, par monde, [victoire avec ma suite, avec
/// celle de l'IA] (0,5 : partie sans fin).
pub fn verite(n: usize, graine: i64, agent: &dyn Fn(i128) -> SearchAgent) -> Option<Vec<[f64; 2]>> {
    W.with(|w| {
        let w = &mut *w.borrow_mut();
        let rp = w.rp.as_ref()?;
        let (k, moi, ia, pioches) = rp.lignes.clone()?;
        let sv = rp.svs.get(&k).cloned().flatten()?;
        let cur = save(w);
        restore(w, &sv);
        let g = deep(w.g());
        let me = ME();
        let c = w.coach.as_mut()?;
        c.tplan = None;
        c.prepare_reaction(&g, sv.d.as_ref()?);
        let (n0, i0) = get_counters();
        let mut out = vec![];
        for (i, m) in mondes(base(k, 500_000 + graine), n).into_iter().enumerate() {
            let mut v = [0.5; 2];
            for (s, seq) in [&moi, &ia].into_iter().enumerate() {
                set_counters(n0, i0);
                let r = Regles { principale: true, tours: 0, pioches: &pioches };
                let Ok(mut c) = c.apres_suite(&g, me, r, seq, m, &mut |_, _| Ok(())) else { continue };
                c.agents.0 = (0..2).map(|p| Box::new(agent(m * 4 + 2 * i as i128 + p)) as Box<dyn Agent>).collect();
                crate::outils::commun::partie::jouer(&mut c, 3000, |_, _| true, |_, _, _| {});
                v[s] = c.winner.map_or(0.5, |x| if x == me as i64 { 1.0 } else if x < 0 { 0.5 } else { 0.0 });
            }
            out.push(v);
        }
        set_counters(n0, i0);
        restore(w, &cur);
        Some(out)
    })
}

/// Cartes adverses non vues à l'image du dernier tour jugé.
pub fn noms_inconnus() -> Vec<String> {
    W.with(|w| {
        let w = w.borrow();
        let f = || w.rp.as_ref()?.svs.get(&w.rp.as_ref()?.lignes.as_ref()?.0)?.as_ref();
        f().map(|sv| Inconnues::de(&sv.g, ME()).cartes.into_keys().collect()).unwrap_or_default()
    })
}

/// Au dernier tour jugé, l'adversaire tenait-il vraiment `nom` (`apres` : en main, ou piochée au début de son tour) ?
pub fn tenait(nom: &str, apres: bool) -> Option<bool> {
    W.with(|w| {
        let w = w.borrow();
        let rp = w.rp.as_ref()?;
        let g = &rp.svs.get(&rp.lignes.as_ref()?.0)?.as_ref()?.g;
        let p = &g.p[1 - ME()];
        Some(p.hand.iter().chain(p.deck.first().filter(|_| apres)).any(|&o| g.cname(o) == nom))
    })
}

/// La vérité sur une carte à craindre : au dernier tour jugé, ma suite (0) ou celle de l'IA (1) est jouée dans `n` mondes neufs où
/// l'adversaire tient `nom`, puis dans les mêmes mondes où il ne la tient pas ; deux joueurs `agent` décident de tout le reste, réactions
/// comprises, jusqu'à la fin de la partie. Rend, par monde, [victoire avec la carte en face, sans].
pub fn verite_carte(nom: &str, suite: usize, n: usize, graine: i64, agent: &dyn Fn(i128) -> SearchAgent) -> Option<Vec<[f64; 2]>> {
    use crate::outils::commun::partie::{decider, jouer};
    W.with(|w| {
        let w = &mut *w.borrow_mut();
        let rp = w.rp.as_ref()?;
        let (k, moi, ia, pioches) = rp.lignes.clone()?;
        let seq = if suite == 0 { moi } else { ia };
        let g = deep(&rp.svs.get(&k)?.as_ref()?.g);
        let (me, tour) = (ME(), g.turn_no);
        let (n0, i0) = get_counters();
        let mut out = vec![];
        for (i, m) in mondes(base(k, 700_000 + graine), n).into_iter().enumerate() {
            let mut v = [0.5; 2];
            for (s, x) in v.iter_mut().enumerate() {
                set_counters(n0, i0);
                let mut c = crate::ai::monde_avec(&g, me, &pioches, m, nom, s == 0)?;
                c.agents.0 = (0..2).map(|p| Box::new(agent(m * 4 + 2 * i as i128 + p)) as Box<dyn Agent>).collect();
                let mut suite = seq.iter();
                c.apply(suite.next()?);
                while let Some(d) = c.advance(false) {
                    if d.kind == "main" && c.turn_no != tour {
                        break;
                    }
                    let a = if d.kind == "main" && d.player == me {
                        let o = d.options.as_ref()?;
                        suite.by_ref().find(|a| o.contains(a)).cloned().unwrap_or_else(|| Value::Tuple(vec!["end".into()]))
                    } else {
                        decider(&mut c, &d).ok()?
                    };
                    c.apply(&a);
                }
                jouer(&mut c, 3000, |_, _| true, |_, _, _| {});
                *x = c.winner.map_or(0.5, |z| if z == me as i64 { 1.0 } else if z < 0 { 0.5 } else { 0.0 });
            }
            out.push(v);
        }
        set_counters(n0, i0);
        Some(out)
    })
}
