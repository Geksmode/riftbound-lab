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
#[allow(unused_imports)]
use super::*;

/// Numéro des règles du moteur d'aujourd'hui, noté dans chaque partie neuve (`new` le donne à la page).
pub const REGLES: i64 = 1;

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

/// Questions que le moteur ne posait pas avant le 2026-12-30 ; le premier choix est ce qu'il faisait alors.
const QUESTIONS_NEUVES: [&str; 4] = ["trigger_order", "combat_pick", "tank_ou_backline", "token_location"];

/// Le rejeu pose une question neuve que l'enregistrement ne connaît pas : le coup suivant n'est pas sa réponse.
pub(super) fn question_neuve(regles: i64, v: &Json, mv: &Json) -> bool {
    if regles >= 1 {
        return false;
    }
    let Some(k) = v.g("ask").g("kind").str().filter(|k| QUESTIONS_NEUVES.contains(k)) else { return false };
    let m = mv.arr();
    match m.first().and_then(|x| x.str()) {
        Some("ans") => m.get(2).and_then(|x| x.str()).is_some_and(|l| !l.is_empty() && !l.starts_with(k)),
        Some("act") => true,
        _ => false,
    }
}

/// Partie d'avant le 2026-12-30 : un sort proposait au joueur des cibles que son texte interdit (Twilight Shroud sur une unité
/// adverse). Quand le coup enregistré n'est pas dans la liste actuelle mais dans l'ancienne, c'est l'ancienne qui sert.
pub(super) fn coups_d_avant(regles: i64, v: Json, i: i64, lab: Option<&str>) -> Json {
    if regles >= 1 {
        return v;
    }
    let bon = |v: &Json| {
        let o = usize::try_from(i).ok().and_then(|i| v.g("dec").g("options").arr().get(i));
        o.is_some_and(|o| lab.is_none_or(|l| meme_coup(o.g("label").str().unwrap_or(""), l)))
    };
    if !v.g("dec").truthy() || bon(&v) {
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
            w.d = Some(d);
            let vue = parse(&view(w, None)).ok().filter(|x| bon(x));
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
    use super::meme_coup;

    #[test]
    fn meme_coup_garde_la_cible_et_le_lieu() {
        assert!(meme_coup("joue Meditation (en épuisant Poro)", "joue Meditation"));
        assert!(meme_coup("joue Forecaster (Accelerate, à la base)", "joue Forecaster (à la base)"));
        assert!(!meme_coup("joue Forecaster (à Targon's Peak)", "joue Forecaster (à la base)"));
        assert!(!meme_coup("joue Discipline (cible Poro)", "joue Discipline (cible Kai'Sa, Survivor)"));
        assert!(!meme_coup("joue Defy (sort X)", "joue Discipline"));
    }
}
