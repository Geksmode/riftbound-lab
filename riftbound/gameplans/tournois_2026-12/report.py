"""meta.json + meta.md. Usage : python -I -X utf8 meta/report.py (lance meta.py et decks.py)."""
import os, sys, json, math, re, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import meta, decks

res, listes, textes, adverses = decks.tout()
COMPLETS = ['Budapest', 'Manille', 'Convergence V', 'Las Vegas RC', 'São Paulo', 'Baltimore 10K', 'Osijek']
PARTIELS = ['9K Anniversary', 'Qingdao']
YI = 'Master Yi (2 légendes confondues)'
INC = 'Legend not recorded'


def cle(n):
    return YI if n.startswith('Master Yi') else n


def wilson(v, n, z=1.96):
    if not n:
        return None
    p = v / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [round(100 * p, 1), round(100 * (c - h), 1), round(100 * (c + h), 1)]


def table(noms):
    T = collections.defaultdict(collections.Counter)
    for t in res:
        if t['nom'] not in noms:
            continue
        for k, v in t['champ'].items():
            T[cle(k)]['joueurs'] += v
        for l in t['lignes']:
            x = T[cle(l['legende'])]
            if l['score']:
                v, d, n = map(int, l['score'].split('-'))
                x['v'] += v
                x['d'] += d
                x['n'] += n
            r = decks.rang(l['place'])
            for k in (8, 16, 32):
                if r <= k:
                    x[f'top{k}'] += 1
    total = sum(x['joueurs'] for k, x in T.items() if k != INC)
    out = []
    for leg, x in T.items():
        out.append({'legende': leg, 'joueurs': x['joueurs'], 'part': round(100 * x['joueurs'] / total, 1) if total and leg != INC else None,
                    'v': x['v'], 'd': x['d'], 'n': x['n'], 'winrate_wilson95': wilson(x['v'], x['v'] + x['d']),
                    'top8': x['top8'], 'top16': x['top16'], 'top32': x['top32']})
    out.sort(key=lambda r: (-r['joueurs'], r['legende']))
    return out, total


princ, tot_p = table(COMPLETS)
asie, tot_a = table(list(meta.ASIE))
partiels = collections.defaultdict(collections.Counter)
for t in res:
    if t['nom'] in PARTIELS:
        for l in t['lignes']:
            partiels[cle(l['legende'])][t['nom']] += 1

akali = sorted([l for l in listes if l['groupe'] == 'Akali'], key=lambda l: (decks.rang(l['place']), l['tournoi']))
ls = next(l for l in akali if l['joueur'] == 'lovestorm')
autres = [l for l in akali if l is not ls]
haut = [l for l in autres if decks.rang(l['place']) <= 50]
bas = [l for l in autres if decks.rang(l['place']) > 50]


def freq(zone, L):
    c = collections.defaultdict(list)
    for l in L:
        for x, n in l['cartes'][zone].items():
            c[x].append(n)
    return c


compar = {}
for z in ('main', 'sideboard', 'battlefields', 'champion', 'runes'):
    a, h, b = freq(z, autres), freq(z, haut), freq(z, bas)
    compar[z] = [{'carte': x, 'lovestorm': ls['cartes'][z].get(x, 0), 'autres': len(a.get(x, [])), 'autres_haut': len(h.get(x, [])),
                  'autres_bas': len(b.get(x, [])), 'copies': dict(collections.Counter(a.get(x, [])))}
                 for x in sorted(set(a) | set(ls['cartes'][z]), key=lambda x: (-len(a.get(x, [])), x))]

# Lecture (et non un fait mesuré) : ce que la carte vise chez Akali (Fury / Calm, équipements)
ROLES = {
    'anti-équipement': ['Brittle Steel', 'Thermo Beam', "An Offer You Can't Refuse", 'Salvage', 'Stalwart Goatherd', 'Disarming Rake',
                        'Adaptatron', 'Tomb-Raider Barbara', 'Acceptable Losses', 'Mordekaiser, Dominating'],
    'anti-Fury/Calm': ['Decree of Focus', 'Decree of Rage'],
    'contre-sort/protection': ['Hush', 'Not So Fast', 'Twilight Shroud', 'Repulse', 'Abandon', 'Unyielding Spirit', 'Defy', 'Ruin Runner'],
    'retrait/combat (petites unités, masse)': ['Gust', 'Bellows Breath', 'Bilgewater Tracker', 'Falling Star', 'Smite', 'Angler Beast', 'Avalanche',
                                               'Unchecked Power', 'The Ruination', 'Vex, Apathetic', 'Vilemaw', 'Existential Dread',
                                               'Star-Crossed', 'Rebuke', 'Imperial Decree', 'Harnessed Dragon', 'Safety Inspector', 'Hidden Blade',
                                               'Rampage', 'Alpha Strike', 'Nami, Headstrong', 'Switcheroo', 'Icathian Rain', 'Deadly Flourish',
                                               'Singularity', 'Get Excited!', 'Graves, Blasting Through'],
    'attaque de la main': ['Sabotage', 'Ashe, Focused'],
}
role = {c: r for r, v in ROLES.items() for c in v}
adv = {}
for a in decks.ADVERSES:
    v = [l for l in listes if l['groupe'] == a]
    c = collections.defaultdict(list)
    for l in v:
        for x, n in l['cartes']['sideboard'].items():
            c[x].append(n)
    adv[a] = {'listes': [{'joueur': l['joueur'], 'tournoi': l['tournoi'], 'place': l['place'], 'fichier': l['fichier']} for l in v],
              'sideboard': {x: {'listes': len(n), 'copies': n, 'role_contre_akali': role.get(x)} for x, n in c.items()}}

json.dump({'note': 'riftwatch.gg ; tournois après la ban list du 2026-11-23 ; winrate = V/(V+D) en matchs, miroirs inclus',
           'tournois': [{'nom': t['nom'], 'joueurs': t['joueurs'], 'classement_complet': len(t['lignes']) == t['joueurs'],
                         'listes_enregistrees': t['listes_enregistrees'], 'repartition': t['champ'], 'classement': t['lignes']} for t in res],
           'table_7_tournois': princ, 'table_asie': asie, 'partiels': partiels, 'akali': akali, 'comparaison_akali': compar,
           'adversaires': adv}, open(os.path.join(meta.ICI, 'meta.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)

M = []
P = M.append
P('# Méta après ban list (2026-11-23) : préparation Akali, Rogue Assassin')
P('Source : riftwatch.gg (11 tournois), lu le 2026-12-22. Scripts : `meta.py`, `decks.py`, `report.py`. Détail : `meta.json`.')
P('')
P('## Tournois')
P('| Tournoi | Joueurs | Classement lu | Usage |')
P('|---|---|---|---|')
for t in res:
    u = 'partiel : tops seuls (pas de scores)' if t['nom'] in PARTIELS else ('à part (champ différent, aucune Akali)' if t['nom'] in meta.ASIE else 'table principale')
    P(f"| {t['nom']} | {t['joueurs']} | {len(t['lignes'])} | {u} |")
P('')
P(f'## Légendes, 7 tournois à classement complet ({tot_p} joueurs à légende connue)')
P('V-D-N = matchs (miroirs inclus, byes non distingués). IC = Wilson 95 % sur V/(V+D) ; il **sous-estime** l’incertitude (matchs non indépendants, abandons).')
P('')
P('| Légende | Joueurs | Part | V-D-N | % V [IC 95] | T8 | T16 | T32 |')
P('|---|--:|--:|--:|--:|--:|--:|--:|')


def ligne(r):
    w = r['winrate_wilson95']
    return f"| {r['legende']} | {r['joueurs']} | {r['part']} % | {r['v']}-{r['d']}-{r['n']} | {w[0]} [{w[1]}–{w[2]}] | {r['top8']} | {r['top16']} | {r['top32']} |"


montre = [r for r in princ if r['legende'] != INC and (r['part'] >= 2 or r['top8'])]
for r in montre:
    P(ligne(r))
reste = [r for r in princ if r not in montre and r['legende'] != INC]
P(f"| {len(reste)} autres légendes | {sum(r['joueurs'] for r in reste)} | – | – | – | {sum(r['top8'] for r in reste)} | {sum(r['top16'] for r in reste)} | {sum(r['top32'] for r in reste)} |")
P('')
yi = collections.Counter()
for t in res:
    if t['nom'] in COMPLETS:
        for k, v in t['champ'].items():
            if k.startswith('Master Yi'):
                yi[k] += v
P('Master Yi : le classement au-delà du top 32 ne dit pas laquelle. Répartition : ' + ', '.join(f'{k} {v}' for k, v in yi.items()) + '.')
P('Partiels (non comptés ci-dessus) : ' + ' ; '.join(f"{n} : " + ', '.join(f'{k.split(",")[0]} {v[n]}' for k, v in sorted(partiels.items(), key=lambda x: -x[1][n]) if v[n]) for n in PARTIELS) + '.')
P('')
P(f'## Corée et Taïwan ({tot_a} joueurs), à part')
P('Aucune Akali. Champ très différent (les pages n’en donnent pas la raison). 6 légendes les plus jouées :')
P('| Légende | Joueurs | Part | V-D-N | % V [IC 95] | T8 | T16 | T32 |')
P('|---|--:|--:|--:|--:|--:|--:|--:|')
for r in [r for r in asie if r['legende'] != INC][:6]:
    P(ligne(r))
P('')
P('## Akali par tournoi (7 complets)')
P('| Tournoi | Akali | Part (légendes connues) | V-D-N | Meilleure place | Listes publiées | 5 légendes les plus jouées |')
P('|---|--:|--:|--:|--:|--:|---|')
for t in res:
    if t['nom'] in COMPLETS:
        a = [l for l in t['lignes'] if l['legende'].startswith('Akali')]
        s = [sum(int(l['score'].split('-')[i]) for l in a) for i in range(3)]
        P(f"| {t['nom']} | {len(a)} | {100 * len(a) / sum(t['champ'].values()):.1f} % | {'-'.join(map(str, s))} | {min((decks.rang(l['place']) for l in a), default='–')} | {sum(1 for l in a if l['liste'])} | {', '.join(f"{k.split(',')[0]} {v}" for k, v in collections.Counter(t['champ']).most_common(5))} |")
P('')
P('## Les 32 listes d’Akali publiées (Budapest, Manille, Convergence V)')
P('Osijek (3e, 13e) et São Paulo (12e, 13e) : Akali bien classées mais **listes non publiées**.')
P('')
P('### Cartes de lovestorm que les autres jouent peu (main **ou** sideboard, sur 31)')
def partout(l):
    return set(l['cartes']['main']) | set(l['cartes']['sideboard']) | set(l['cartes']['champion'])
nb = {c: sum(1 for l in autres if c in partout(l)) for c in partout(ls)}
P('Aucune carte de lovestorm n’est jouée par lui seul. Les moins reprises : ' + ', '.join(f'{c} {n}' for c, n in sorted(nb.items(), key=lambda i: i[1])[:8]) + '.')
P('Tryndamere : en sideboard chez lui seul, en main chez 5 autres. Kaiden a le même main et les mêmes battlefields (2 cartes de sideboard diffèrent) ; Bazika et LØREN sont à 3 cartes l’un de l’autre.')
P('')
P('### Les 7 meilleures : battlefields, sideboard, écart au main de lovestorm')
P('| Joueur (tournoi place, score) | Battlefields | En plus de lovestorm (main) | En moins | Sideboard |')
P('|---|---|---|---|---|')
for l in [x for x in akali if decks.rang(x['place']) <= 50]:
    c, r = l['cartes']['main'], ls['cartes']['main']
    plus = ', '.join(f'{c[x] - r.get(x, 0)} {x.split(",")[0]}' for x in c if c[x] > r.get(x, 0)) or '–'
    moins = ', '.join(f'{r[x] - c.get(x, 0)} {x.split(",")[0]}' for x in r if r[x] > c.get(x, 0)) or '–'
    champ = next(iter(l['cartes']['champion']))
    P(f"| {l['joueur']} ({l['tournoi']} {decks.rang(l['place'])}, {l['score']}){'' if champ.endswith('Weapon') else ' ' + champ} | "
      f"{', '.join(l['cartes']['battlefields'])} | {plus} | {moins} | {', '.join(f'{n} {x if x.startswith(chr(65)+chr(107)) else x.split(chr(44))[0]}' for x, n in l['cartes']['sideboard'].items())} |")
P('')
P('### Fréquences chez les 31 autres (haut = 6 listes top 50 ; bas = 25)')
commun = [r['carte'] for r in compar['main'] if r['autres'] == 31]
P('Présentes dans les 31 : ' + (', '.join(commun) or 'aucune') + '. Runes : 7 Fury / 5 Calm ou 6 / 6 (tous).')
P('')
P('| Carte (main) | lovestorm | autres /31 | haut /6 | bas /25 |')
P('|---|--:|--:|--:|--:|')
for r in compar['main']:
    if r['autres'] >= 8 or r['lovestorm']:
        P(f"| {r['carte']} | {r['lovestorm']} | {r['autres']} | {r['autres_haut']} | {r['autres_bas']} |")
for z, titre, mini in (('sideboard', 'Sideboard', 4), ('battlefields', 'Battlefields', 3)):
    P('')
    P(f'| {titre} | lovestorm | autres /31 | haut /6 | bas /25 |')
    P('|---|--:|--:|--:|--:|')
    for r in compar[z]:
        if r['autres'] >= mini or r['lovestorm']:
            P(f"| {r['carte']} | {r['lovestorm']} | {r['autres']} | {r['autres_haut']} | {r['autres_bas']} |")
P('')
P('Champion : ' + ', '.join(f"{r['carte']} {r['autres']}/31" for r in compar['champion']) + ' (lovestorm : Deadly Weapon).')
P('')
P('## Sideboards adverses : ce qui **pourrait** entrer contre Akali')
P('**Lecture** d’après le texte des cartes, pas un plan observé. 2 listes par légende (les mieux classées avec liste publiée) : (2) = dans les deux.')
P('E = anti-équipement · F = anti-Fury/Calm · C = contre-sort/protection · R = retrait/combat · M = attaque de la main.')
P('Non retenus (leur texte vise un autre domaine qu’Akali) : Decree of Insight (Body), Unity (Chaos), Strength (Mind). Les cartes hors catégories sont dans `meta.json`.')
P('« Mieux classées » = place brute : Kai’Sa, Lillia, Riven, Draven viennent en partie de Baltimore (65 joueurs) ; Diana, Kennen, Azir en partie de Qingdao.')
P('')
P('| Légende (listes) | Candidats contre Akali |')
P('|---|---|')
for a, x in adv.items():
    qui = ' ; '.join(f"{l['tournoi']} {l['place'].lstrip('0')}" for l in x['listes'])
    groupes = []
    for lettre, r in zip('EFCRM', ROLES):
        v = [f"{c} ({d['listes']})" if d['listes'] > 1 else c for c, d in sorted(x['sideboard'].items(), key=lambda i: -i[1]['listes']) if d['role_contre_akali'] == r]
        if v:
            groupes.append(f"**{lettre}** {', '.join(v)}")
    P(f"| {a.split(',')[0]} ({qui}) | {' · '.join(groupes) or '–'} |")
P('')
P('## Limites')
P('- Aucune donnée de match-up (qui bat qui) : **on ne sait pas** ce qui bat Akali.')
P('- Part de victoires par légende : mélange niveau des joueurs, listes et match-ups.')
P('- Listes chinoises (Qingdao) utilisées pour Diana, Kennen, Azir : autre méta possible.')
P(f"- Sideboards à 9 cartes dans {sum(1 for l in listes if l['tailles']['sideboard'] != 10)} listes (telles que publiées).")
open(os.path.join(meta.ICI, 'meta.md'), 'w', encoding='utf-8', newline='\n').write('\n'.join(M) + '\n')
print(len(M), 'lignes')
