"""Classements riftwatch.gg -> meta.json (+ choix des listes à télécharger). Usage : python -I -X utf8 meta/meta.py"""
import re, glob, html, json, os, collections

ICI = os.path.dirname(os.path.abspath(__file__))
RW = os.path.join(ICI, '..', 'rw')
ORDRE = ['budapest-showdown', 'manila-showdown', 'runes-rift-9k', 'qingdao', 'convergence-v', 'las-vegas',
         'sao-paulo', 'riftbound-10-000', 'origins-korea', 'osijek', 'taiwan']
NOMS = ['Budapest', 'Manille', '9K Anniversary', 'Qingdao', 'Convergence V', 'Las Vegas RC', 'São Paulo',
        'Baltimore 10K', 'Korea Major', 'Osijek', 'Taïwan RQ']
ASIE = ('Korea Major', 'Taïwan RQ')


def texte(x):
    return html.unescape(re.sub(r'<[^>]+>', '', x)).strip()


def lire(chemin):
    s = open(chemin, encoding='utf-8').read()
    joueurs = int(re.search(r'>Players<.*?(\d[\d,]*)<', s).group(1).replace(',', '')) if re.search(r'>Players<.*?(\d[\d,]*)<', s) else None
    # distribution de tout le champ (« N decks recorded of M players »)
    champ, enreg = collections.Counter(), None
    m = re.search(r'(\d[\d,]*) decks recorded of (\d[\d,]*) players', s)
    if m:
        enreg, joueurs = (int(v.replace(',', '')) for v in m.groups())
        t = re.sub(r'<[^>]+>', '\n', s[m.end():m.end() + 60000])
        t = [html.unescape(x.strip()) for x in t.split('\n') if x.strip()]
        i = t.index('By Legend') + 1
        while sum(champ.values()) < enreg and i + 2 < len(t):
            if t[i].startswith('Show the other'):
                i += 1
                continue
            if not t[i + 2].isdigit():
                break
            champ[t[i] + ', ' + t[i + 1]] += int(t[i + 2])
            i += 3
    courts = collections.defaultdict(set)
    for l in champ:
        courts[l.split(', ')[0]].add(l)

    lignes, doublons = {}, 0
    table = re.search(r'<table class="data-table tournament-standings[^"]*"[^>]*>.*?</table>', s, re.S).group(0)
    for tr in re.findall(r'<tr>(.*?)</tr>', table, re.S):
        cols = re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S)
        if len(cols) < 3 or 'standing-legend' not in cols[2]:
            continue
        rec = next((texte(c) for c in cols[3:] if re.fullmatch(r'\d+-\d+-\d+', texte(c))), None)
        lien = re.search(r'href="(/decks/[^"]+/)"', tr)
        place = texte(cols[0])
        j = {'place': place, 'joueur': texte(cols[1]), 'legende': texte(cols[2]), 'score': rec,
             'liste': lien.group(1) if lien else None, 'table': True}
        lignes[int(place) if place.isdigit() else (place, j['joueur'])] = j
    for li in re.findall(r'<li[^>]*><(?:div|a [^>]*)><b>#\d+</b><span>.*?</li>', s, re.S):
        m = re.search(r'<b>#(\d+)</b><span>(.*?)</span><span class="muted">(.*?)</span>', li, re.S)
        place = int(m.group(1))
        leg, _, rec = texte(m.group(3)).partition(' · ')
        lien = re.search(r'href="(/decks/[^"]+/)"', li)
        if place in lignes:
            doublons += 1
            if not lignes[place]['liste'] and lien:
                lignes[place]['liste'] = lien.group(1)
            continue
        lignes[place] = {'place': str(place), 'joueur': texte(m.group(2)), 'legende': leg,
                         'score': rec or None, 'liste': lien.group(1) if lien else None, 'table': False}
    # nom court -> nom complet
    for l in lignes.values():
        if ', ' in l['legende']:
            courts[l['legende'].split(', ')[0]].add(l['legende'])
    return {'joueurs': joueurs, 'listes_enregistrees': enreg, 'champ': dict(champ), 'courts': courts,
            'lignes': list(lignes.values()), 'doublons_ignores': doublons}


def charger():
    res = []
    for cle, nom in zip(ORDRE, NOMS):
        t = lire(glob.glob(os.path.join(RW, cle + '*.html'))[0])
        t['nom'] = nom
        res.append(t)
    courts = collections.defaultdict(set)
    for t in res:
        for k, v in t['courts'].items():
            courts[k] |= v
    ambigus = {k: sorted(v) for k, v in courts.items() if len(v) > 1}
    for t in res:
        loc = t.pop('courts')
        for l in t['lignes']:
            if ', ' not in l['legende']:
                v = loc.get(l['legende']) or courts.get(l['legende']) or set()
                if len(v) == 1:
                    l['legende'] = next(iter(v))
    for t in res:
        for l in t['lignes']:
            if l['legende'].split(', ')[0] in ambigus:
                l['complet'] = l['legende'] if ', ' in l['legende'] else None
                l['legende'] = l['legende'].split(', ')[0] + ' (2 légendes confondues)'
    return res, ambigus


if __name__ == '__main__':
    res, ambigus = charger()
    print('ambigus', ambigus)
    for t in res:
        L = t['lignes']
        nb = sum(1 for l in L if l['score'])
        ak = [l for l in L if l['legende'].startswith('Akali')]
        vus = collections.Counter(l['legende'] for l in L)
        ecart = sum(abs(vus[k] - v) for k, v in t['champ'].items())
        non = sorted({l['legende'] for l in L if ', ' not in l['legende']})
        print(f"{t['nom']}: joueurs {t['joueurs']} enreg {t['listes_enregistrees']} champ {sum(t['champ'].values())} lignes {len(L)} scores {nb} doublons {t['doublons_ignores']} "
              f"ecart {ecart} akali champ {t['champ'].get('Akali, Rogue Assassin')} lignes {len(ak)} listes {sum(1 for l in ak if l['liste'])} non_resolus {non[:8]}")
