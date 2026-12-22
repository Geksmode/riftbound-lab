"""Télécharge (cache meta/html, 1 requête/s) et convertit les listes. Usage : python -I -X utf8 meta/decks.py"""
import os, re, html, sys, time, json, subprocess, unicodedata
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import meta

ADVERSES = ['Vex', 'Evelynn', 'Nasus', 'Rengar', "Kai'Sa", 'LeBlanc', 'Diana', 'Mordekaiser', 'Lillia', 'Irelia', 'Kennen',
            'Master Yi, Wuju Bladesman', 'Azir', 'Fiora', "Rek'Sai", 'Sett', 'Ornn', 'Riven', 'Draven']
CACHE, SORTIE = os.path.join(meta.ICI, 'html'), os.path.join(meta.ICI, 'listes')


def rang(place):
    return int(re.search(r'\d+', place).group(0))


def choisir(res):
    cand = []
    for t in res:
        slug_date = {}
        for l in t['lignes']:
            if l['liste']:
                cand.append(dict(l, tournoi=t['nom'], joueurs=t['joueurs']))
    akali = [c for c in cand if c['legende'].startswith('Akali')]
    adverses = {}
    for a in ADVERSES:
        v = [c for c in cand if (c.get('complet') == a if ',' in a else c['legende'].split(', ')[0] == a)]
        v.sort(key=lambda c: (rang(c['place']), -c['joueurs']))
        adverses[a] = v[:2]
    return akali, adverses


def telecharger(lien):
    f = os.path.join(CACHE, lien.strip('/').split('/')[-1] + '.html')
    if not os.path.exists(f):
        time.sleep(1)
        r = subprocess.run(['curl', '-sS', '-A', 'Mozilla/5.0', '-o', f + '.tmp', '-w', '%{http_code}',
                            'https://riftwatch.gg' + lien], capture_output=True, text=True)
        if r.stdout != '200':
            sys.exit(f'arrêt : {lien} -> {r.stdout} {r.stderr}')
        os.replace(f + '.tmp', f)
    return open(f, encoding='utf-8').read()


def analyser(s):
    d = {k: {} for k in ('legend', 'champion', 'main', 'runes', 'battlefields', 'sideboard')}
    textes = {}
    for attrs, corps in re.findall(r'<li data-study-entry ([^>]*)>(.*?)</li>', s, re.S):
        sec = html.unescape(re.search(r'data-study-section="([^"]*)"', attrs).group(1))
        n = int(re.search(r'data-study-quantity="(\d+)"', attrs).group(1))
        nom = html.unescape(re.search(r'class="deck-study-name">(.*?)<', corps, re.S).group(1)).strip()
        meta_c = html.unescape(re.sub(r'<[^>]+>', '', re.search(r'class="deck-study-card-meta[^"]*">(.*?)</span>', corps, re.S).group(1)))
        cle = {'Main Deck': 'main', 'Runes': 'runes', 'Battlefields': 'battlefields', 'Sideboard': 'sideboard'}.get(sec)
        if cle is None:
            cle = {'Legend': 'legend', 'Champion': 'champion', 'Rune Pool': 'runes'}.get(sec)
        if cle is None:
            if sec != 'Legend and champion':
                sys.exit('section inconnue ' + sec)
            cle = 'legend' if meta_c.rstrip().endswith('Legend') else 'champion'
        d[cle][nom] = d[cle].get(nom, 0) + n
        rech = re.search(r'data-study-search="([^"]*)"', attrs)
        if rech:
            textes[nom] = ' '.join(html.unescape(rech.group(1)).split())
    return d, textes


def ascii_(x):
    x = unicodedata.normalize('NFKD', x).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', x.lower()).strip('-')


def ecrire(c, d):
    s = telecharger(c['liste'])
    m = re.search(r'(\d{4}-\d{2}-\d{2})', c['liste'])
    dates = {'Las Vegas RC': '2026-12-11'}
    date = m.group(1) if m else dates.get(c['tournoi'], 'inconnue')
    nom = f"{ascii_(c['legende'].split(', ')[0].split(' (')[0])}_{ascii_(c['joueur']) or 'joueur'}_{ascii_(c['tournoi'])}_{rang(c['place'])}.txt"
    e = [f"# legend: {next(iter(d['legend']), c['legende'])}", f"# player: {c['joueur']}", f"# event: {c['tournoi']}",
         f"# date: {date}", f"# placement: {rang(c['place'])}", f"# players: {c['joueurs']}",
         f"# record: {c['score'] or 'inconnu'}", f"# url: https://riftwatch.gg{c['liste']}",
         '# source: riftwatch.gg (page de la liste)', '# note: tournoi joué avec la ban list du 2026-11-23']
    for k in ('legend', 'champion', 'main', 'runes', 'battlefields', 'sideboard'):
        e.append(f'[{k}]')
        e += [f'{n} {x}' for x, n in d[k].items()]
    open(os.path.join(SORTIE, nom), 'w', encoding='utf-8', newline='\n').write('\n'.join(e) + '\n')
    return nom


def tout():
    os.makedirs(CACHE, exist_ok=True)
    os.makedirs(SORTIE, exist_ok=True)
    res = meta.charger()[0]
    akali, adverses = choisir(res)
    textes, listes = {}, []
    for groupe, c in [('Akali', c) for c in akali] + [(a, c) for a, v in adverses.items() for c in v]:
        d, t = analyser(telecharger(c['liste']))
        textes.update(t)
        tailles = {k: sum(v.values()) for k, v in d.items()}
        listes.append(dict(c, groupe=groupe, cartes=d, tailles=tailles, fichier=ecrire(c, d)))
    return res, listes, textes, adverses


if __name__ == '__main__':
    res, listes, textes, adverses = tout()
    import collections
    print(len(listes), collections.Counter((l['groupe'] == 'Akali') for l in listes))
    print(collections.Counter(tuple(sorted(l['tailles'].items())) for l in listes))
    for a, v in adverses.items():
        print(a, [(c['tournoi'], c['place']) for c in v])
