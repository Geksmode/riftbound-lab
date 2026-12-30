//! Revue de partie : `replay_judge`, ce que donnent deux coups d'une de tes décisions, et pourquoi (2026-12-28).
//!
//! Tout est fait par l'IA la plus haute de la table (`ai::Juge`, décision de l'utilisateur, 2026-12-29) : elle propose les coups
//! (`replay_ia`), puis les coups demandés sont rejoués dans les MÊMES mondes neufs (cartes non vues mélangées, `Juge::juger`) : fin du tour,
//! puis réponse de l'adversaire. Ce qui est rendu est compté sur ces
//! rejeux, rien n'est déduit : chance de gagner, points, battlefields, unités, Might, mains, coups de l'adversaire. Les écarts sont
//! appariés monde par monde, avec leur erreur type. La partie rejouée n'est pas touchée, la vraie main adverse n'est jamais lue.
//! `replay_turn` : la même chose pour un TOUR ENTIER, ta suite de coups contre celle de l'IA, suivies deux tours plus loin.
#[allow(unused_imports)]
use super::*;
use crate::ai::{etalonner, Inconnues, Juge, Moment, Regles, PENTE_JUGE};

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
    /// au début du tour adverse, puis après sa réponse, nombre de mondes : par battlefield, où je le tiens et où il le tient ; par camp et nom
    /// d'unité du début du tour (`du_debut`), où l'une d'elles au moins n'est plus sur le plateau
    tenus: [BTreeMap<usize, [usize; 2]>; 2],
    partis: [Vec<usize>; 2],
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
fn a_l_image(w: &mut St, k: usize, f: impl FnOnce(&mut St) -> Result<String, String>) -> Result<String, String> {
    let Some(sv) = w.rp.as_ref().ok_or("KeyError: 'rp'")?.svs.get(&k).cloned().flatten() else { return Ok("null".into()) };
    let cur = save(w);
    restore(w, &sv);
    PENDING.with(|p| *p.borrow_mut() = None);
    let r = f(w);
    let pend = PENDING.with(|p| p.borrow_mut().take());
    restore(w, &cur);
    match pend {
        Some(Interrupt::Err(e)) => Err(e),
        Some(Interrupt::Need(_)) => Err("NeedChoice: ".into()),
        None => r,
    }
}

/// `replay_ia(k, n)` : `{i: [coup de l'IA la plus haute, puis ses autres préférés]}`, `n` au plus, indices des options de ta décision de
/// l'image k. `null` : pas une décision à toi.
pub(super) fn replay_ia(k: &Json, n: &Json) -> Result<String, String> {
    let (k, n) = (jint(k)? as usize, jint(n)?.clamp(1, 20) as usize);
    with_w(|w| {
        a_l_image(w, k, |w| {
            let Some(d) = w.d.clone().filter(|d| d.player == ME() && d.options.as_ref().is_some_and(|o| !o.is_empty())) else { return Ok("null".into()) };
            let l = Juge::default().choix_ia(&deep(w.g()), &d, mondes(base(k, 0), 1)[0], n).map_err(|_| "GameOver".to_string())?;
            Ok(jo! { "i" => Json::Arr(l.into_iter().map(Json::from).collect()) }.dumps(false))
        })
    })
}

/// `replay_judge(k, [i, …], n, graine)` : les coups d'indices donnés (options de ta décision de l'image k), jugés dans `n` mondes
/// neufs communs, tirés de `graine` : même graine, mêmes chiffres. Le premier coup sert de référence aux écarts (`d`).
pub(super) fn replay_judge(k: &Json, is: &Json, n: &Json, graine: &Json) -> Result<String, String> {
    let k = jint(k)? as usize;
    let n = if n.is_null() { 12 } else { jint(n)?.clamp(2, 200) as usize };
    let graine = if graine.is_null() { 0 } else { jint(graine)? };
    let is: Vec<usize> = is.arr().iter().map(|i| jint(i).map(|i| i as usize)).collect::<Result<_, _>>()?;
    with_w(|w| {
        a_l_image(w, k, |w| {
            let Some(d) = w.d.clone() else { return Ok("null".into()) };
            let opts = d.options.clone().unwrap_or_default();
            if d.player != ME() || is.is_empty() || is.iter().any(|&i| i >= opts.len()) {
                return Ok("null".into());
            }
            let principale = d.kind == "main";
            let seqs: Vec<Vec<Value>> = is.iter().map(|&i| vec![opts[i].clone()]).collect();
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
fn parer(w: &mut St, seq: &[Value], base: i128, pioches: &[O], inc: &Inconnues) -> Result<Json, String> {
    let me = ME();
    let g = deep(w.g());
    let c = Juge::default();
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
        for (nom, x) in c.apres_avec(&fin, me).map_err(err)? {
            if !x.coups.is_empty() {
                let t = x.coups.iter().find(|t| t.contains(&nom)).cloned().unwrap_or_default();
                note((nom, true), et(x.sans) - et(x.avec), t);
            }
        }
        let p = et(c.chance_apres(fin, me).map_err(err)?);
        p0 += p / N_PARADE as f64;
        for (nom, x) in coups {
            let b = p - et(c.chance_apres(x.fin, me).map_err(err)?);
            note((nom, false), b, x.texte);
        }
    }
    // baisse moyenne ; à son tour, il faut aussi qu'elle dépasse 2 erreurs types (deux tours joués diffèrent par plus que cette carte)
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

/// Mondes de la première passe (classement des autres lignes), autres lignes essayées, tours suivis après la réponse.
const N_CHOIX: usize = 12;
const LIGNES: usize = 4;
const SUIVI: usize = 2;

/// `replay_turn(k, [[image, i], …], n, graine)` : ton tour entier. `k` : image de ta première décision du tour ; la liste : tes
/// coups « main » du tour, dans l'ordre (coups repris exclus). La ligne de l'IA est le tour que l'IA la plus haute jouerait depuis son début
/// (`Juge::tour_ia`), qu'elle batte la tienne ou non ; les deux sont jouées dans `n` mondes NEUFS et suivies `SUIVI` tours après la réponse
/// adverse, avec mes vraies pioches des deux côtés : l'IA choisit sa ligne sans connaître celles des tours suivants, mais la suite ne se
/// joue jamais avec une carte que je n'ai pas eue. Rend `{n, meme, moi, ia, autres}` (`meme` : elle joue la même suite que toi).
pub(super) fn replay_turn(k: &Json, coups: &Json, n: &Json, graine: &Json) -> Result<String, String> {
    let k = jint(k)? as usize;
    let n = jint(n)?.clamp(2, 200) as usize;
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
        a_l_image(w, k, |w| {
            let Some(d) = w.d.clone().filter(|d| d.kind == "main" && d.player == me) else { return Ok("null".into()) };
            let deck = w.g().p[me].deck.clone();
            let pioches: Vec<O> = deck.iter().copied().take(deck.len().saturating_sub(fin.unwrap_or(deck.len()))).collect();
            let (juge, g) = (Juge::default(), deep(w.g()));
            let w0 = mondes(base(k, graine * 2), 1)[0];
            let fini = |_| "GameOver".to_string();
            let ia = juge.tour_ia(&g, me, &pioches, w0).map_err(fini)?;
            let meme = ia == mienne;
            let mut seqs = juge.tours_proches(&g, me, &pioches, w0, &[&ia[0], &mienne[0]], LIGNES).map_err(fini)?;
            seqs.dedup();
            let choix = bilans(w, &d, &seqs, N_CHOIX, base(k, graine * 2), 0, &pioches)?;
            let m = |b: &Bilan| moy(&b.p).0;
            let bil = bilans(w, &d, &[ia.clone(), mienne.clone()], n, base(k, graine * 2 + 1), SUIVI, &deck)?;
            let montre = typique(&bil[1], &bil[0], n);
            let monde = mondes(base(k, graine * 2 + 1), n)[montre];
            let (fm, fi) = (film(w, &mienne, monde, SUIVI, &deck)?, film(w, &ia, monde, SUIVI, &deck)?);
            // les autres suites essayées, de la meilleure à la moins bonne (première passe : `N_CHOIX` mondes)
            let mut autres: Vec<usize> = (0..seqs.len()).collect();
            autres.sort_by(|&a, &b| m(&choix[b]).total_cmp(&m(&choix[a])).then(a.cmp(&b)));
            autres.truncate(3);
            // jouer autour : les mêmes mondes pour toutes les suites
            let inc = Inconnues::de(w.g(), me);
            let bp = base(k, graine * 2 + 1) + 5;
            let (am, ai) = (parer(w, &mienne, bp, &pioches, &inc)?, if meme { Json::Null } else { parer(w, &ia, bp, &pioches, &inc)? });
            let mut l = vec![];
            for i in autres {
                let suite = Json::Arr(choix[i].suite.iter().map(|s| s.as_str().into()).collect());
                l.push(Json::Arr(vec![suite, arr(m(&choix[i])), parer(w, &seqs[i], bp, &pioches, &inc)?]));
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
            if !meme {
                let mieux = |f: fn(&f64, &f64) -> bool| bil[1].p.iter().zip(&bil[0].p).filter(|(a, b)| f(a, b)).count();
                jm.set("mieux", Json::Arr(vec![mieux(|a, b| a > b).into(), mieux(|a, b| a == b).into()]));
                jm.set("change", change(&g, me, &bil[1], &bil[0], n));
                if let Some(e) = signale(&bil[1], &bil[0]) {
                    jm.set("cout", coup_qui_coute(w, &mienne, &ia, e, w0, base(k, graine * 2 + 1), &pioches, &deck)?);
                }
            }
            jm.set("film", fm);
            ji.set("film", fi);
            jm.set("autour", am);
            ji.set("autour", ai);
            Ok(jo! { "n" => n, "meme" => meme, "essais" => seqs.len() + 2, "autres" => Json::Arr(autres), "adv" => adv, "moi" => jm, "ia" => ji }.dumps(false))
        })
    })
}

/// « Le coup qui coûte » : mondes où les débuts de mon tour sont comparés, puis mondes neufs où le coup trouvé est confirmé.
const N_REPERE: usize = 12;
const N_CONFIRME: usize = 48;

/// Ce que coûte un tour signalé par la page (`rvPese`), en chances : au moins 4 points et 2 erreurs types, et l'écart tient trois tours plus loin.
fn signale(moi: &Bilan, ia: &Bilan) -> Option<f64> {
    let ecart = |a: &[f64], b: &[f64]| moy(&b.iter().zip(a).map(|(x, y)| x - y).collect::<Vec<f64>>());
    let ((m, e), (ml, el)) = (ecart(&moi.p, &ia.p), ecart(&moi.loin, &ia.loin));
    (m >= CLE && m >= 2.0 * e && ml >= CLE / 2.0 && ml >= 2.0 * el).then_some(m)
}

/// Les mondes du repérage, puis ceux de la confirmation : jamais les mêmes, ni ceux du jugement, tirés de `base` (règle 2 : graines neuves).
pub fn mondes_du_coup(base: i128) -> [Vec<i128>; 2] {
    [mondes(base + 11, N_REPERE), mondes(base + 13, N_CONFIRME)]
}

/// [A moins le meilleur de B et C, erreur type] : pour chacun, la chance dans chaque monde et le nombre de mondes où un coup de la suite est sauté.
/// None : écart sous 4 points, sous 2 erreurs types ou sous la moitié de `ecart`, ou coups sautés dans plus d'un monde sur dix.
pub fn cout_confirme(a: (&[f64], usize), b: (&[f64], usize), c: (&[f64], usize), ecart: f64) -> Option<(f64, f64)> {
    let x = if moy(b.0).0 > moy(c.0).0 { b.0 } else { c.0 };
    let (m, e) = moy(&a.0.iter().zip(x).map(|(a, x)| a - x).collect::<Vec<f64>>());
    let muet = m < CLE || m < 2.0 * e || m < ecart / 2.0 || [a.1, b.1, c.1].iter().any(|s| s * 10 > a.0.len());
    (!muet).then_some((m, e))
}

/// Le coup de mon tour qui perd le plus, pour un tour signalé (`ecart` : ce qu'il coûte). Les débuts de mon tour, finis par le réseau dans
/// `N_REPERE` mondes, montrent le rang où la chance baisse le plus ; puis, dans `N_CONFIRME` mondes neufs, on compare le début suivi du coup de
/// l'IA la plus haute à cet endroit (A), le début suivi du mien (B), tous deux finis par le réseau, et mon vrai tour (C). Rend {i : rang du coup
/// dans ma suite, moi et ia : les deux textes, d : [A moins le meilleur de B et C, erreur type]}. `null`, donc rien à dire : même coup, écart sous
/// 4 points, sous 2 erreurs types ou sous la moitié de `ecart`, ou un coup devenu impossible dans plus d'un monde sur dix.
/// Contrôle et durée : `docs/wiki/pages/revue.md`.
fn coup_qui_coute(w: &mut St, mienne: &[Value], ia: &[Value], ecart: f64, w0: i128, base: i128, pioches: &[O], deck: &[O]) -> Result<Json, String> {
    let (me, g, juge) = (ME(), deep(w.g()), Juge::default());
    let regles = Regles { principale: true, tours: 0, pioches: deck };
    let err = |_| "GameOver".to_string();
    // la chance dans chaque monde, le nombre de mondes où un coup de la suite est sauté, le texte de son dernier coup
    let jouer = |seq: &[Value], mondes: &[i128]| -> Result<(Vec<f64>, usize, String), String> {
        let (mut p, mut sautes, mut texte) = (vec![], 0, String::new());
        for &m in mondes {
            let mut n = 0;
            let vu = &mut |g: &mut Game, quoi: Moment| {
                if let Moment::Coup(_, a) = quoi {
                    n += seq.iter().any(|x| std::ptr::eq(x, a)) as usize;
                    if texte.is_empty() && seq.last().is_some_and(|x| std::ptr::eq(x, a)) {
                        texte = decrire(g, a, me, None);
                    }
                }
                Ok(())
            };
            p.push(etalonner(juge.juger(&g, me, regles, seq, m, vu).map_err(err)?.0, PENTE_JUGE));
            sautes += (n < seq.len()) as usize;
        }
        Ok((p, sautes, texte))
    };
    let [reperes, neufs] = mondes_du_coup(base);
    let debuts = (0..=mienne.len()).map(|j| Ok(moy(&jouer(&mienne[..j], &reperes)?.0).0)).collect::<Result<Vec<f64>, String>>()?;
    let baisse = |j: usize| debuts[j] - debuts[j + 1];
    let i = (1..mienne.len()).fold(0, |i, j| if baisse(j) > baisse(i) { j } else { i });
    // l'IA a joué le même début dans son tour : son coup est déjà connu
    let coup = if ia.len() > i && ia[..i] == mienne[..i] { Some(ia[i].clone()) } else { juge.coup_apres(&g, me, pioches, &mienne[..i], w0).map_err(err)? };
    let Some(coup) = coup.filter(|a| *a != mienne[i]) else { return Ok(Json::Null) };
    let avec = |a: &Value| jouer(&[&mienne[..i], std::slice::from_ref(a)].concat(), &neufs);
    let (a, c) = (avec(&coup)?, jouer(mienne, &neufs)?);
    let b = if i + 1 == mienne.len() { c.clone() } else { avec(&mienne[i])? };
    let Some((m, e)) = cout_confirme((&a.0, a.1), (&b.0, b.1), (&c.0, c.1), ecart) else { return Ok(Json::Null) };
    Ok(jo! { "i" => i, "moi" => b.2, "ia" => a.2, "d" => Json::Arr(vec![arr(m), arr(e)]) })
}

/// La carte cachée ([Hidden], 811) que ce coup joue, et son battlefield.
fn sortie_de_cache(g: &Game, a: &Value) -> Option<(O, usize)> {
    let l = a.list();
    if l[0].str() != "play" || l[2].str() != "facedown" {
        return None;
    }
    let uid = l[1].int() as u32;
    g.bfs.iter().enumerate().find_map(|(b, x)| Some((*x.facedowns.iter().find(|&&c| g.o(c).uid == uid)?, b)))
}

/// Le texte d'un coup dans la revue : celui du journal, plus ce que `describe` ne dit pas : l'unité alliée qu'un sort déplace (Shuriken Flip),
/// et la carte jouée depuis sa face cachée. Une carte que l'adversaire cache n'est pas nommée, comme sur la table (421).
fn decrire(g: &mut Game, a: &Value, pid: usize, viewer: Option<usize>) -> String {
    let l = a.list();
    if l[0].str() == "hide" && pid != ME() {
        return opp_describe(g, a, pid);
    }
    let mut s = describe(g, a, pid, viewer);
    if let Some((c, b)) = sortie_de_cache(g, a) {
        let nom = tr("joue ", "plays ") + g.cname(c);
        let (lieu, cachee) = (tr("à ", "at ") + &g.bfs[b].name, tr("carte cachée", "hidden card"));
        let reste = s.strip_prefix(&nom).unwrap_or("").strip_prefix(" (").and_then(|x| x.strip_suffix(')')).unwrap_or("").to_string();
        // une unité dit déjà où elle arrive : le battlefield où elle était cachée
        let ou = if reste.split(", ").any(|x| x == lieu) { cachee } else { format!("{cachee} {lieu}") };
        s = if reste.is_empty() { format!("{nom} ({ou})") } else { format!("{nom} ({ou}, {reste})") };
    }
    if l[0].str() != "play" || l[3].map().g("mover").is_none() || l[3].map().g("dest").is_none() {
        return s;
    }
    let u = crate::replay::tname(g, &l[3].map().g("mover"), pid, viewer);
    let vers = match crate::replay::bf_of(&l[3].map().g("dest")) {
        Some(i) => tr("vers ", "to ") + &g.bfs[i].name,
        None => tr("vers la base", "to base"),
    };
    match s.rfind(&vers) {
        Some(i) => format!("{}{} {u} {}", &s[..i], tr("déplace", "moves"), &s[i..]),
        None => s,
    }
}

/// Les unités sur le plateau au début du tour, par camp (0 moi, 1 lui) et par nom.
fn du_debut(g: &Game, me: usize) -> BTreeMap<(usize, String), Vec<O>> {
    let mut m: BTreeMap<(usize, String), Vec<O>> = BTreeMap::new();
    for u in g.units(None, None) {
        m.entry(((g.o(u).ctrl != me) as usize, g.cname(u).to_string())).or_default().push(u);
    }
    m
}

/// « Ce que ça change » : ce qui est vrai avec une suite et pas avec l'autre dans plus de la moitié des `n` mondes, compté, jamais déduit :
/// [étape (0 début du tour adverse, 1 après la réponse), "b" il tient ce battlefield | "u" une de ses unités de ce nom n'est plus là, camp (0 moi, 1 lui),
/// nom, place du battlefield | unités de ce nom au début du tour, mondes avec ma suite, mondes avec celle de l'IA]. Un même fait n'est
/// donné qu'à la dernière étape où il passe ce seuil ; un battlefield, que pour le camp où l'écart est le plus grand.
fn change(g: &Game, me: usize, moi: &Bilan, ia: &Bilan, n: usize) -> Json {
    let mut out: Vec<(usize, Vec<Json>)> = vec![];
    let mut fait = |e: usize, sorte: &str, camp: usize, nom: &str, k: usize, (a, b): (usize, usize)| {
        out.push((a.abs_diff(b), vec![e.into(), sorte.into(), camp.into(), nom.into(), k.into(), a.into(), b.into()]));
    };
    let net = |(a, b): (usize, usize)| a.abs_diff(b) * 2 > n;
    let places: BTreeSet<usize> = moi.tenus.iter().chain(&ia.tenus).flat_map(|t| t.keys().copied()).collect();
    for z in places {
        let c = |e: usize, i: usize| (moi.tenus[e].get(&z).map_or(0, |t| t[i]), ia.tenus[e].get(&z).map_or(0, |t| t[i]));
        let ecart = |(a, b): (usize, usize)| a.abs_diff(b);
        let camp = |e: usize| (ecart(c(e, 1)) > ecart(c(e, 0))) as usize;
        if let Some(e) = [1, 0].into_iter().find(|&e| net(c(e, camp(e)))) {
            // un battlefield venu en route n'est pas dans la position du début du tour
            fait(e, "b", camp(e), g.bfs.get(z).map_or(crate::spec::BARON_PIT, |b| &b.name), z, c(e, camp(e)));
        }
    }
    for (x, ((camp, nom), l)) in du_debut(g, me).into_iter().enumerate() {
        let c = |e: usize| (moi.partis[e][x], ia.partis[e][x]);
        if let Some(e) = [1, 0].into_iter().find(|&e| net(c(e))) {
            fait(e, "u", camp, &nom, l.len(), c(e));
        }
    }
    out.sort_by_key(|x| std::cmp::Reverse(x.0));
    Json::Arr(out.into_iter().map(|x| Json::Arr(x.1)).collect())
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

/// La position en petit, pour le mini-plateau de la page : points, battlefields (contrôle, unités), bases, nombre de cartes en main.
/// Une unité : [uid, nom, camp, Might, épuisée]. Une carte cachée (`fd`) : [uid, nom, camp], « ? » pour une carte adverse (tirée au hasard).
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
        let fd = g.bfs[b].facedowns.iter().map(|&c| {
            let lui = g.o(c).owner != me;
            Json::Arr(vec![(g.o(c).uid as usize).into(), if lui { "?".into() } else { g.cname(c).into() }, (lui as usize).into()])
        });
        bfs.push(jo! { "c" => c.map_or(Json::Null, Json::Int), "u" => Json::Arr(u), "fd" => Json::Arr(fd.collect()) });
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
/// position. Mêmes tirages que dans le jugement. Pour mon tour (première étape), aussi, avant chaque coup : la position (`av`) et le coup
/// (`pas`), aussi nombreux que les textes (`coups`), et son rang dans `seq` (`no` ; -1 : ajouté par le réseau, la suite s'arrêtait avant la fin
/// du tour). `reac` : les réactions des deux joueurs, [rang du coup qui précède, 0 toi | 1 lui, texte].
fn film(w: &mut St, seq: &[Value], m: i128, tours: usize, pioches: &[O]) -> Result<Json, String> {
    let me = ME();
    let g = deep(w.g());
    let c = Juge::default();
    let (mut out, mut coups, mut reac): (Vec<Json>, Vec<Json>, Vec<Json>) = (vec![], vec![], vec![]);
    let (mut av, mut pas, mut no): (Vec<Json>, Vec<Json>, Vec<Json>) = (vec![], vec![], vec![]);
    c.juger(&g, me, Regles { principale: true, tours, pioches }, seq, m, &mut |g, quoi| {
        match quoi {
            Moment::Coup(pid, a) => {
                if out.is_empty() {
                    av.push(vignette(g, me)?);
                    pas.push(fleches(a));
                    no.push(Json::Int(seq.iter().position(|x| std::ptr::eq(x, a)).map_or(-1, |i| i as i64)));
                }
                coups.push(decrire(g, a, pid, Some(me)).into());
            }
            Moment::Reaction(pid, a) => {
                let texte = decrire(g, a, pid, Some(me));
                let mut r = vec![Json::Int(coups.len() as i64 - 1), ((pid != me) as usize).into(), texte.into()];
                r.extend(sortie_de_cache(g, a).map(|(c, _)| Json::from(g.o(c).uid as usize))); // la carte cachée retournée
                reac.push(Json::Arr(r));
            }
            Moment::FinTour | Moment::Reponse => {
                let mut v = vignette(g, me)?;
                v.set("coups", Json::Arr(std::mem::take(&mut coups)));
                v.set("reac", Json::Arr(std::mem::take(&mut reac)));
                if out.is_empty() {
                    v.set("av", Json::Arr(std::mem::take(&mut av)));
                    v.set("pas", Json::Arr(std::mem::take(&mut pas)));
                    v.set("no", Json::Arr(std::mem::take(&mut no)));
                }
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
    let c = Juge::default();
    let regles = Regles { principale: d.kind == "main", tours, pioches };
    let mondes = mondes(base, n);
    let debut: Vec<Vec<O>> = du_debut(&g, me).into_values().collect();
    let mut bil: Vec<Bilan> = vec![];
    for seq in seqs {
        let mut b = Bilan { etapes: vec![vec![]; 2 + tours], partis: [vec![0; debut.len()], vec![0; debut.len()]], ..Default::default() };
        for &m in &mondes {
            let mut mienne: Vec<String> = vec![];
            let mut siens: BTreeSet<String> = BTreeSet::new();
            let mut etats: Vec<[f64; NC]> = vec![];
            let mut fini = None;
            let (p, loin) = c
                .juger(&g, me, regles, seq, m, &mut |g, quoi| {
                    match quoi {
                        Moment::Coup(pid, a) if pid == me && etats.is_empty() => mienne.push(decrire(g, a, me, None)),
                        Moment::Coup(pid, a) if pid != me && etats.len() == 1 => {
                            siens.insert(if a.list()[0].str() == "hide" { opp_describe(g, a, pid) } else { describe(g, a, pid, None) });
                        }
                        Moment::Coup(..) | Moment::Reaction(..) => {}
                        Moment::FinTour | Moment::Reponse => {
                            if let (Some(t), Some(p)) = (b.tenus.get_mut(etats.len()), b.partis.get_mut(etats.len())) {
                                for (z, c) in g.bfs.iter().enumerate().filter_map(|(z, b)| Some((z, b.ctrl?))) {
                                    t.entry(z).or_default()[(c != me) as usize] += 1;
                                }
                                for (x, l) in p.iter_mut().zip(&debut) {
                                    *x += l.iter().any(|u| !g.board.contains(u)) as usize;
                                }
                            }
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
pub fn verite(n: usize, graine: i64, agent: &dyn Fn(i128) -> Box<dyn Agent>) -> Option<Vec<[f64; 2]>> {
    W.with(|w| {
        let w = &mut *w.borrow_mut();
        let rp = w.rp.as_ref()?;
        let (k, moi, ia, pioches) = rp.lignes.clone()?;
        let sv = rp.svs.get(&k).cloned().flatten()?;
        let cur = save(w);
        restore(w, &sv);
        let g = deep(w.g());
        let me = ME();
        let j = Juge::default();
        let (n0, i0) = get_counters();
        let mut out = vec![];
        for (i, m) in mondes(base(k, 500_000 + graine), n).into_iter().enumerate() {
            let mut v = [0.5; 2];
            for (s, seq) in [&moi, &ia].into_iter().enumerate() {
                set_counters(n0, i0);
                let r = Regles { principale: true, tours: 0, pioches: &pioches };
                let Ok(mut c) = j.apres_suite(&g, me, r, seq, m, &mut |_, _| Ok(())) else { continue };
                c.agents.0 = (0..2).map(|p| agent(m * 4 + 2 * i as i128 + p)).collect();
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
pub fn verite_carte(nom: &str, suite: usize, n: usize, graine: i64, agent: &dyn Fn(i128) -> Box<dyn Agent>) -> Option<Vec<[f64; 2]>> {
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
                c.agents.0 = (0..2).map(|p| agent(m * 4 + 2 * i as i128 + p)).collect();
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
