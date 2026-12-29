//! Revue de partie : `replay_judge`, ce que donnent deux coups d'une de tes décisions, et pourquoi (2026-12-28).
//!
//! Le conseil (`replay_hint`) classe les coups ; ici, les coups demandés sont rejoués dans les MÊMES mondes neufs (cartes non vues
//! mélangées, `SearchAgent::juger`) : fin du tour, puis réponse cherchée de l'adversaire. Ce qui est rendu est compté sur ces
//! rejeux, rien n'est déduit : chance de gagner, points, battlefields, unités, Might, mains, coups de l'adversaire. Les écarts sont
//! appariés monde par monde, avec leur erreur type. La partie rejouée n'est pas touchée, la vraie main adverse n'est jamais lue.
//! `replay_turn` : la même chose pour un TOUR ENTIER, ta suite de coups contre celle de l'IA, suivies deux tours plus loin.
#[allow(unused_imports)]
use super::*;
use crate::ai::{etalonner, Moment, Regles, PENTE_JUGE};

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
            let autres: Vec<Json> = autres.iter().take(3).map(|&i| Json::Arr(vec![Json::Arr(choix[i].suite.iter().map(|s| s.as_str().into()).collect()), arr(m(&choix[i]))])).collect();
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
            Ok(jo! { "n" => n, "meme" => mieux == 0, "essais" => seqs.len(), "autres" => Json::Arr(autres), "moi" => jm, "ia" => ji }.dumps(false))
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
