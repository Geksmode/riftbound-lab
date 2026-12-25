#!/usr/bin/env python3
"""Peint à l'aquarelle les matières de la table (direction artistique du 2026-12-25 : la nuit marine et l'or de
l'« Observatory », dans la matière d'une aquarelle : lavis, réserves de papier, trait fin ; les six domaines en touches).

    python3 aquarelle.py            # refait decors/menu, papier, plateau, lavis-*, bord-* et encre-ours (Pillow et numpy)
    python3 sehuy/dessin.py         # à relancer ensuite : Sehuy est posé sur menu.webp

Pas d'image générée ni d'image reprise d'un jeu : chaque lavis est calculé. Une forme tracée à la main est déformée par du bruit,
remplie de pigment (densité), plus chargée au bord comme une flaque qui sèche, granulée par le relief du papier, puis les lavis se
superposent par transparence (absorption). Même graine = même image.
La crête et la coupole gardent leur place : sehuy/dessin.py s'y accroche (repère 1200 x 770)."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
DEC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "decors")
PAPIER = np.array([244, 239, 229]) / 255
LAC, BRUME, AMBRE, SABLE, INDIGO, GRAPHITE, OCRE = "#3f86ad", "#9cc0d2", "#dd9a35", "#efcf98", "#22386b", "#333c50", "#d99a2b"
DOMAINES = dict(fury="#c9423c", calm="#3d9466", mind="#3f78bd", body="#dd7a30", chaos="#8552b0", order="#dcb02c")


def rvb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255


def gauss(a, sig):
    h, w = a.shape; e = np.exp(-2 * (np.pi * sig) ** 2 * (np.fft.rfftfreq(w)[None] ** 2 + np.fft.fftfreq(h)[:, None] ** 2))
    return np.fft.irfft2(np.fft.rfft2(a) * e, (h, w))


class Toile:
    def __init__(s, w, h, k=1.0, graine=1, marge=0):
        """marge : pixels peints autour puis rognés, sinon le flou périodique marque les bords de l'image."""
        s.m = marge; w += 2 * marge; h += 2 * marge; s.w, s.h, s.k, s.r = w, h, k, np.random.default_rng(graine)
        s.fy, s.fx = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None]
        s.abs = np.zeros((h, w, 3))
        s.grain = s.bruit(1.3) * .6 + s.bruit(3.2) * .5          # relief du papier
        s.yy, s.xx = np.mgrid[0:h, 0:w].astype(float)

    def flou(s, a, sig):
        """Flou gaussien ; les grands se font sur une image réduite (même résultat à l'œil, bien plus rapide)."""
        q = max(1, int(sig / 3))
        if q == 1: return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * sig) ** 2 * (s.fx ** 2 + s.fy ** 2)), (s.h, s.w))
        w, h = -(-s.w // q), -(-s.h // q); b = np.asarray(Image.fromarray(a.astype("float32")).resize((w, h), Image.BOX))
        p = int(3 * sig / q) + 1   # bords prolongés : un grand flou périodique ramènerait la droite de l'image à gauche
        return s.agrandir(gauss(np.pad(b, p, "edge"), sig / q)[p:-p, p:-p])

    def agrandir(s, b): return np.asarray(Image.fromarray(b.astype("float32")).resize((s.w, s.h), Image.BICUBIC)).astype(float)

    def bruit(s, sig):
        """Bruit lisse, moyenne 0, écart-type 1 ; périodique, donc raccordable."""
        q = 1 if s.w < 800 else max(1, int(sig / 3)); w, h = -(-s.w // q), -(-s.h // q)
        a = gauss(s.r.standard_normal((h, w)), sig / q); a = (a - a.mean()) / a.std(); return a if q == 1 else s.agrandir(a)

    def nuage(s, t): return s.bruit(t) * .62 + s.bruit(t / 2.3) * .3 + s.bruit(t / 5) * .16

    def forme(s, P, large=34, fin=5):
        """Polygone (repère du dessin) aux bords déformés par deux bruits, un ample et un fin."""
        im = Image.new("L", (s.w, s.h)); ImageDraw.Draw(im).polygon([(x * s.k + s.m, y * s.k + s.m) for x, y in P], fill=255)
        return s.tordre(np.asarray(im) / 255., large, fin)

    def tordre(s, m, large, fin):
        k = s.k
        dx = s.bruit(46 * k) * large * k * .5 + s.bruit(9 * k) * fin * k * .6 + s.bruit(2.6 * k) * fin * k * .22
        dy = s.bruit(46 * k) * large * k * .5 + s.bruit(9 * k) * fin * k * .6 + s.bruit(2.6 * k) * fin * k * .22
        return m[np.clip(s.yy + dy, 0, s.h - 1).astype(int), np.clip(s.xx + dx, 0, s.w - 1).astype(int)]

    def lavis(s, m, coul, force=1.0, bord=.5, fondu=None, doux=.8, aureoles=.35, grain=.13, nuage=.2):
        """Pose un lavis de forme m. fondu : carte 0..1 où l'eau dilue le pigment ; aureoles : reprises d'eau en chou-fleur."""
        k = s.k; m = np.clip(s.flou(m, doux * k), 0, 1)
        d = m * (.72 + nuage * s.nuage(70 * k))
        d += bord * np.clip(m - s.flou(m, 5 * k), 0, 1) * m * 1.5 + bord * .35 * np.clip(m - s.flou(m, 18 * k), 0, 1) * m
        if aureoles:
            n = s.nuage(60 * k) + .12 * s.bruit(4 * k); e = n - .75
            d += aureoles * m * (np.exp(-(e / .07) ** 2) * .34 - .3 * (e > 0) * np.exp(-np.maximum(e, 0) * 1.6))
        if fondu is not None: d *= fondu
        d = np.clip(d, 0, None) * (1 + grain * s.grain)
        s.abs += (np.clip(d, 0, None) * force)[..., None] * -np.log(np.clip(rvb(coul) / PAPIER, .02, 1))

    def lever(s, m, part):
        """Pigment retiré au pinceau humide (rais de lumière, réserves)."""
        s.abs *= 1 - np.clip(m, 0, 1)[..., None] * part

    def traits(s, L, coul=GRAPHITE, force=.9, tremble=.5):
        """Traits de plume : listes de points (x, y) et une épaisseur ; ils tremblent à peine, l'encre varie."""
        im = Image.new("L", (s.w * 2, s.h * 2)); dr = ImageDraw.Draw(im)
        for P, e in L:
            Q = []
            for (a, b), (c, d) in zip(P, P[1:]):
                n = max(1, int(np.hypot(c - a, d - b) / 7)); Q += [(a + (c - a) * i / n, b + (d - b) * i / n) for i in range(n)]
            Q.append(P[-1]); t = s.r.standard_normal((len(Q) + 6, 2)); t = sum(t[i:len(Q) + i] for i in range(6)) / 6 ** .5 * tremble * .5
            dr.line([((x + u) * 2 * s.k + 2 * s.m, (y + v) * 2 * s.k + 2 * s.m) for (x, y), (u, v) in zip(Q, t)], fill=255, width=max(1, round(e * 2 * s.k)), joint="curve")
        m = np.asarray(im.resize((s.w, s.h), Image.LANCZOS)) / 255.
        s.abs += (m * force * np.clip(.86 + .16 * s.bruit(14 * s.k) + .1 * s.grain, .25, 1.3))[..., None] * -np.log(rvb(coul) / PAPIER)

    def traits_clairs(s, L, part=.5, tremble=.4):
        """Traits réservés : le pigment levé à la plume sèche, donc clairs sur un lavis sombre."""
        a, s.abs = s.abs, np.zeros_like(s.abs); s.traits(L, "#101010", 1, tremble); m = s.abs.mean(axis=2); s.abs = a; s.lever(m / m.max(), part)

    def gouttes(s, n, x0, y0, x1, y1, coul, force=.5, t=2.2):
        im = Image.new("L", (s.w, s.h)); dr = ImageDraw.Draw(im)
        for _ in range(n):
            x, y, r = s.r.uniform(x0, x1) * s.k + s.m, s.r.uniform(y0, y1) * s.k + s.m, (s.r.exponential(t) * .55 + .5) * s.k
            dr.ellipse((x - r, y - r * s.r.uniform(.8, 1.1), x + r, y + r), fill=255)
        s.lavis(np.asarray(im) / 255., coul, force, bord=.9, doux=.5, aureoles=0)

    def rendu(s, papier=True):
        # fibres et relief du coton : très léger, le texte passe dessus
        f = PAPIER * (1 + .011 * s.grain + .006 * s.bruit(30 * s.k))[..., None] if papier else PAPIER
        a = np.clip(f * np.exp(-s.abs), 0, 1); return a[s.m:s.h - s.m, s.m:s.w - s.m]

    def pente(s, x0, y0, x1, y1):
        """Fondu linéaire : 0 en (x0, y0), 1 en (x1, y1), un peu irrégulier."""
        k = s.k; dx, dy = (x1 - x0) * k, (y1 - y0) * k
        t = ((s.xx - s.m - x0 * k) * dx + (s.yy - s.m - y0 * k) * dy) / (dx * dx + dy * dy) + .07 * s.nuage(60 * k); t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


def ecrire(nom, a, q=84, alpha=None):
    im = Image.fromarray((a * 255 + .5).astype("uint8"))
    if alpha is not None: im.putalpha(Image.fromarray((np.clip(alpha, 0, 1) * 255 + .5).astype("uint8")))
    f = os.path.join(DEC, nom + ".webp"); im.save(f, quality=q, method=6); print(f"{nom}.webp {im.size[0]}x{im.size[1]} {os.path.getsize(f) // 1024} Ko")


def cercle(x, y, r, a0=0, a1=360, n=160): return [(x + r * np.cos(np.radians(a0 + (a1 - a0) * i / n)), y + r * np.sin(np.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


# la crête de l'ancienne estampe, même tracé : la coupole et Sehuy y sont posés
CRETE = [(-60, 716), (0, 714), (90, 713), (180, 710), (270, 713), (360, 709), (440, 710), (520, 704), (590, 694), (640, 680), (690, 669), (760, 664), (820, 652), (870, 650), (930, 648), (990, 651), (1040, 657), (1090, 668), (1150, 672), (1260, 673)]


def menu():
    t = Toile(2100, 1348, 1.75, 11, 46); T, C = [], []   # 2192 x 1440 : tailles faciles pour la transformée de Fourier ; T : traits, C : traits clairs
    plein = np.ones((t.h, t.w)); ax, ay, ar = 850, 300, 74
    # ciel : une nuit d'indigo, diluée vers l'horizon à droite seulement (les textes clairs du menu sont à gauche)
    bas = t.pente(0, 250, 0, 690); droite = t.pente(250, 0, 720, 0)
    t.lavis(plein, INDIGO, 1.72, 0, 1 - bas * (.42 + .4 * droite), 1, .22, .1)
    t.lavis(plein, LAC, .62, 0, .25 + .55 * bas, 1, .3, .1)
    t.lavis(t.forme([(560, -90), (1330, -90), (1330, 180), (1120, 260), (900, 170), (700, 150)], 90, 10), INDIGO, .5, .45, None, 5, .6)
    t.lavis(t.forme([(-90, 40), (260, 90), (420, 260), (330, 430), (-90, 470)], 90, 10), INDIGO, .32, .4, None, 5, .5)
    # un peu d'or dans l'eau, au ras de l'horizon
    h = t.forme([(560, 560), (820, 520), (1330, 500), (1330, 740), (560, 740)], 50, 9); t.lever(t.flou(h, 30), .45); t.lavis(h, SABLE, .26, .1, None, 26, .4)
    for x, l, p in ((700, 60, .13), (800, 22, .1), (985, 80, .13)):   # rais de lumière obliques, à peine
        t.lever(t.flou(t.forme([(x + 330, -60), (x + 330 + l * 1.5, -60), (x - 170 + l, 720), (x - 170, 720)], 4, 1.5), 4), p)
    # étoiles : des réserves
    im = Image.new("L", (t.w, t.h)); dr = ImageDraw.Draw(im)
    for _ in range(54):
        x, y, e = t.r.uniform(0, 1200) * t.k + t.m, t.r.uniform(0, 470) * t.k + t.m, t.r.exponential(.7) + .9; dr.ellipse((x - e, y - e, x + e, y + e), fill=255)
    t.lever(t.flou(np.asarray(im) / 255., .6), .85)
    # l'astre : pâle, fendu par la faille (« rift ») ; la moitié droite a glissé
    F = [(ax + 6, ay - ar - 4), (ax + 1, ay - ar + 14), (ax + 9, ay - 36), (ax - 5, ay - 6), (ax + 6, ay + 20), (ax - 3, ay + 46), (ax + 2, ay + ar + 5)]
    g, d = t.forme([(-90, -90), (F[0][0], -90)] + F + [(F[-1][0], 900), (-90, 900)], 0, .6), t.forme([(F[0][0], -90)] + F + [(F[-1][0], 900), (1400, 900), (1400, -90)], 0, .6)
    cg, cd = t.forme(cercle(ax - 2, ay - 3, ar), 4, 2.2) * g, t.forme(cercle(ax + 3, ay + 5, ar), 4, 2.2) * d; m = np.maximum(cg, cd)
    t.lever(t.flou(m, 1), .93); t.lavis(m, OCRE, .5, .7, .6 + .4 * t.pente(ax + 40, ay + 90, ax - 30, ay - 60), .7, .6)
    L = [.1, .5, 1.1, 1.5, 1.2, .6, .1]
    t.lavis(t.forme([(x - u, y) for (x, y), u in zip(F, L)] + [(x + u, y) for (x, y), u in list(zip(F, L))[::-1]], 0, .5), INDIGO, 1.5, .2, None, .4, 0)
    # carte du ciel : orbites et graduations, au trait réservé
    C += [(cercle(ax, ay, ar + 30), .7), (cercle(ax, ay, ar + 84), .6), (cercle(ax, ay, ar + 88), .5), (cercle(ax, ay, ar + 190), .5), ([(ax - ar - 230, ay), (ax - ar - 8, ay)], .5), ([(ax + ar + 8, ay), (ax + ar + 230, ay)], .5)]
    C += [([(ax + (ar + 84) * np.cos(a), ay + (ar + 84) * np.sin(a)), (ax + (ar + (76 if i % 6 else 66)) * np.cos(a), ay + (ar + (76 if i % 6 else 66)) * np.sin(a))], .5) for i, a in enumerate(np.linspace(0, 2 * np.pi, 72, endpoint=False))]
    # les six domaines sur l'orbite, petites planètes éteintes
    for a, c in zip((-150, -118, -62, -30, 38, 142), DOMAINES.values()):
        x, y = ax + (ar + 30) * np.cos(np.radians(a)), ay + (ar + 30) * np.sin(np.radians(a)); m = t.forme(cercle(x, y, 5.5), .5, .5); t.lever(m, .8); t.lavis(m, c, .8, .5, None, .4, 0)
    # collines au loin, puis l'aqueduc dans la brume
    for P, fo in (([(-90, 600), (120, 575), (330, 610), (560, 625), (760, 650), (720, 760), (-90, 760)], .5), ([(-90, 650), (160, 645), (330, 672), (560, 652), (700, 760), (-90, 760)], .55)): t.lavis(t.forme(P, 26, 7), INDIGO, fo, .5, 1 - .85 * t.pente(420, 640, 740, 660), 1.2, .3)
    for x, y, n, l, h, e in ((1036, 578, 5, 38, 94, .6), (1062, 520, 4, 30, 54, .5)):
        P = [(x - 3, y), (x + n * l + 3, y), (x + n * l + 3, y + h), (x - 3, y + h)]; m = t.forme(P, 1, .6); trou = np.zeros_like(m)
        for i in range(n):
            cx, q = x + (i + .5) * l, l * .33; haut = y + q + l * .28
            trou = np.maximum(trou, t.forme(cercle(cx, haut, q, 180, 360, 24) + [(cx + q, y + h + 4), (cx - q, y + h + 4)], .5, .4)); T.append(([(cx - q, y + h)] + cercle(cx, haut, q, 180, 360, 24) + [(cx + q, y + h)], e))
        T.append(([(x - 6, y - 4), (x + n * l + 6, y - 4), (x + n * l + 6, y), (x - 6, y), (x - 6, y - 4)], e)); t.lavis(m * (1 - trou), INDIGO, .42, .4, .25 + .75 * t.pente(x, y + h * 1.05, x, y + h * .2), .5, .3)
    # neige : le papier en réserve, des ombres bleues
    sol = t.forme([(x, y + 3) for x, y in CRETE] + [(1290, 830), (-90, 830)], 2, 1.4); t.lever(np.clip(t.flou(sol, .8) * 1.1, 0, 1), .96)
    for P, fo in (([(1020, 664), (1100, 672), (1260, 678), (1260, 700), (1120, 690)], .5), ([(700, 700), (840, 676), (980, 690), (1100, 716), (900, 712)], .42), ([(-90, 738), (200, 728), (520, 736), (700, 756), (300, 762), (-90, 770)], .42), ([(860, 742), (1010, 728), (1290, 740), (1290, 772), (980, 766)], .4)): t.lavis(t.forme(P, 14, 4), BRUME, fo, .3, None, 2.5, .3)
    T.append((CRETE[7:], .6))
    # la coupole : même place qu'avant, presque blanche
    cx, b, q = 884, 629, 27
    t.lever(t.forme(cercle(cx, b, q, 180, 360, 40) + [(cx + q, 650), (cx - q, 650)], .5, .4), .97)
    t.lavis(t.forme(cercle(cx, b, q, 270, 360, 24) + [(cx + q, 650), (cx + 5, 650)], .8, .6), BRUME, .8, .6, None, .6, .2)
    t.lavis(t.forme([(cx - 13, b), (cx - 11, b - 17), (cx - 5, b - 26), (cx - 1, b - 26), (cx - 4, b - 15), (cx - 5, b)], .4, .3), OCRE, 1.1, .6, None, .4, 0)
    T += [(cercle(cx, b, q, 180, 360, 50), 1), ([(cx - q - 3, b), (cx + q + 3, b), (cx + q + 3, b + 4), (cx - q - 3, b + 4), (cx - q - 3, b)], .8), ([(cx - q, b + 4), (cx - q, 651)], 1), ([(cx + q, b + 4), (cx + q, 650)], 1), ([(cx - 13, b), (cx - 11, b - 17), (cx - 5, b - 26)], .7), ([(cx - 5, b), (cx - 4, b - 15), (cx - 1, b - 27)], .7), ([(cx + 8, 650), (cx + 8, 640), (cx + 15, 640), (cx + 15, 650)], .7)]
    t.traits_clairs(C, .62); t.traits(T, INDIGO); ecrire("menu", t.rendu(), 86)


def papier():
    ecrire("papier", Toile(640, 640, 1, 3).rendu(), 80)


def plateau():
    """Fond de la partie : un lavis de nuit presque uni, et les arcs de carte du ciel au trait réservé."""
    t = Toile(1920, 1200, 1.2, 23, 40); w, h = 1600, 1000; t.lavis(np.ones((t.h, t.w)), "#1a2450", 1.5, 0, None, 1, .1, .05, .1)
    T = [(cercle(w / 2, h / 2, r, n=300), .6) for r in (330, 520, 527, 760)] + [([(w / 2, 0), (w / 2, h)], .5), ([(0, h / 2), (w, h / 2)], .5), ([(140, 0), (1460, h)], .4), ([(1460, 0), (140, h)], .4)]
    T += [([(w / 2 + r * np.cos(a), h / 2 + r * np.sin(a)) for r in (527, 537 if i % 5 else 548)], .5) for i, a in enumerate(np.linspace(0, 2 * np.pi, 120, endpoint=False))]
    t.traits_clairs(T, .1); ecrire("plateau", t.rendu(), 84)


def coin():
    """Lavis du coin d'un joueur, en masque (la densité du pigment) : la page y met les couleurs des domaines de sa légende."""
    t = Toile(1200, 750, 1.2, 29, 40)
    t.lavis(t.forme([(-90, 120), (190, 170), (400, 330), (720, 440), (960, 640), (960, 720), (-90, 720)], 80, 10), "#808080", .8, .55, .3 + .7 * t.pente(620, 200, 60, 600), 1.6, .8)
    t.lavis(t.forme([(-90, 330), (120, 340), (300, 470), (470, 560), (520, 720), (-90, 720)], 60, 9), "#808080", .45, .5, None, 1.6, .7)
    a = (t.abs[..., 0] / -np.log(.5 / PAPIER[0]))[40:-40, 40:-40]; a = a * .8 * np.clip((1000 - np.arange(1200)) / 160 + 1, 0, 1)
    ecrire("lavis-coin", np.ones(a.shape + (3,)), 70, a)


def bandes():
    """Matière des boutons : une bande de lavis par rôle, bord irrégulier et plus chargé, transparente autour."""
    for nom, coul, force, g in (("bleu", "#2a5c82", 1.36, 5), ("ocre", "#e6b75c", 1, 8), ("papier", "#d9c8a4", .55, 13)):
        w, h = 720, 168; t = Toile(w, h, 1.6, g); m = t.forme([(3, 4), (447, 3), (447, 102), (3, 102)], 1.7, 1.5)
        t.lavis(m, coul, force, .75, None, .5, .3, .1, .12)
        ecrire("lavis-" + nom, t.rendu(), 86, t.flou(m, .8) * 1.02)


def champ(nom="bord-champ", w=900, h=490, g=41):
    """Bord des illustrations de battlefield (masque) : l'eau a débordé un peu, dilué puis net par endroits."""
    t = Toile(w, h, 1, g, 30); m = t.forme([(11, 11), (w - 11, 11), (w - 11, h - 11), (11, h - 11)], 9, 6)
    a = np.clip(t.flou(m, 1.2), 0, 1) * np.clip(.42 + .58 * np.clip(t.flou(m, 13) * 2 - 1 + .22 * t.nuage(26), 0, 1) * 1.7, 0, 1)
    a = a[30:-30, 30:-30]; ecrire(nom, np.ones(a.shape + (3,)), 80, a)


def champ_haut(): champ("bord-champ-haut", 420, 640, 43)   # zones en hauteur : téléphone, trois battlefields


def ours():
    """Encre de Sehuy : un lavis de nuit, un peu de bleu qui remonte ; plus sombre que l'horizon, il s'y découpe."""
    t = Toile(1000, 800, 1, 31); t.lavis(np.ones((800, 1000)), INDIGO, 1.75, 0, None, 1, .5)
    t.lavis(t.forme([(-60, 260), (420, 210), (700, 330), (1060, 260), (1060, 860), (-60, 860)], 90, 9), LAC, .5, .4, t.pente(500, 180, 480, 420), 2, .8)
    ecrire("encre-ours", t.rendu(), 84)


if __name__ == "__main__":
    from multiprocessing import Process
    L = [Process(target=f) for f in (menu, papier, plateau, coin, bandes, champ, champ_haut, ours) if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]]
    for p in L: p.start()
    for p in L: p.join()
    sys.exit(any(p.exitcode for p in L))
