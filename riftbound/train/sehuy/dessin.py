#!/usr/bin/env python3
"""Dessins de Sehuy, l'ours de la table (l'adversaire joué par l'IA, 2026-12-24).

    python3 sehuy/dessin.py      # refait decors/sehuy-*.webp (demande Playwright et Pillow)

Un ours découpé dans la nuit : formes tracées à la main (points ci-dessous, courbe lisse), remplies avec le ciel de l'estampe du menu
(decors/menu.webp), bords un peu mordus comme une gravure sur bois. Pas d'image générée. Étoiles allumées = niveau de l'IA :
les 7 de la casserole, puis Alcor, la petite, au niveau 8. Trois âges : ourson (1-2), ours (3-5), grand ours (6-8).
Produit : sehuy-<niveau>-<calme|pense|clos>.webp (portrait) et sehuy-<niveau>-estampe.webp (fin de partie). Le menu dessine
Sehuy lui-même (SEHUY_CIEL dans src.html, mêmes points : MARCHE, FOND, DIP, ALCOR)."""
import os, subprocess, sys, tempfile
ICI = os.path.dirname(os.path.abspath(__file__)); DECORS = os.path.join(ICI, "..", "decors")
PAP, PALE, NUIT, FONDP = "#e9e3d0", "#3f7390", "#071529", "#cfd0c6"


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


def etoiles(L, al, n, k=1.0):
    r = (4.2, 3.6, 4, 3.4, 3.4, 4.2, 4.6); m = min(n, 7)
    s = f'<polyline points="{" ".join(f"{x},{y}" for x, y in L[:m])}" fill="none" stroke="{PAP}" stroke-opacity=".5" stroke-width="{1.2 * k}"/>' if m > 1 else ""
    s += "".join(f'<circle cx="{x}" cy="{y}" r="{r[i] * k if i < m else 1.7 * k:.1f}" fill="{PAP if i < m else PALE}"/>' for i, (x, y) in enumerate(L))
    return s + f'<circle cx="{al[0]}" cy="{al[1]}" r="{(2.7 if n >= 8 else 1.4) * k:.1f}" fill="{PAP if n >= 8 else PALE}"/>'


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


def portrait(n, humeur):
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
    return (f'<rect width="300" height="300" fill="{FONDP}"/><g filter="url(#bois)"><path d="{tete}" fill="url(#ciel2)" stroke="{NUIT}" stroke-width="3"/>{oreilles}'
            f'{plein(miroir(a["mufle"]), PALE, "fill-opacity=" + chr(34) + ".5" + chr(34))}{plein(miroir(a["truffe"]), NUIT)}{b}{o}</g>' + etoiles(PS, PA, n))


OURSON = [(34,116),(36,104),(50,98),(68,92),(82,78),(92,68),(92,52),(104,42),(120,46),(128,60),(146,74),(172,104),(192,142),(204,182),(202,214),(210,230),(204,242,0),(118,242,0),(112,232),(126,222),(134,208),(124,194),(116,216),(110,242,0),(66,242,0),(60,232),(74,220),(84,196),(88,168),(90,148),(76,144),(56,140),(40,130)]
FO = [[(96,160),(92,200),(86,222),(94,242,0),(128,242,0),(130,200)]]
DO = [(142,116),(154,128),(164,142),(172,160),(160,172),(176,200),(190,188)]


def figure(corps, fond, detail, ciel="ciel"):
    f = "".join(plein(P, NUIT) for P in fond)
    return f'<g filter="url(#bois)">{f}<path d="{B(corps)}" fill="url(#{ciel})" stroke="{NUIT}" stroke-width="3"/>{detail}</g>'


def ourson(n):
    d = plein([(74,108),(80,102),(88,106),(81,111)], PAP) + plein([(32,113),(35,103),(46,99),(54,104),(50,112),(41,117)], NUIT) + trait([(102,62),(105,53),(113,53),(118,61)], 3) + trait([(134,206),(150,184),(178,180)], 2)
    return figure(OURSON, FO, d) + etoiles(DO, (150,114), n, .8)


def marche(n):
    d = plein([(112,190),(118,186),(125,189),(118,192)], PAP) + plein([(43,218),(46,207),(58,203),(66,207),(62,216),(52,222)], NUIT) + trait([(58,232),(76,233),(96,230)], 2.2) + trait([(150,152),(153,143),(161,142),(165,150)], 3)
    return figure(MARCHE, FOND, d) + etoiles(DIP, ALCOR, n)


def debout(n=8):
    d = plein([(113,100),(119,95),(128,99),(120,103)], PAP) + plein([(65,108),(68,97),(81,93),(90,97),(86,106),(75,112)], NUIT) + trait([(82,126),(98,130),(116,126)], 2.4) + trait([(168,64),(169,53),(177,51),(183,59)], 3)
    return figure(DEBOUT, FDEB, d, "ciel3") + etoiles(DD, DA, n)


def motif(i, x, y, w, h): return f'<pattern id="{i}" patternUnits="userSpaceOnUse" x="-40" y="-40" width="1000" height="900"><image href="menu.webp" x="{x}" y="{y}" width="{w}" height="{h}" preserveAspectRatio="none"/></pattern>'


DEFS = ("<defs>" + motif("ciel", -40, -235, 1100, 706) + motif("ciel2", -60, -300, 1100, 706) + motif("ciel3", -60, -40, 1100, 800) +
        '<filter id="bois" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035 .05" numOctaves="3" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4.5"/></filter></defs>')
VUES = {f"sehuy-{n}-{h}": (300, 300, 216, 216, portrait(n, h)) for n in range(1, 9) for h in ("calme", "pense", "clos")}
# estampe de fin de partie, au format d'une carte (5:7) : papier, neige, l'ours à son âge
def estampe(n):
    fig, tr = (ourson(n), "translate(92,262) scale(1.42)") if n <= 2 else (marche(n), "translate(14,270) scale(.86)") if n <= 5 else (debout(n), "translate(66,34) scale(1.02)")
    return f'<rect width="500" height="700" fill="{FONDP}"/><path d="M0 588C120 562 260 580 500 568V700H0Z" fill="#e9e6da"/><g transform="{tr}">{fig}</g>'
VUES.update({f"sehuy-{n}-estampe": (500, 700, 400, 560, estampe(n)) for n in range(1, 9)})

RENDU = """import { createRequire } from "node:module"; import { existsSync, readFileSync } from "node:fs";
const G = "/opt/node22/lib/node_modules/playwright/index.mjs", { chromium } = await import(process.env.PW_MODULE || (existsSync(G) ? G : "playwright"));
const b = await chromium.launch({ args: ["--allow-file-access-from-files"] }); const d = process.argv[2];
for (const v of JSON.parse(readFileSync(d + "/v.json"))) { const p = await b.newPage({ viewport: { width: v.w, height: v.h } }); await p.goto("file://" + d + "/" + v.n + ".html"); await p.waitForTimeout(60); await p.screenshot({ path: d + "/" + v.n + ".png" }); await p.close(); }
await b.close();"""


def rendre():
    import json, shutil
    from PIL import Image
    with tempfile.TemporaryDirectory() as t:
        shutil.copy(os.path.join(DECORS, "menu.webp"), t)
        for n, (vw, vh, w, h, s) in VUES.items():
            open(f"{t}/{n}.html", "w").write(f'<body style="margin:0"><svg width="{w}" height="{h}" viewBox="0 0 {vw} {vh}" style="display:block">{DEFS}{s}</svg>')
        json.dump([dict(n=n, w=v[2], h=v[3]) for n, v in VUES.items()], open(f"{t}/v.json", "w"))
        open(f"{t}/r.mjs", "w").write(RENDU); subprocess.run(["node", f"{t}/r.mjs", t], check=True)
        k = 0
        for n in VUES:
            f = os.path.join(DECORS, n + ".webp"); Image.open(f"{t}/{n}.png").convert("RGB").save(f, quality=82, method=6); k += os.path.getsize(f)
        print(f"{len(VUES)} images, {k // 1024} Ko")


if __name__ == "__main__":
    rendre()
