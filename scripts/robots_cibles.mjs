#!/usr/bin/env node
// Choix des robots navigateur liés aux fichiers modifiés (porte ciblée : `scripts/verifier.sh cible`).
//
//   node scripts/robots_cibles.mjs <base>    « moteur » et « table » si ces étapes sont exigées, puis un robot par ligne
//                                            (« verif_x<tabulation>raison »), de <base> à l'arbre de travail
//
// Un robot est retenu si son fichier a changé, s'il est dans le SOCLE, ou s'il nomme des identifiants touchés par le
// diff (fonctions, id, classes, clés). Un identifiant connu de peu de robots pèse plus lourd qu'un identifiant connu
// de tous. Ce n'est qu'un tri : la CI GitHub joue tous les robots avant main (docs/wiki/pages/porte.md).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CODE, TABLE } from "./porte_etat.mjs";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");
export const SOCLE = ["verif_mobile", "verif_partie", "verif_vs"]; // partie au téléphone jusqu'au bout, confort, menu de sélection
export const NB = Number(process.env.RB_CIBLES || 12); // robots choisis par le diff, en plus du socle et des robots modifiés
const PAGE = /^rust\/src\/|^riftbound\/(train\/(?!verif_)[^/]*\.(html|js|css)|train\/(page|fx)\/.*\.(js|css)|train\/pwa\/.*|web\/shared\/.*|replays\/viewer\.html|puzzles\/.*\.(html|js))$/;
// Fichiers Rust qui changent ce que la page affiche. Le reste (cartes, règles, IA) : partie moteur seule, sans robots
// (décision de l'utilisateur, 2026-12-30 : tester seulement ce qui est touché).
const AFFICHAGE = /^rust\/(src\/(train\/|(lang|wasm|replay|replay_rec)\.rs$)|Cargo\.toml$)/;
const SERVEUR = /^serveur\/.*\.mjs$/; // comptes : ses tests tournent à chaque porte, ici son robot ; pas le moteur
const MOTS = /[A-Za-z_$][\w$-]{3,}/g;

const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });

export function choisir(base, tete = null, sansFichier = false) {
  const ref = tete ? [base, tete] : [base];
  const noms = git("diff", "--name-only", ...ref).split("\n").filter(Boolean);
  if (!tete) noms.push(...git("ls-files", "-o", "--exclude-standard").split("\n").filter(Boolean));
  const robots = new Map();
  for (const f of readdirSync(join(ROOT, "riftbound/train")).filter((f) => /^verif_\w+\.mjs$/.test(f)))
    robots.set(basename(f, ".mjs"), new Set((readFileSync(join(ROOT, "riftbound/train", f), "utf8").match(MOTS) || [])));
  const choix = new Map(SOCLE.map((r) => [r, "socle"]));
  if (!sansFichier) for (const f of noms) {
    const r = basename(f, ".mjs");
    if (f.startsWith("riftbound/train/verif_") && robots.has(r)) choix.set(r, "robot modifié");
  }
  if (noms.some((f) => SERVEUR.test(f))) choix.set("verif_comptes", "serveur de comptes");
  const pages = noms.filter((f) => PAGE.test(f));
  if (!pages.length) return { noms, choix, score: [] };
  const touches = new Map();
  let texte = pages.some((f) => /i18n|lang\.rs$/.test(f));
  for (const l of git("diff", "-U0", ...ref, "--", ...pages).split("\n")) {
    if (!/^[+-](?![+-]{2} )/.test(l)) continue;
    // texte français affiché (hors commentaire) : la version anglaise doit le traduire
    if (l[0] === "+" && /["'`>][^"'`<]*[à-ÿÀ-Ý]/.test(l.replace(/(^\+|\s)(\/\/|\/\*|\*|<!--).*/, ""))) texte = true;
    for (const m of new Set(l.match(MOTS) || [])) touches.set(m, (touches.get(m) || 0) + 1);
  }
  if (texte) choix.set("verif_anglais", "texte affiché modifié");
  const score = [];
  for (const [r, mots] of robots) {
    let s = 0; const vus = [];
    for (const [m, n] of touches) {
      if (!mots.has(m)) continue;
      let df = 0; for (const x of robots.values()) if (x.has(m)) df++;
      const p = Math.log(robots.size / df) * (1 + Math.log(n));
      s += p; if (p > 1) vus.push([p, m]);
    }
    if (s > 0) score.push([s / Math.sqrt(mots.size), r, vus.sort((a, b) => b[0] - a[0]).slice(0, 3).map((v) => v[1]).join(", ")]);
  }
  score.sort((a, b) => b[0] - a[0]);
  for (const [, r, v] of score.slice(0, NB)) if (!choix.has(r)) choix.set(r, `lié au diff (${v})`);
  return { noms, choix, score };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const base = process.argv[2];
  if (!base) { console.error("usage : node scripts/robots_cibles.mjs <base>"); process.exit(2); }
  const { noms, choix } = choisir(base);
  const code = noms.filter((f) => CODE.test(f));
  if (code.some((f) => !TABLE.test(f) && !SERVEUR.test(f))) console.log("moteur");
  if (code.some((f) => TABLE.test(f) || AFFICHAGE.test(f) || SERVEUR.test(f))) {
    console.log("table");
    for (const [r, raison] of choix) console.log(`${r}\t${raison}`);
  }
}
