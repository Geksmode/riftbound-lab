//! Réglages de l'IA et état de la table.
#[allow(unused_imports)]
use super::*;

// ------------------------------------------------------------------ réglages de l'IA de la table
// ------------------------------------------------------------------ état de la table
#[derive(Clone)]
pub(super) struct Save {
    pub(super) g: Box<Game>,
    pub(super) d: Option<Decision>,
    pub(super) on: u32,
    pub(super) inn: u32,
}

#[derive(Clone)]
pub(super) enum Op {
    Tick,
    Act(Value),
    /// robots de vérification : `W[key].append(W["g"].ask(ME, "may", [True, False]))`
    AskMay(String),
}

pub(super) struct Rp {
    pub(super) frames: Vec<String>,
    pub(super) svs: BTreeMap<usize, Option<Save>>,
    pub(super) prev: Option<Box<Avant>>,
    /// la partie rejouée et tes décisions : (image, coups joués avant, longueur du journal de l'IA) (« Jouer d'ici »)
    pub(super) game: Json,
    pub(super) points: Vec<(usize, usize, usize)>,
    /// suites trouvées par les conseils, par image : (note, coups) (`revue`)
    pub(super) suites: BTreeMap<usize, Vec<(f64, Vec<Value>)>>,
    /// dernier tour jugé (`replay_turn`) : image, ma suite, celle de l'IA, mes pioches du tour (`outils::banc_revue`)
    pub(super) lignes: Option<(usize, Vec<Value>, Vec<Value>, Vec<O>)>,
}

/// Tout l'état de la table, mis de côté pendant un replay ou un essai de reprise : la partie en cours (« Reprendre »,
/// conseil et journal de l'IA compris), le mode et les noms.
pub(super) struct Avant {
    st: St,
    ailog: Vec<Json>,
    mode: (usize, usize, bool),
    bac: Option<[bool; 2]>,
    noms: [String; 2],
    nums: (u32, u32),
}

pub(super) fn mettre_de_cote() -> Box<Avant> {
    Box::new(Avant {
        st: W.with(|w| std::mem::take(&mut *w.borrow_mut())),
        ailog: AILOG.with(|l| std::mem::take(&mut *l.borrow_mut())),
        mode: MODE.with(|m| m.get()),
        bac: bac(),
        noms: rp::names(),
        nums: get_counters(),
    })
}

impl Avant {
    pub(super) fn a_une_partie(&self) -> bool {
        self.st.g.is_some()
    }
}

/// Rend l'état mis de côté ; vrai s'il y avait une partie sur la table.
pub(super) fn rendre(a: Box<Avant>) -> bool {
    let a = *a;
    set_counters(a.nums.0, a.nums.1);
    MODE.with(|m| m.set(a.mode));
    BAC.with(|b| b.set(a.bac));
    rp::set_names(a.noms);
    AILOG.with(|l| *l.borrow_mut() = a.ailog);
    W.with(|w| {
        let mut w = w.borrow_mut();
        *w = a.st;
        w.set_main();
        w.g.is_some()
    })
}

#[derive(Default)]
pub(super) struct St {
    pub(super) g: Option<Box<Game>>,
    pub(super) coach: Option<SearchAgent>,
    /// bac à sable : conseil de la place 1 (ses plans), `coach` servant la place 0
    pub(super) coach1: Option<SearchAgent>,
    pub(super) d: Option<Decision>,
    pub(super) retry: Option<(Op, Box<Need>)>,
    pub(super) seed: Option<i64>,
    pub(super) decks: Vec<TDeck>,
    pub(super) last_ai: Option<String>,
    pub(super) last_ai_info: Option<Json>,
    pub(super) seen_shown: BTreeSet<Vec<u32>>,
    pub(super) hist: Vec<Save>,
    pub(super) ask_shown: Option<Json>,
    pub(super) rp: Option<Rp>,
    /// niveau de l IA de la partie (samples ; réglages : table_cfg)
    pub(super) level: Option<i64>,
    /// [samples, cfg turn_w, cfg react_n] de l IA, lus sur l agent construit (robot verif_vs)
    pub(super) ai_meta: Option<Json>,
    /// valeurs posées par les robots de vérification (`W["T_YES"]`...)
    pub(super) extra: BTreeMap<String, Json>,
}

impl St {
    pub(super) fn g(&mut self) -> &mut Game {
        self.g.as_mut().expect("aucune partie en cours")
    }
    pub(super) fn set_main(&self) {
        let p = self.g.as_ref().map(|g| &**g as *const Game as usize).unwrap_or(0);
        MAIN.with(|m| m.set(p));
    }
}

pub(super) fn clone_agents(g: &Game) -> Vec<Box<dyn Agent>> {
    g.agents.0.iter().map(|a| a.clone_box()).collect()
}

/// copie profonde de la partie avec ses agents (`copy.deepcopy(dict(g=W["g"], ag=W["ag"], ...))`)
pub(super) fn deep(g: &Game) -> Box<Game> {
    let mut c = Box::new(g.clone());
    c.agents.0 = clone_agents(g);
    c
}

/// `_save()`
pub(super) fn save(w: &mut St) -> Save {
    let (on, inn) = get_counters();
    Save { g: deep(w.g()), d: w.d.clone(), on, inn }
}

/// `_restore(sv)`
pub(super) fn restore(w: &mut St, sv: &Save) {
    set_counters(sv.on, sv.inn);
    w.g = Some(deep(&sv.g));
    w.d = sv.d.clone();
    w.set_main();
}

/// `TGame(decks, agents, seed, first)`
pub(super) fn tgame(decks: [&TDeck; 2], agents: Vec<Box<dyn Agent>>, seed: i64, first: usize) -> Box<Game> {
    let mut g = Box::new(Game::new(
        &[decks[0].list(), decks[1].list()],
        agents,
        Some(first),
        seed as i128,
        true,
        crate::spec::VICTORY as i64,
        counters(),
    ));
    crate::observateurs::enregistrer_table(crate::observateurs::CrochetsTable {
        log: tg_log,
        draw: tg_draw,
        ask_pre: tg_ask_pre,
        ask_post: tg_ask_post,
        emit: tg_emit,
        mulligan: tg_mulligan,
    });
    g.tg = Some(Box::default());
    g
}

#[cfg(target_arch = "wasm32")]
pub(super) fn system_seed() -> i64 {
    // `random.randrange(10 ** 6)` : le hasard du navigateur
    (crate::wasm::random() * 1_000_000.0) as i64
}

#[cfg(not(target_arch = "wasm32"))]
pub(super) fn system_seed() -> i64 {
    // `random.randrange(10 ** 6)` du générateur du système
    thread_local! {
        static R: RefCell<PyRandom> = RefCell::new(PyRandom::new(
            std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos() as i128).unwrap_or(1)
        ));
    }
    R.with(|r| r.borrow_mut().randrange(1_000_000))
}

pub(super) fn jint(j: &Json) -> Result<i64, String> {
    match j {
        Json::Int(n) => Ok(*n),
        Json::Float(f) => Ok(f.trunc() as i64),
        Json::Bool(b) => Ok(*b as i64),
        Json::Str(s) => s.trim().parse::<i64>().map_err(|_| format!("ValueError: invalid literal for int() with base 10: {}", py_quote(s))),
        _ => Err("TypeError: int() argument must be a string, a bytes-like object or a real number, not 'NoneType'".into()),
    }
}

/// Place d'un joueur (0 ou 1) venue de la page, d'un lien ou de l'ami en duel : hors de ces deux valeurs, le moteur
/// indexerait hors du tableau des joueurs (panic, puis module inutilisable jusqu'au rechargement).
pub(super) fn jplace(j: &Json) -> Result<usize, String> {
    match jint(j)? {
        n @ (0 | 1) => Ok(n as usize),
        n => Err(format!("ValueError: joueur {n} (0 ou 1 attendu)")),
    }
}

pub(super) fn arg(a: &[Json], i: usize) -> Json {
    a.get(i).cloned().unwrap_or(Json::Null)
}

/// `new(seed, bf, first, level, mine, opp, obf)`
pub(super) fn new(seed: &Json, bf: &Json, first: &Json, level: &Json, mine: &Json, opp: &Json, obf: &Json) -> Result<String, String> {
    duel_off();
    let seed = if seed.is_null() { system_seed() } else { jint(seed)? };
    set_counters(0, 0);
    let mut r = PyRandom::new(seed as i128 * 7919);
    let f = if first.is_null() { r.randrange(2) as usize } else { jplace(first)? };
    let level = if level.is_null() { 6 } else { jint(level)?.clamp(0, crate::ai::LEVEL_MAX) };
    let md = deck_arg(mine, g2)?;
    let od = deck_arg(opp, leblanc)?;
    let (pa, pl) = (plan_for(&md), plan_for(&od));
    let lbf = match obf.str() {
        Some(b) if od.battlefields.iter().any(|x| x == b) => b.to_string(),
        _ => match pl.battlefield(&od.battlefields, f == 1, None).filter(|b| !b.is_empty()) {
            Some(b) => b,
            None => r.choice(&od.battlefields).clone(),
        },
    };
    let abf = match bf.str() {
        Some(b) if md.battlefields.iter().any(|x| x == b) => b.to_string(),
        _ => match pa.battlefield(&md.battlefields, f == 0, Some(&lbf)).filter(|b| !b.is_empty()) {
            Some(b) => b,
            None => r.choice(&md.battlefields).clone(),
        },
    };
    let (a, b) = (md.with_bf(&abf), od.with_bf(&lbf));
    let mut names = [short_name(&a), short_name(&b)];
    if names[0] == names[1] {
        names[1] = format!("{}{}", names[1], tr(" (IA)", " (AI)"));
    }
    rp::set_names(names.clone());
    let hu: Box<dyn Agent> = Box::new(Human::default());
    // level 0 : IA débutante du tutoriel (Gentle) ; sinon niveau 1 à 8 (`ai::level_opts` ; 6, 7, 8 = anciens Normal,
    // Fort, Très fort), 9 ou 10 (`autojeu`). L'IA de la table cherche le tour entier (search="turn").
    let mut ai_meta: Option<Json> = None;
    let ai: Box<dyn Agent> = if stub_ai() {
        Box::new(crate::agents::RandomAgent::new((seed + 500000) as i128))
    } else if level == 0 {
        let inner = plans::plan_agent(
            (seed + 500000) as i128,
            Some(pl.clone()),
            Some(pa.clone()),
            SearchOpts { samples: 1, search: Some("sh".into()), ..SearchOpts::default() },
        );
        Box::new(Gentle { inner, wild: PyRandom::new((seed + 500000) as i128 * 31 + 7) })
    } else if level > crate::ai::LEVELS {
        let (a, meta) = appris(level, (seed + 500000) as u64);
        ai_meta = Some(meta);
        a
    } else {
        let sa = plans::plan_agent(
            (seed + 500000) as i128,
            Some(pl.clone()),
            Some(pa.clone()),
            crate::ai::level_opts(level),
        );
        ai_meta = Some(agent_meta(&sa));
        Box::new(sa)
    };
    let coach = if stub_ai() { None } else { Some(plans::plan_agent(
        (seed + 900000) as i128,
        Some(plan_for(&md)),
        Some(plan_for(&od)),
        crate::ai::coach_opts(),
    )) };
    let g = tgame([&a, &b], vec![hu, ai], seed, f);
    W.with(|w| {
        let mut w = w.borrow_mut();
        *w = St::default();
        AILOG.with(|l| l.borrow_mut().clear());
        w.g = Some(g);
        w.coach = coach;
        w.seed = Some(seed);
        w.level = Some(level);
        w.ai_meta = ai_meta;
        w.decks = vec![a.clone(), b.clone()];
        w.set_main();
    });
    let decks_j: Vec<Json> = [&a, &b].iter().map(|x| deck_meta(x)).collect();
    Ok(jo! {
        "seed" => seed, "first" => f, "bf" => vec![abf, lbf], "battlefields" => md.battlefields.clone(),
        "names" => names.to_vec(), "decks" => Json::Arr(decks_j),
    }
    .dumps(true))
}

pub(super) fn deck_meta(x: &TDeck) -> Json {
    let main: BTreeSet<&String> = x.main.iter().collect();
    jo! {
        "legend" => x.legend.clone(), "champion" => x.champion.clone(),
        "main" => Json::Arr(main.into_iter().map(Json::from).collect()),
    }
}
