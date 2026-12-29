#!/usr/bin/env python3
"""Dessins de Sehuy, l'ours de la table (l'adversaire joué par l'IA, 2026-12-24).

    python3 sehuy/dessin.py      # refait decors/sehuy-*.webp (demande Playwright et Pillow)
    python3 sehuy/dessin.py 9    # seulement le niveau 9

Un ours découpé dans la nuit : formes tracées à la main (points ci-dessous, courbe lisse), remplies d'un lavis de nuit
(decors/encre-ours.webp, peint par ../aquarelle.py), bords un peu mordus. Pas d'image générée. Étoiles allumées = niveau de l'IA :
les 7 de la casserole, puis Alcor, la petite, au niveau 8, puis la Polaire au niveau 9 (Expert) et Kochab, l'autre bout de
la Petite Ourse, au niveau 10 (Maître). Trois âges : ourson (1-2), ours (3-5), grand ours (6-10).
Toujours DANS l'estampe (2026-12-24, « on dirait qu'il flotte ») : pattes enfoncées dans la neige, ombre au sol, traces depuis la coupole,
sombre contre l'horizon clair ; jamais posé en plein ciel ni sur un fond uni.
Produit, par niveau : sehuy-<n>-menu.webp (calque transparent, mêmes dimensions que menu.webp, à superposer exactement),
-<calme|pense|clos> (portrait devant l'horizon), -estampe (fin de partie, 5:7), -scene (choix du niveau, 5:2), -tete (sans fond)."""
import os, random, subprocess, sys, tempfile
ICI = os.path.dirname(os.path.abspath(__file__)); DECORS = os.path.join(ICI, "..", "decors")
PAP, PALE, NUIT = "#e9e3d0", "#4a7f9c", "#071529"


def B(P, ferme=True):
    """Courbe lisse passant par les points ; un 3e élément marque un angle vif."""
    n = len(P); d = f"M{P[0][0]:.1f} {P[0][1]:.1f}"; vif = [len(p) > 2 for p in P]
    for i in range(n if ferme else n - 1):
        a, b, c, e = P[(i - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]
        if not ferme:
            a = b if i == 0 else a
            e = c if i == n - 2 else e
        c1 = b if vif[i] else (b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6)
        c2 = c if vif[(i + 1) % n] else (c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6)
        d += f"C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {c[0]:.1f} {c[1]:.1f}"
    return d + ("Z" if ferme else "")


def plein(P, c, o=""): return f'<path d="{B(P)}" fill="{c}" {o}/>'
def trait(P, w=2.6, c=NUIT): return f'<path d="{B(P, False)}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round"/>'


def etoiles(L, al, n, k=1.0, f=5.0, pol=None, ko=(-14, -48)):
    r = (4.2, 3.6, 4, 3.4, 3.4, 4.2, 4.6); m = min(n, 7)
    s = f'<polyline points="{" ".join(f"{x},{y}" for x, y in L[:m])}" fill="none" stroke="{PAP}" stroke-opacity=".5" stroke-width="{1.2 * k}"/>' if m > 1 else ""
    s += "".join(f'<circle cx="{x}" cy="{y}" r="{r[i] * k if i < m else 1.7 * k:.1f}" fill="{PAP if i < m else PALE}"/>' for i, (x, y) in enumerate(L))
    s += f'<circle cx="{al[0]}" cy="{al[1]}" r="{(2.7 if n >= 8 else 1.4) * k:.1f}" fill="{PAP if n >= 8 else PALE}"/>'
    if n >= 9:
        # la Polaire, dans le prolongement Merak -> Dubhe (les deux dernières de la casserole) ; f = distance en écarts Merak-Dubhe
        # (5 dans le ciel réel, raccourcie là où le cadre la couperait)
        # pol = place imposée dans le ciel, sans pointillé (ours dressé : le prolongement tomberait sur la coupole blanche)
        (mx, my), (dx, dy) = L[5], L[6]; x, y = pol or (dx + f * (dx - mx), dy + f * (dy - my))
        if not pol: s += f'<path d="M{dx} {dy}L{x} {y}" stroke="{PAP}" stroke-opacity=".45" stroke-width="{1.2 * k}" stroke-dasharray="{2 * k} {6 * k}"/>'
        s += f'<circle cx="{x}" cy="{y}" r="{5 * k:.1f}" fill="{PAP}" stroke="{NUIT}" stroke-width="{1.4 * k}"/>'
        if n >= 10:   # Kochab, reliée à la Polaire (ko = écart entre les deux ; à l'horizontale là où le cadre la couperait)
            u, v = x + ko[0] * k, y + ko[1] * k
            s += f'<path d="M{x} {y}L{u} {v}" stroke="{PAP}" stroke-opacity=".5" stroke-width="{1.2 * k}"/><circle cx="{u}" cy="{v}" r="{4.4 * k:.1f}" fill="{PAP}" stroke="{NUIT}" stroke-width="{1.4 * k}"/>'
    return s


# --- marche, profil gauche, repère 640 x 420 : corps et pattes proches, pattes du fond, casserole
MARCHE = [(44,222),(46,208),(60,200),(82,194),(98,180),(116,164),(134,155),(143,140),(158,133),(172,140),(175,154),(196,146),(224,120),(262,100),(300,102),(346,114),(396,106),(446,104),(488,122),(514,160),(522,206),(520,246),(512,284),(514,318),(518,340),(512,354,0),(452,354,0),(440,346),(446,334),(458,322),(458,296),(444,268),(414,252),(372,258),(326,262),(292,258),(272,270),(262,300),(258,330),(256,346),(250,354,0),(188,354,0),(177,346),(184,334),(198,324),(204,294),(200,262),(188,240),(170,236),(150,244),(124,250),(96,250),(70,246),(52,238)]
FOND = [[(140,230),(150,262),(146,296),(134,322),(118,334),(112,346),(120,354,0),(174,354,0),(180,342),(186,310),(200,270),(214,240)],[(352,240),(366,272),(368,302),(358,326),(342,336),(336,346),(344,354,0),(398,354,0),(404,342),(408,312),(426,280),(440,250)]]
DIP = [(206,196),(254,168),(302,160),(352,176),(366,222),(452,214),(462,156)]; ALCOR = (264,154)

# --- dressé, profil gauche, repère 340 x 570
DEBOUT = [(66,112),(70,99),(87,92),(108,86),(124,73),(141,64),(156,61),(160,44),(175,35),(190,43),(195,59),(224,72),(268,104),(302,152),(322,214),(332,284),(334,352),(326,416),(314,466),(316,516),(326,547),(320,562,0),(224,562,0),(212,552),(220,540),(238,528),(240,494),(226,458),(196,432),(162,396),(142,346),(138,300),(146,262),(128,262),(104,280),(78,300),(56,304),(42,294),(44,276),(62,262),(84,242),(104,216),(120,192),(128,168),(112,156),(88,146),(70,131)]
FDEB = [[(152,186),(124,180),(98,162),(76,136),(60,122),(44,122),(36,136),(44,154),(66,180),(94,206),(130,228)],[(158,390),(148,440),(154,490),(146,524),(126,538),(118,550),(126,562,0),(204,562,0),(222,530),(232,470),(234,410)]]
DD = [(216,126),(252,166),(270,216),(264,272),(208,304),(218,398),(288,390)]; DA = (268,156)

# --- portraits de face, repère 300 x 300 (moitié gauche, l'autre est son reflet)
def miroir(P): return P + [(300 - p[0], p[1], *p[2:]) for p in reversed(P) if p[0] != 150]
AGES = {
    # tête, oreille (creux), mufle, truffe, œil (centre x, y), bouche (y), écart, étoiles
    "ourson": dict(tete=[(150,84),(120,86),(100,92),(92,72),(74,60),(54,66),(48,86),(58,106),(70,114),(60,138),(56,166),(62,194),(80,216),(64,240),(54,270),(50,300,0)], oreille=[(62,86),(68,74),(80,74),(86,86),(76,98),(66,98)],
        mufle=[(150,170),(128,176),(116,194),(118,212),(134,226),(150,229)], truffe=[(150,176),(136,178),(132,186),(140,196),(150,200)], oeil=(108,164,.95), bouche=(200,212,9)),
    "ours": dict(tete=[(150,54),(118,58),(96,68),(87,49),(67,40),(47,50),(42,74),(54,95),(49,122),(46,150),(52,182),(34,212),(18,252),(8,300,0)], oreille=[(57,72),(62,58),(74,56),(82,67),(73,81),(63,84)],
        mufle=[(150,142),(124,149),(107,170),(107,196),(124,216),(150,222)], truffe=[(150,150),(131,153),(125,163),(135,177),(150,183)], oeil=(96,132,1), bouche=(183,197,12)),
    "grand": dict(tete=[(150,40),(120,43),(98,54),(88,40),(70,34),(54,42),(50,62),(60,82),(50,106),(42,136),(40,166),(24,190),(8,222),(-6,262),(-10,300,0)], oreille=[(62,60),(66,49),(76,47),(84,57),(76,69),(67,71)],
        mufle=[(150,136),(122,142),(102,164),(98,196),(114,222),(150,232)], truffe=[(150,142),(127,145),(119,157),(131,173),(150,179)], oeil=(90,120,1.08), bouche=(179,200,17)),
}
PS = [(66,274),(96,258),(126,256),(156,262),(170,287),(222,281),(232,251)]; PA = (103,247)


def age(n): return "ourson" if n <= 2 else "ours" if n <= 5 else "grand"


def portrait(n, humeur, fond=True):
    a = AGES[age(n)]; ox, oy, k = a["oeil"]; dur = age(n) == "grand"; o = ""
    for s, x in ((1, ox), (-1, 300 - ox)):
        q = lambda P: [(x + s * u * k, oy + v * k) for u, v in P]
        if humeur == "clos": o += trait(q([(0, 2), (10, 7), (21, 2)]), 3.2, PAP)
        elif humeur == "pense": o += plein(q([(0, 4), (10, 3), (21, 5), (18, 10), (9, 11), (2, 8)]), PAP) + f'<circle cx="{x + s * 11 * k}" cy="{oy + 8 * k}" r="2.6" fill="{NUIT}"/>'
        elif dur: o += plein(q([(-3, -7), (10, -3), (24, 5), (17, 8), (5, 4)]), PAP) + f'<circle cx="{x + s * 12 * k}" cy="{oy + 2 * k}" r="2.5" fill="{NUIT}"/>' + trait(q([(-7, -13), (8, -10), (26, 0)]), 4.5)
        else: o += plein(q([(0, 0), (9, -6), (19, -3), (20, 2), (9, 4)]), PAP) + f'<circle cx="{x + s * 11 * k}" cy="{oy - k}" r="2.7" fill="{NUIT}"/>'
    y0, y1, e = a["bouche"]
    # bouche : ourson et ours presque droite, grand ours coins tombants ; pas de sourire de peluche
    b = trait([(150, y0), (150, y1)], 3) + trait([(150 - 2 * e, y1 + (8 if dur else 3)), (150 - e, y1 + (2 if dur else 3)), (150, y1), (150 + e, y1 + (2 if dur else 3)), (150 + 2 * e, y1 + (8 if dur else 3))], 3)
    oreilles = "".join(plein(P, NUIT, 'fill-opacity=".8"') for P in (a["oreille"], [(300 - x, y) for x, y in a["oreille"]]))
    tete = B(miroir(a["tete"]))
    return ((aube(930, 520, 300 / 250, 672) if fond else "") + f'<g filter="url(#bois)"><path d="{tete}" fill="url(#ciel2)" stroke="#040c1a" stroke-width="3"/>{oreilles}'
            f'{plein(miroir(a["mufle"]), PALE, "fill-opacity=" + chr(34) + ".5" + chr(34))}{plein(miroir(a["truffe"]), NUIT)}{b}{o}</g>' + etoiles(PS, PA, n))


OURSON = [(34,116),(36,104),(50,98),(68,92),(82,78),(92,68),(92,52),(104,42),(120,46),(128,60),(146,74),(172,104),(192,142),(204,182),(202,214),(210,230),(204,242,0),(118,242,0),(112,232),(126,222),(134,208),(124,194),(116,216),(110,242,0),(66,242,0),(60,232),(74,220),(84,196),(88,168),(90,148),(76,144),(56,140),(40,130)]
FO = [[(96,160),(92,200),(86,222),(94,242,0),(128,242,0),(130,200)]]
DO = [(142,116),(154,128),(164,142),(172,160),(160,172),(176,200),(190,188)]


def horizon(x, y, k): return f'<image href="menu.webp" x="{-x * k:.1f}" y="{-y * k:.1f}" width="{1200 * k:.1f}" height="{770 * k:.1f}" preserveAspectRatio="none"/>'


def aube(x, y, k, sol):
    """Horizon cadré, avec le dégradé pâle au ras du sol des estampes (bokashi) : la silhouette sombre s'y détache, même à 44 px."""
    h = (sol - y) * k
    return (f'<defs><linearGradient id="aube" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f95ac" stop-opacity=".25"/><stop offset=".75" stop-color="#a9c0bf" stop-opacity=".8"/><stop offset="1" stop-color="#d3d6cb" stop-opacity=".95"/></linearGradient></defs>'
            + horizon(x, y, k) + f'<rect width="300" height="{h:.0f}" fill="url(#aube)"/><path d="M0 {h - 5:.0f}C80 {h - 14:.0f} 190 {h + 2:.0f} 300 {h - 9:.0f}V300H0Z" fill="#e2dfd2"/>')


# --- l'ours dans l'estampe (repère 1200 x 770) : la neige avale le bas des pattes par un masque irrégulier, donc la neige qu'on voit
# devant lui est celle du décor
SOMBRE = "#040c1a"
def neige(P, w): return f'<path d="{B(P, False)}" fill="none" stroke="#d9dbd3" stroke-width="{w}" stroke-linecap="round" stroke-opacity=".8"/>'


def pose(nom, corps, fond, detail, ciel, tx, ty, k, sol, ombres, rot=0.0):
    r = random.Random(5); x0, x1 = min(p[0] for p in corps + sum(fond, [])) - 60, max(p[0] for p in corps + sum(fond, [])) + 60
    x, bord = x0, []
    while x < x1: bord.append((x, sol - r.random() * 9)); x += 9 + r.random() * 13
    masque = f'<mask id="m{nom}" maskUnits="userSpaceOnUse" x="{x0}" y="-80" width="{x1 - x0}" height="{sol + 90}"><path d="M{x0} -80H{x1}V{sol}L' + " L".join(f"{a:.0f} {b:.0f}" for a, b in reversed(bord)) + 'Z" fill="#fff"/></mask>'
    # neige repoussée au pied de chaque patte, puis ombre couchée qui part de dessous
    o = "".join(f'<path d="{B(P)}" fill="#6b7c8f" fill-opacity=".6"/>' for P in ombres)
    f = "".join(plein(P, SOMBRE) for P in fond)
    return (f'<defs>{masque}</defs><g transform="translate({tx},{ty}) rotate({rot}) scale({k})"><g filter="url(#fin)">{o}</g>'
            f'<g mask="url(#m{nom})"><g filter="url(#bois)">{f}<path d="{B(corps)}" fill="url(#{ciel})" stroke="{SOMBRE}" stroke-width="2.4"/>{detail}</g></g>{ciel_etoiles[nom]}</g>')


ciel_etoiles = {}


def ourson(n, tx=0, ty=0, k=1.0):
    d = plein([(74,108),(80,102),(88,106),(81,111)], PAP) + plein([(32,113),(35,103),(46,99),(54,104),(50,112),(41,117)], SOMBRE) + trait([(102,62),(105,53),(113,53),(118,61)], 3, SOMBRE) + trait([(134,206),(150,184),(178,180)], 2, SOMBRE) + neige([(134,64),(150,77),(164,92)], 2.4) + neige([(96,46),(106,42),(116,44)], 2)
    ciel_etoiles["o"] = etoiles(DO, (150,114), n, .85)
    return pose("o", OURSON, FO, d, "nuit", tx, ty, k, 237, [[(66,238),(120,232),(210,236),(290,243),(220,250),(110,248)]])


def marche(n, tx=0, ty=0, k=1.0, rot=-2.2):
    d = (plein([(112,190),(118,186),(125,189),(118,192)], PAP) + plein([(43,218),(46,207),(58,203),(66,207),(62,216),(52,222)], SOMBRE) + trait([(58,232),(76,233),(96,230)], 2.2, SOMBRE) + trait([(150,152),(153,143),(161,142),(165,150)], 3, SOMBRE)
         + trait([(262,264),(236,250),(222,224)], 2, SOMBRE) + trait([(414,254),(436,238),(446,210)], 2, SOMBRE)
         + neige([(228,120),(246,108),(264,102),(284,102)], 2.6) + neige([(398,108),(422,106),(448,106),(470,114)], 2.4) + neige([(100,181),(112,170)], 1.6) + neige([(148,136),(158,134)], 1.8))
    ciel_etoiles["m"] = etoiles(DIP, ALCOR, n, f=1.1, ko=(50, 8))
    return pose("m", MARCHE, FOND, d, "nuit", tx, ty, k, 344, [[(112,342),(150,338),(200,341),(262,340),(330,349),(250,356),(150,353)], [(334,342),(380,338),(440,341),(520,340),(604,350),(520,357),(400,354)], [(262,349),(380,344),(520,350),(420,356),(300,355)]], rot)


def debout(n, tx=0, ty=0, k=1.0):
    d = plein([(113,100),(119,95),(128,99),(120,103)], PAP) + plein([(65,108),(68,97),(81,93),(90,97),(86,106),(75,112)], SOMBRE) + trait([(82,126),(98,130),(116,126)], 2.4, SOMBRE) + trait([(168,64),(169,53),(177,51),(183,59)], 3, SOMBRE) + neige([(204,63),(226,74),(250,91)], 2.6) + neige([(166,38),(176,36),(186,40)], 2)
    ciel_etoiles["d"] = etoiles(DD, DA, n, pol=(296, 66))
    return pose("d", DEBOUT, FDEB, d, "nuit", tx, ty, k, 550, [[(118,548),(200,542),(330,546),(470,556),(360,564),(180,562)]])


def traces(P, r0, r1):
    s = ""
    for i, (x, y) in enumerate(P):
        r = r0 + (r1 - r0) * i / (len(P) - 1); y += r * (.45 if i % 2 else -.45)
        s += f'<ellipse cx="{x}" cy="{y:.1f}" rx="{r:.1f}" ry="{r * .36:.1f}" fill="#7c8a98" fill-opacity=".8"/><ellipse cx="{x + r * .1:.1f}" cy="{y + r * .22:.1f}" rx="{r * .8:.1f}" ry="{r * .2:.1f}" fill="#efece0" fill-opacity=".85"/>'
    return f'<g filter="url(#fin)">{s}</g>'


def dans_estampe(n):
    """Sehuy sur la neige, à gauche de la coupole ; plus le niveau monte, plus il est grand et proche."""
    a = age(n)
    if a == "ourson": return traces([(872,667),(862,676),(848,684),(832,690),(816,695)], 2.4, 4) + ourson(n, 690, 602, .5)
    if a == "ours": return traces([(872,667),(878,676),(876,686),(864,695),(848,702),(832,708)], 2.6, 5.5) + marche(n, 520, 525, .56)
    return traces([(872,667),(886,675),(895,686),(896,698),(888,710),(872,720)], 2.8, 7.5) + marche(n, 428, 468, .8)


def motif(i, x, y, w, h): return f'<pattern id="{i}" patternUnits="userSpaceOnUse" x="-40" y="-40" width="1000" height="900"><image href="encre-ours.webp" x="{x}" y="{y}" width="{w}" height="{h}" preserveAspectRatio="none"/></pattern>'


def bruit(i, f, o, g, e): return f'<filter id="{i}" x="-6%" y="-20%" width="112%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="{f}" numOctaves="{o}" seed="{g}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="{e}"/></filter>'
DEFS = "<defs>" + motif("nuit", -40, -40, 1000, 800) + motif("ciel2", -60, -100, 800, 640) + bruit("bois", ".035 .05", 3, 4, 4.5) + bruit("fin", ".07", 2, 7, 3) + "</defs>"
# vues : largeur et hauteur du repère, taille de l'image, dessin, fond transparent
VUES = {f"sehuy-{n}-{h}": (300, 300, 420, 420, portrait(n, h), False) for n in range(1, 11) for h in ("calme", "pense", "clos")}
for _n in range(1, 11):
    VUES[f"sehuy-{_n}-menu"] = (1200, 770, 2100, 1348, dans_estampe(_n), True)
    # tête seule, pour l'imprimer dans le bouton « Jouer » du téléphone
    VUES[f"sehuy-{_n}-tete"] = (300, 300, 260, 260, portrait(_n, "calme", False), True)
    # choix du niveau : la même scène, cadrée large (5:2), l'ours entier et la coupole ; un ourson y reste petit
    VUES[f"sehuy-{_n}-scene"] = (600, 240, 1000, 400, f'<g transform="translate(-400,-514)">{horizon(0, 0, 1)}{dans_estampe(_n)}</g>', False)
    _f = ourson(_n, 700, 594, .52) if _n <= 2 else marche(_n, 652, 566, .43) if _n <= 5 else debout(_n, 690, 432, .5)
    VUES[f"sehuy-{_n}-estampe"] = (275, 385, 800, 1120, f'<g transform="translate(-660,-385)">{horizon(0, 0, 1)}{_f}</g>', False)

RENDU = """import { createRequire } from "node:module"; import { existsSync, readFileSync } from "node:fs";
const G = "/opt/node22/lib/node_modules/playwright/index.mjs", { chromium } = await import(process.env.PW_MODULE || (existsSync(G) ? G : "playwright"));
const b = await chromium.launch({ args: ["--allow-file-access-from-files"] }); const d = process.argv[2];
for (const v of JSON.parse(readFileSync(d + "/v.json"))) { const p = await b.newPage({ viewport: { width: v.w, height: v.h } }); await p.goto("file://" + d + "/" + v.n + ".html"); await p.waitForTimeout(60); await p.screenshot({ path: d + "/" + v.n + ".png", omitBackground: v.t }); await p.close(); }
await b.close();"""


def rendre(niveaux=()):
    """Refait les images des niveaux demandés (tous par défaut)."""
    vues = {n: v for n, v in VUES.items() if not niveaux or n.split("-")[1] in niveaux}
    import json, shutil
    from PIL import Image
    with tempfile.TemporaryDirectory() as t:
        for f in ("menu.webp", "encre-ours.webp"): shutil.copy(os.path.join(DECORS, f), t)
        for n, (vw, vh, w, h, s, _) in vues.items():
            open(f"{t}/{n}.html", "w").write(f'<body style="margin:0"><svg width="{w}" height="{h}" viewBox="0 0 {vw} {vh}" style="display:block">{DEFS}{s}</svg>')
        json.dump([dict(n=n, w=v[2], h=v[3], t=v[5]) for n, v in vues.items()], open(f"{t}/v.json", "w"))
        open(f"{t}/r.mjs", "w").write(RENDU); subprocess.run(["node", f"{t}/r.mjs", t], check=True)
        k = 0
        for n in vues:
            f = os.path.join(DECORS, n + ".webp"); Image.open(f"{t}/{n}.png").convert("RGBA" if VUES[n][5] else "RGB").save(f, quality=82, method=6); k += os.path.getsize(f)
        print(f"{len(vues)} images, {k // 1024} Ko")


if __name__ == "__main__":
    rendre(sys.argv[1:])
