//! Parties enregistrées avec des règles plus anciennes : tout ce qu'il faut pour les rejouer comme elles ont été jouées.
//!
//! Une partie se rejoue coup par coup sur le moteur du jour. Quand une correction change les questions posées ou les coups proposés, les vieilles
//! parties s'arrêteraient là. Jusqu'au 2026-12-30 chaque correction ajoutait son exception, reconnue à des indices, et essayée sur TOUTES les
//! parties. Depuis, chaque partie porte le numéro des règles du jour (`regles`) et une exception ne sert qu'à celles d'avant.
//!
//! **Correction qui empêche une partie enregistrée de se rejouer** : `REGLES` + 1, l'exception ici (ou dans `agents::ScriptAI` pour les coups de
//! l'IA) sous « `regles` < ce nombre », une ligne ci-dessous, une partie d'avant dans `rust/tests/data/`.
//!
//! | Règles | Depuis | Ce qui a changé |
//! |---|---|---|
//! | 0 | parties sans numéro, avant le soir du 2026-12-30 | mulligan de l'IA pas noté (avant le 22/12) ; réponse à une question née de la réflexion de l'IA (avant le 28/12) ; cibles interdites par le texte proposées, questions d'ordre et de lieu pas posées, dégâts de combat pas répartis par l'IA (avant le 30/12) |
//! | 1 | 2026-12-30 | premier numéro : aucune exception |
//! | 2 | 2026-12-31 | Traduits ici : [Accelerate] proposé depuis la face cachée (Rek'Sai, Breacher), coûts additionnels de Promising Future, jetons d'Arise! au choix, clés internes retirées des réponses (« paid = True »). **Pas traduits, le rejeu s'arrête** là où l'ancien moteur aurait donné autre chose (`Game::note_ecart`, dans la carte), ou quand la liste des coups n'est plus la même : capacité retirée de la chaîne sans cible (Bomb, Janna, Beast Below, Elnuk Herd), conquête de Forgotten Monument sans point, cible choisie plus tôt (Akshan, Mask Mother, Vanguard Helm, Red Brambleback), Heedless Resurrection, conditions relues à la résolution (Shen, Kha'Zix), LeBlanc, Fragmented qui pioche 2 au Hold, coûts réduits (Sandswept Tomb, Decree of Insight), tour supplémentaire gagné au tour adverse (`rust/tests/regles_a04.rs`) |
#[allow(unused_imports)]
use super::*;

/// Numéro des règles du moteur d'aujourd'hui, noté dans chaque partie neuve (`new` le donne à la page).
pub const REGLES: i64 = 2;

/// Règles sous lesquelles cette partie a été jouée ; 0 : enregistrée avant qu'on les note.
pub fn regles_de(game: &Json) -> i64 {
    game.g("regles").int().unwrap_or(0)
}

/// Réponse enregistrée sans question au rejeu : question née de la réflexion de l'IA (parties d'avant le 2026-12-28, voir `tick`), si le
/// coup suivant de l'enregistrement est bien proposé ici, avec le même texte. Sinon, le rejeu s'est écarté.
pub(super) fn question_fantome(regles: i64, v: &Json, suite: &[Json]) -> bool {
    if regles >= 1 {
        return false;
    }
    let Some(m) = suite.iter().map(|m| m.arr()).find(|m| m.first().and_then(|x| x.str()) == Some("act")) else { return false };
    let o = v.g("dec").g("options").arr();
    let Some(o) = m.get(1).and_then(|x| x.int()).and_then(|i| o.get(i as usize)) else { return false };
    m.get(2).and_then(|x| x.str()).is_none_or(|l| l.is_empty() || meme_coup(o.g("label").str().unwrap_or(""), l))
}

/// Le coup `la`, tel qu'il se lit aujourd'hui, est-il celui enregistré sous `note` ? Même carte, et tout ce que disait l'ancien
/// libellé (cible, lieu) y est encore : depuis le 2026-12-30 les libellés disent aussi le reste du choix (« en épuisant X »,
/// « Accelerate », « sort X »).
pub(super) fn meme_coup(la: &str, note: &str) -> bool {
    let (carte, reste) = note.split_once(" (").unwrap_or((note, ""));
    la.split(" (").next() == Some(carte) && reste.trim_end_matches(')').split(", ").all(|x| la.contains(x))
}

/// Questions que le moteur ne posait pas (toujours) avant les règles de ce numéro ; le premier choix est ce qu'il faisait alors.
const QUESTIONS_NEUVES: [(&str, i64); 6] =
    [("trigger_order", 1), ("combat_pick", 1), ("tank_ou_backline", 1), ("token_location", 1), ("promising_play", 2), ("ready_target", 2)];

/// Cette question a pu recevoir une réponse que l'enregistrement ne contient pas (`question_neuve`).
pub(super) fn peut_etre_neuve(regles: i64, sorte: &str) -> bool {
    QUESTIONS_NEUVES.iter().any(|&(q, r)| q == sorte && regles < r)
}

/// Le rejeu pose une question neuve que l'enregistrement ne connaît pas : le coup suivant n'est pas sa réponse. Rend celle à donner.
pub(super) fn question_neuve(regles: i64, v: &Json, mv: &Json) -> Option<i64> {
    let k = v.g("ask").g("kind").str()?;
    if !peut_etre_neuve(regles, k) {
        return None;
    }
    let m = mv.arr();
    let neuve = match m.first().and_then(|x| x.str()) {
        Some("ans") => m.get(2).and_then(|x| x.str()).is_some_and(|l| !l.is_empty() && !l.starts_with(k)),
        Some("act") => true,
        _ => false,
    };
    if !neuve {
        return None;
    }
    if k == "promising_play" {
        let o = W.with(|w| w.borrow().retry.as_ref().map(|r| r.1.options.clone()))?;
        return sans_couts_en_plus(&o).first().map(|&i| i as i64);
    }
    Some(0)
}

/// Répond à une question neuve. L'opération interrompue va être refaite, réponses de l'IA comprises : la partie enregistrée ne les a notées
/// qu'une fois, le journal revient donc à son début.
pub(super) fn repondre_neuve(r: i64) -> Result<String, String> {
    let n = W.with(|w| w.borrow().journal_avant);
    AILOG.with(|l| l.borrow_mut().truncate(n));
    answer(&Json::Int(r))
}

/// Promising Future avant les règles 2 : rangs des façons de jouer la carte qu'elle proposait, sans coût additionnel. Aucun : la carte en a un
/// obligatoire (Cruel Patron), qu'elle ne faisait pas payer.
pub(super) fn sans_couts_en_plus(options: &[Value]) -> Vec<usize> {
    let ancienne = |o: &Value| matches!(o, Value::Map(m) if crate::cards_helpers::sans_cout_en_plus(m));
    (0..options.len()).filter(|&i| ancienne(&options[i])).collect()
}

/// Coups proposés avant les règles 2, par leur rang d'aujourd'hui : pas d'[Accelerate] depuis la face cachée.
pub(super) fn sans_accelerate_cachee(coups: &[Value]) -> Vec<usize> {
    let neuf = |a: &Value| matches!(a.list(), [k, _, src, ch, ..] if k.opt_str() == Some("play") && src.opt_str() == Some("facedown") && ch.map().g("acc").truthy());
    (0..coups.len()).filter(|&i| !neuf(&coups[i])).collect()
}

/// Rang d'aujourd'hui du coup ou de la réponse n° `i` d'une partie d'avant les règles 2, qui comptait sans les choix ajoutés depuis. Hors de la
/// liste : `i64::MAX`, le rejeu s'arrête. Le texte est comparé ensuite (`revoir::meme_choix`).
pub(super) fn rang(regles: i64, i: i64) -> i64 {
    W.with(|w| {
        let w = w.borrow();
        match (&w.retry, &w.d) {
            (Some(r), _) if r.1.kind == "promising_play" => rang_dans(regles, &sans_couts_en_plus(&r.1.options), i),
            (None, Some(d)) => rang_dans(regles, &sans_accelerate_cachee(d.options.as_deref().unwrap_or(&[])), i),
            _ => i,
        }
    })
}

pub(super) fn rang_dans(regles: i64, anciens: &[usize], i: i64) -> i64 {
    if regles >= 2 {
        return i;
    }
    usize::try_from(i).ok().and_then(|i| anciens.get(i)).map_or(i64::MAX, |&j| j as i64)
}

/// Le texte d'aujourd'hui `la` d'un coup est-il celui enregistré, `note` ? Règles 1 : le même, à la destination d'une répétition et à l'XP
/// près, écrites depuis. Le reste doit être identique : un doute arrête le rejeu.
pub(super) fn meme_coup_note(regles: i64, la: &str, note: &str) -> bool {
    if regles != 1 {
        return meme_coup(la, note);
    }
    let ajoute = ["répétition vers ", "repeat to ", " XP"].iter().any(|x| la.contains(x));
    la == note || ajoute && meme_coup(la, &note.replace("True XP", "3 XP"))
}

/// Écart relevé par le moteur pendant ce rejeu (`Game::note_ecart`) : carte ou règle en cause.
pub(super) fn ecart() -> Option<String> {
    let c = W.with(|w| w.borrow().g.as_ref().and_then(|g| g.ecart))?;
    Some(tr(format!("les règles ont changé depuis ({c})"), format!("the rules have changed since ({c})")))
}

/// Partie remise en jeu : la suite se joue avec les règles d'aujourd'hui.
pub(super) fn fin_du_rejeu() {
    W.with(|w| {
        let w = &mut *w.borrow_mut();
        for g in w.g.iter_mut().chain(w.hist.iter_mut().map(|s| &mut s.g)) {
            g.vieille = false;
        }
    })
}

/// La réponse `la`, telle qu'elle se lit aujourd'hui, est-elle celle enregistrée sous `note` ? Avant les règles 2, le texte montrait des clés
/// internes (« paid = True ») et une cible absente ; le reste doit y être encore.
pub(super) fn meme_reponse(regles: i64, la: &str, note: &str) -> bool {
    let interne = |x: &str| x.contains(" = ") || x.contains("True") || matches!(x, "aucune cible" | "no target");
    let parts = |s: &str| -> Option<(String, Vec<String>)> {
        let (k, r) = s.split_once(" : ")?;
        // « Rampage (sans payer l'énergie ; cible Poro) » : la carte, puis ses choix
        let r = match r.split_once(" (") {
            Some((carte, x)) if !carte.contains(';') && r.ends_with(')') => format!("{carte}; {}", &x[..x.len() - 1]),
            _ => r.into(),
        };
        Some((k.into(), r.split("; ").map(|x| x.trim().into()).collect()))
    };
    if la == note || regles >= 2 {
        return la == note;
    }
    let (Some((ka, a)), Some((kn, n))) = (parts(la), parts(note)) else { return false };
    ka == kn && n.iter().any(|x| interne(x)) && n.iter().all(|x| interne(x) || a.contains(x))
}

/// Partie d'avant le 2026-12-30 : un sort proposait au joueur des cibles que son texte interdit (Twilight Shroud sur une unité
/// adverse). Quand le coup enregistré n'est pas dans la liste actuelle mais dans l'ancienne, c'est l'ancienne qui sert.
pub(super) fn coups_d_avant(regles: i64, v: Json, i: i64, lab: Option<&str>) -> Json {
    if regles >= 1 {
        return v;
    }
    let bon = |v: &Json, i: i64| {
        let o = usize::try_from(i).ok().and_then(|i| v.g("dec").g("options").arr().get(i));
        o.is_some_and(|o| lab.is_none_or(|l| meme_coup(o.g("label").str().unwrap_or(""), l)))
    };
    if !v.g("dec").truthy() || bon(&v, rang(regles, i)) {
        return v;
    }
    let vue = W.with(|w| {
        let w = &mut *w.borrow_mut();
        let garde = w.d.clone()?;
        let g = w.g();
        g.larges = true;
        let o = match garde.kind {
            "main" => g.options_main(garde.player),
            "focus" => g.options_focus(garde.player),
            _ => g.options_priority(garde.player),
        };
        let mut d = Decision { options: o.ok(), ..garde.clone() };
        let ok = d.options.is_some() && expand(g, &mut d).is_ok();
        g.larges = false;
        if ok {
            let j = rang_dans(regles, &sans_accelerate_cachee(d.options.as_deref().unwrap_or(&[])), i);
            w.d = Some(d);
            let vue = parse(&view(w, None)).ok().filter(|x| bon(x, j));
            if vue.is_some() {
                return vue;
            }
            w.d = Some(garde);
        }
        None
    });
    vue.unwrap_or(v)
}

#[cfg(test)]
mod tests {
    use super::{meme_coup, meme_reponse};

    #[test]
    fn meme_reponse_ignore_les_cles_internes() {
        let (la, note) = ("q : Void Assault (sans payer l'énergie ; cible Poro)", "q : Void Assault (d1 = 1 ; sans payer l'énergie ; cible Poro)");
        assert!(meme_reponse(1, la, note) && !meme_reponse(1, "q : Rampage (sans payer l'énergie ; cible Poro)", note));
        let (la, note) = ("q : sans payer l'énergie ; avec le coût supplémentaire ; cible Poro", "q : sans payer l'énergie ; paid = True ; cible Poro");
        assert!(meme_reponse(1, la, note) && !meme_reponse(2, la, note));
        assert!(!meme_reponse(1, "q : sans payer l'énergie ; cible Phantom", note));
        assert!(!meme_reponse(1, "q : cible Poro", "q : cible Phantom"));
    }

    #[test]
    fn meme_coup_garde_la_cible_et_le_lieu() {
        assert!(meme_coup("joue Meditation (en épuisant Poro)", "joue Meditation"));
        assert!(meme_coup("joue Forecaster (Accelerate, à la base)", "joue Forecaster (à la base)"));
        assert!(!meme_coup("joue Forecaster (à Targon's Peak)", "joue Forecaster (à la base)"));
        assert!(!meme_coup("joue Discipline (cible Poro)", "joue Discipline (cible Kai'Sa, Survivor)"));
        assert!(!meme_coup("joue Defy (sort X)", "joue Discipline"));
    }
}
