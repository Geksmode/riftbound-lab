// Hook PreToolUse (Bash) : un `git push` qui envoie du code ne part que si scripts/verifier.sh est vert sur ce code.
// Vers une branche, la porte ciblée suffit (`cible`). Vers main : porte complète ici, ou CI verte sur ce commit exact.
// Règle de CLAUDE.md (« avant d'intégrer ou de publier, verifier.sh doit être vert ») doublée d'un contrôle mécanique.
// Seul l'agent est arrêté : l'utilisateur pousse ce qu'il veut depuis son propre terminal.
import { execFileSync } from "node:child_process";
import { CODE, LES_DEUX, TABLE, couvre, empreinte, git, lire, resume } from "../porte_etat.mjs";
import { base, depot, entree } from "./commun.mjs";

const inp = await entree();
const cmd = String(inp.tool_input?.command || "");
if (!/(^|[\s;&|(])git\b[^;&|\n]*\bpush\b/.test(cmd)) process.exit(0);

const root = depot(inp);
if (!root) process.exit(0);
const b = base(root);
const noms = b ? git(root, "diff", "--name-only", b.sha, "HEAD") : null;
if (noms === null) process.exit(0); // pas de base connue (premier push d'un dépôt neuf) : la CI vérifiera
const fichiers = noms.split("\n").filter((f) => CODE.test(f));
if (!fichiers.length) process.exit(0); // docs, données, résultats : pas besoin de la porte

// Ce que le push envoie vers main (sha), ou null si aucune destination n'est main. Dans le doute (variable, --all…) : main.
function versMain(cmd, root) {
  const tete = git(root, "rev-parse", "HEAD");
  const branche = git(root, "rev-parse", "--abbrev-ref", "HEAD");
  const amont = git(root, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}");
  for (const m of cmd.matchAll(/(?:^|[\s;&|(])git\b[^;&|\n]*?\bpush\b([^;&|\n)]*)/g)) {
    const mots = m[1].replace(/\d*>+\s*\S+/g, " ").replace(/["']/g, "").trim().split(/\s+/).filter(Boolean);
    if (mots.some((x) => /^--(all|mirror|branches)$/.test(x) || /[$`*]/.test(x))) return tete;
    const args = [];
    for (let i = 0; i < mots.length; i++) {
      if (/^(-o|--push-option|--repo|--receive-pack|--exec)$/.test(mots[i])) i++;
      else if (!mots[i].startsWith("-")) args.push(mots[i]);
    }
    const refs = args.slice(1); // args[0] = dépôt distant
    if (!refs.length && (branche === "main" || amont === "origin/main")) return tete;
    for (const r of refs) {
      const [src, dst = src] = r.replace(/^\+/, "").split(":");
      const cible = dst === "HEAD" || dst === "@" ? branche : dst;
      if (/^(refs\/heads\/)?main$/.test(cible)) return git(root, "rev-parse", "--verify", `${src || "HEAD"}^{commit}`) || tete;
    }
  }
  return null;
}

// La CI GitHub joue tous les contrôles : verte sur ce commit exact, elle vaut la porte complète.
function ciVerte(sha) {
  try {
    const l = JSON.parse(execFileSync("gh", ["run", "list", "--workflow", "ci.yml", "--commit", sha, "--limit", "5", "--json", "status,conclusion"],
      { cwd: root, encoding: "utf8", timeout: 15000, stdio: ["ignore", "pipe", "ignore"] }));
    if (l.some((r) => r.conclusion === "success")) return "verte";
    if (!l.length) return "pas lancée sur ce commit (pousse d'abord la branche)";
    return l[0].status === "completed" ? `finie sans succès (${l[0].conclusion})` : "encore en cours";
  } catch {
    return "illisible (gh absent, non connecté ou hors ligne)";
  }
}

const etat = lire(root);
const main = versMain(cmd, root);
if (couvre(etat, fichiers, !main) && etat.empreinte === empreinte(root, false)) process.exit(0);
const ci = main && ciVerte(main);
if (ci === "verte") process.exit(0);

const quoi = fichiers.every((f) => TABLE.test(f)) ? "table" : fichiers.some((f) => TABLE.test(f) || LES_DEUX.test(f)) ? "tout" : "moteur";
console.error(
  [
    `Push bloqué par la porte d'intégration : ${fichiers.length} fichier(s) de code depuis ${b.ref} ` +
      `(${fichiers.slice(0, 5).join(", ")}${fichiers.length > 5 ? "…" : ""}).`,
    resume(root) + ".",
    main
      ? `Vers main il faut TOUS les contrôles. CI de ${main.slice(0, 7)} : ${ci}. Pousse la branche, attends sa CI verte, puis repousse ` +
        `vers main ; ou lance ici \`bash scripts/verifier.sh ${quoi}\`.`
      : "Lance `bash scripts/verifier.sh cible` sur ce commit (réglages par défaut), corrige jusqu'au vert, puis repousse.",
    "Si tu ne peux pas la lancer ici, ne pousse pas : dis à l'utilisateur ce qui n'est pas vérifié.",
  ].join("\n"),
);
process.exit(2);
