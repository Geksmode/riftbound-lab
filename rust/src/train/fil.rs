//! Ce qui a suivi chacun de mes coups pendant un tour de la partie rejouée (2026-12-31) : mes réactions, mes réponses, et ce que l'adversaire a
//! fait. La revue le redonne au juge (`juge::fidele`), pour que « ton tour » soit celui de la partie.
#[allow(unused_imports)]
use super::*;
use crate::juge::{Fait, Fenetre, Segment};

/// Mes décisions gardées, coups repris (« Reprendre ») exclus : (image, rang dans `moves`, longueur du journal de l'IA, un coup ?).
fn gardees(rp: &Rp) -> Vec<(usize, usize, usize, bool)> {
    let mut out: Vec<(usize, usize, usize, bool)> = vec![];
    for (mi, m) in rp.game.g("moves").arr().iter().enumerate() {
        match m.arr().first().and_then(|x| x.str()) {
            Some("undo") => out.truncate(out.iter().rposition(|x| x.3).unwrap_or(0)),
            Some(t @ ("act" | "ans")) => out.extend(rp.points.iter().find(|p| p.1 == mi).map(|p| (p.0, mi, p.2, t == "act"))),
            _ => {}
        }
    }
    out
}

/// Un `Segment` par coup « main » de mon tour qui commence à l'image `k` ; `suite` : ces coups, [(image, coup)]. None : la suite n'est pas le
/// tour entier de la partie, ou la partie ne se rejoue pas. La table est rendue telle quelle, sauf la position (`a_l_image`).
pub(super) fn fil(w: &mut St, k: usize, suite: &[(usize, Value)]) -> Option<Vec<Segment>> {
    let journal = AILOG.with(|l| l.borrow().clone());
    let avant = (w.retry.clone(), w.ask_shown.clone(), w.last_ai.clone(), w.last_ai_info.clone(), w.seen_shown.clone(), w.journal_avant);
    let rp = w.rp.take()?; // empruntée : une `Save` copiée perd ses joueurs
    let r = derouler(w, &rp, k, suite, &journal);
    w.rp = Some(rp);
    PENDING.with(|p| *p.borrow_mut() = None);
    (w.retry, w.ask_shown, w.last_ai, w.last_ai_info, w.seen_shown, w.journal_avant) = avant;
    AILOG.with(|l| *l.borrow_mut() = journal);
    r
}

fn derouler(w: &mut St, rp: &Rp, k: usize, suite: &[(usize, Value)], journal: &[Json]) -> Option<Vec<Segment>> {
    let me = ME();
    let (gardees, moves, regles) = (gardees(rp), rp.game.g("moves").arr(), regles_de(&rp.game));
    let mut q = gardees.iter().position(|x| x.0 == k && x.3)?;
    let mut segs: Vec<Segment> = vec![];
    let mut tour = None;
    loop {
        // chaque coup repart de sa propre position : un coup repris entre deux n'y laisse rien
        let &(image, mi, na, _) = gardees.get(q)?;
        let sv = rp.svs.get(&image)?.as_ref()?;
        restore(w, sv);
        AILOG.with(|l| *l.borrow_mut() = journal[..na].to_vec());
        let d = sv.d.as_ref()?;
        let o = d.options.as_ref()?;
        let a = o.get(rang_dans(regles, &sans_accelerate_cachee(o), moves[mi].arr().get(1)?.int()?) as usize)?.clone();
        let fin = *tour.get_or_insert(sv.g.turn_no);
        if d.kind == "main" {
            if *suite.get(segs.len())? != (image, a.clone()) {
                return None;
            }
            segs.push(Segment::default());
        }
        let s = segs.last_mut()?;
        if d.kind != "main" {
            s.moi.push(Fait::Reaction(Fenetre::decision(&sv.g, d.kind), a.clone()));
        }
        q += 1;
        let mut op = Op::Act(a);
        loop {
            // la décision que l'IA va prendre, et la partie à ce moment
            let ia = w.d.clone().filter(|d| matches!(op, Op::Tick) && d.player != me).map(|d| (Fenetre::decision(w.g(), d.kind), d));
            run(w, op).ok()?;
            while let Some((o, need)) = w.retry.clone() {
                if peut_etre_neuve(regles, &need.kind) {
                    return None;
                }
                let x = moves[gardees.get(q).filter(|x| !x.3 && need.pid == me)?.1].arr().get(1)?.clone();
                q += 1;
                let v = need.options.get(py_index(&x, need.options.len()).ok()?)?.clone();
                s.moi.push(Fait::Reponse(Fenetre::question(&need.ag, &need.kind), v));
                human_of(&mut w.g().agents.0[me])?.answers.push(x);
                run(w, o).ok()?;
            }
            // une question pendant l'opération la fait reprendre au début : seules comptent les lignes de la dernière reprise
            for e in AILOG.with(|l| l.borrow()[w.journal_avant..].to_vec()) {
                let e = e.arr();
                match e[0].str()? {
                    "d" => {
                        let (ici, d) = ia.as_ref()?;
                        s.lui.push(Fait::Reaction(ici.clone(), d.options.as_ref()?.get(e[1].int()? as usize)?.clone()));
                    }
                    _ => s.lui.push(Fait::Rang(e[2].str()?.to_string(), e[1].arr().get(1)?.int()? as usize, e[3].int()? as usize)),
                }
            }
            if w.g().winner.is_some() || w.d.as_ref().is_some_and(|d| d.kind == "main") && w.g().turn_no != fin {
                return (segs.len() == suite.len()).then_some(segs);
            }
            if w.d.as_ref().is_some_and(|d| d.player == me) {
                break; // comme la table (`view`) : la main est rendue, même s'il n'y a qu'un coup possible
            }
            op = Op::Tick;
        }
    }
}
