//! Revue de partie : `replay_judge`, ce que donnent deux coups d'une de tes décisions, et pourquoi (2026-12-28).
//!
//! Le conseil (`replay_hint`) classe les coups ; ici, les coups demandés sont rejoués dans les MÊMES mondes neufs (cartes non vues
//! mélangées, `SearchAgent::juger`) : fin du tour, puis réponse cherchée de l'adversaire. Ce qui est rendu est compté sur ces
//! rejeux, rien n'est déduit : chance de gagner, points, battlefields, unités, Might, mains, coups de l'adversaire. Les écarts sont
//! appariés monde par monde, avec leur erreur type. La partie rejouée n'est pas touchée, la vraie main adverse n'est jamais lue.
#[allow(unused_imports)]
use super::*;
use crate::ai::{etalonner, Moment, PENTE_JUGE};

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

/// Résultats d'un coup, un élément par monde.
#[derive(Default)]
struct Bilan {
    p: Vec<f64>,
    fin: Vec<[f64; NC]>,
    rep: Vec<[f64; NC]>,
    gagne: usize,
    perdu: usize,
    /// texte des coups de la suite (premier monde où elle est jouée en entier, sinon la plus longue)
    suite: Vec<String>,
    /// coup adverse → nombre de mondes où il est joué ; mondes où l'adversaire finit son tour sans rien jouer
    adv: BTreeMap<String, usize>,
    rien: usize,
}

/// `replay_judge(k, [i, …], n, graine)` : les coups d'indices donnés (options de ta décision de l'image k), jugés dans `n` mondes
/// neufs communs, tirés de `graine` : même graine, mêmes chiffres. Le premier coup sert de référence aux écarts (`d`).
pub(super) fn replay_judge(k: &Json, is: &Json, n: &Json, graine: &Json) -> Result<String, String> {
    let k = jint(k)? as usize;
    let n = if n.is_null() { 12 } else { jint(n)?.clamp(2, 200) as usize };
    let graine = if graine.is_null() { 0 } else { jint(graine)? };
    let is: Vec<usize> = is.arr().iter().map(|i| jint(i).map(|i| i as usize)).collect::<Result<_, _>>()?;
    with_w(|w| {
        let sv = w.rp.as_ref().ok_or("KeyError: 'rp'")?.svs.get(&k).cloned().flatten();
        let Some(sv) = sv else { return Ok("null".into()) };
        // suites du conseil déjà demandé ; sans lui, on le demande une fois
        if sv.d.as_ref().is_some_and(|d| d.kind == "main") && !w.rp.as_ref().unwrap().suites.contains_key(&k) {
            drop(replay_hint_w(w, k, 1)?);
        }
        let suites = w.rp.as_ref().unwrap().suites.get(&k).cloned().unwrap_or_default();
        let cur = save(w);
        restore(w, &sv);
        PENDING.with(|p| *p.borrow_mut() = None);
        let r = juger_w(w, &is, n, k as i128 * 1_000_003 + graine as i128 * 7_919 + 17, &suites);
        let pend = PENDING.with(|p| p.borrow_mut().take());
        restore(w, &cur);
        match pend {
            Some(Interrupt::Err(e)) => Err(e),
            Some(Interrupt::Need(_)) => Err("NeedChoice: ".into()),
            None => r,
        }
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

fn juger_w(w: &mut St, is: &[usize], n: usize, base: i128, suites: &[(f64, Vec<Value>)]) -> Result<String, String> {
    let me = ME();
    let Some(d) = w.d.clone() else { return Ok("null".into()) };
    let opts = d.options.clone().unwrap_or_default();
    if d.player != me || is.is_empty() || is.iter().any(|&i| i >= opts.len()) {
        return Ok("null".into());
    }
    let principale = d.kind == "main";
    let g = deep(w.g());
    let c = w.coach.as_mut().ok_or("conseil indisponible")?;
    c.tplan = None;
    c.prepare_reaction(&g, &d);
    let mut r = PyRandom::new(base);
    let mondes: Vec<i128> = (0..n).map(|_| r.getrandbits(30) as i128).collect();
    let mut bil: Vec<Bilan> = vec![];
    for &i in is {
        let seq = if principale { suite_de(&opts[i], suites) } else { vec![opts[i].clone()] };
        let mut b = Bilan::default();
        for &m in &mondes {
            let mut mienne: Vec<String> = vec![];
            let mut siens: BTreeSet<String> = BTreeSet::new();
            let mut etats: Vec<[f64; NC]> = vec![];
            let mut fini = None;
            let p = c
                .juger(&g, me, principale, &seq, m, &mut |g, quoi| {
                    match quoi {
                        Moment::Coup(pid, a) if pid == me && etats.is_empty() => mienne.push(describe(g, a, me, None)),
                        Moment::Coup(pid, a) if pid != me => {
                            siens.insert(describe(g, a, pid, None));
                        }
                        Moment::Coup(..) => {}
                        Moment::FinTour | Moment::Reponse => {
                            etats.push(criteres(g, me)?);
                            fini = g.winner;
                        }
                    }
                    Ok(())
                })
                .map_err(|_| "GameOver".to_string())?;
            b.p.push(etalonner(p, PENTE_JUGE));
            b.fin.push(etats[0]);
            b.rep.push(etats[1]);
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
    let col = |v: &[[f64; NC]], j: usize| v.iter().map(|x| x[j]).collect::<Vec<f64>>();
    let duo = |v: &[f64]| {
        let (m, e) = moy(v);
        Json::Arr(vec![arr(m), arr(e)])
    };
    let diff = |a: &[f64], b: &[f64]| duo(&a.iter().zip(b).map(|(x, y)| x - y).collect::<Vec<f64>>());
    let mut out = vec![];
    for (b, &i) in bil.iter().zip(is) {
        // coups adverses les plus fréquents, vus dans un quart des mondes au moins
        let mut adv: Vec<(&String, &usize)> = b.adv.iter().filter(|(_, &k)| k * 4 >= n).collect();
        adv.sort_by(|x, y| y.1.cmp(x.1).then(x.0.cmp(y.0)));
        out.push(jo! {
            "i" => i, "p" => duo(&b.p), "gagne" => b.gagne, "perdu" => b.perdu,
            "suite" => Json::Arr(b.suite.iter().map(|s| s.as_str().into()).collect()),
            "adv" => Json::Arr(adv.into_iter().take(3).map(|(s, &k)| Json::Arr(vec![s.as_str().into(), k.into()])).collect()),
            "rien" => b.rien,
            "fin" => Json::Arr((0..NC).map(|j| arr(moy(&col(&b.fin, j)).0)).collect()),
            "rep" => Json::Arr((0..NC).map(|j| arr(moy(&col(&b.rep, j)).0)).collect()),
            // écart avec le premier coup demandé, monde par monde : [moyenne, erreur type]
            "d" => jo! {
                "p" => diff(&b.p, &bil[0].p),
                "fin" => Json::Arr((0..NC).map(|j| diff(&col(&b.fin, j), &col(&bil[0].fin, j))).collect()),
                "rep" => Json::Arr((0..NC).map(|j| diff(&col(&b.rep, j), &col(&bil[0].rep, j))).collect()),
            },
        });
    }
    // à qui était le tour : la « réponse » est celle du joueur suivant
    Ok(jo! { "n" => n, "main" => principale, "tour" => g.tp == me, "c" => Json::Arr(out) }.dumps(false))
}
