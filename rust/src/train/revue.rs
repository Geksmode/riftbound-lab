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
/// dans `n` mondes NEUFS et suivies `SUIVI` tours après la réponse adverse. Rend `{n, meme, moi, ia}` (`meme` : rien ne bat ta suite).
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
            let bil = bilans(w, &d, &[ia.clone(), mienne.clone()], n, base(k, graine * 2 + 1), SUIVI, &pioches)?;
            let mut pas = |s: &[Value]| Json::Arr(s.iter().enumerate().map(|(i, a)| option_json(w.g(), a, i, me)).collect());
            let (pm, pi) = (pas(&mienne), pas(&ia));
            let (mut jm, mut ji) = (bilan_json(&bil[1], &bil[0], n), bilan_json(&bil[0], &bil[0], n));
            jm.set("pas", pm);
            ji.set("pas", pi);
            Ok(jo! { "n" => n, "meme" => mieux == 0, "essais" => seqs.len(), "moi" => jm, "ia" => ji }.dumps(false))
        })
    })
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

/// Joue chaque suite dans les mêmes `n` mondes tirés de `base` ; la partie de `w` est à la décision `d`.
fn bilans(w: &mut St, d: &Decision, seqs: &[Vec<Value>], n: usize, base: i128, tours: usize, pioches: &[O]) -> Result<Vec<Bilan>, String> {
    let me = ME();
    let g = deep(w.g());
    let c = w.coach.as_mut().ok_or("conseil indisponible")?;
    c.tplan = None;
    c.prepare_reaction(&g, d);
    let regles = Regles { principale: d.kind == "main", tours, pioches };
    let mut r = PyRandom::new(base);
    let mondes: Vec<i128> = (0..n).map(|_| r.getrandbits(30) as i128).collect();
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
                        Moment::Coup(pid, a) if pid != me => {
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
