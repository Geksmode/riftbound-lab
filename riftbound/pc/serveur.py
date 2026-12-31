"""Version PC de la table : sert la table sur ce PC et range chaque partie dans un dossier.

  pythonw serveur.py              démarre le serveur s'il ne tourne pas, puis ouvre la table (icône du bureau)
  python serveur.py --sans-page   serveur seul (essais) ; RB_PC_PORT change le port

À côté de ce fichier (installer.sh) : table/ (la page construite), parties/ et decks/ (un fichier JSON chacun),
corbeille/ (decks supprimés). La page GitHub n'est pas concernée : ce serveur ajoute à la page un petit script qui
fournit la « base » que src.html sait déjà utiliser (`claude.use("db")`). Bibliothèque standard seulement.
Il n'écoute que ce PC (127.0.0.1) et refuse toute écriture venue d'un autre site (hôte vérifié, en-tête X-RB-PC).
"""
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.parse, urllib.request, webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ICI = Path(__file__).resolve().parent
PORT = int(os.environ.get("RB_PC_PORT", "8790"))
DOSSIERS = {"games": ICI / "parties", "decks": ICI / "decks"}
MAX = 8_000_000   # une partie longue avec son journal pèse quelques centaines de Ko

SCRIPT = """<script>
window.RB_PC = 1;
// premier lancement : deck du tournoi (liste légale), BO3, IA niveau 10 ; ensuite la table garde tes derniers choix
try { if (!localStorage.getItem("rbt-mine")) for (const [k, v] of [["rbt-mine", "akali_lovestorm_manila-showdown_6th"], ["rbt-opp", "leblanc_mtyalley-angelo_manila-showdown_15th"], ["rbt-mode", "bo3"], ["rbt-niv", "10"]]) localStorage.setItem(k, v); } catch (e) {}
// installation d'avant (niveau 8 au départ) : 10 une seule fois (2026-12-30), puis ton choix est respecté
try { if (!localStorage.getItem("pc-niv10")) { if (localStorage.getItem("rbt-niv") === "8") localStorage.setItem("rbt-niv", "10"); localStorage.setItem("pc-niv10", "1"); } } catch (e) {}
window.claude = { use: async n => n !== "db" ? null : { collection: c => {
  const u = "/pc/" + c, ok = r => { if (!r.ok) throw new Error("enregistrement : " + r.status); return r; };
  return {
    get: async () => ({ docs: (await ok(await fetch(u)).json()).map(x => ({ data: () => x })) }),
    doc: id => {
      const v = u + "/" + encodeURIComponent(id), h = { "X-RB-PC": "1", "Content-Type": "application/json" };
      return {
        set: async b => { const s = JSON.stringify(b); ok(await fetch(v, { method: "PUT", headers: h, body: s, keepalive: s.length < 20000 })); },
        delete: async () => { ok(await fetch(v, { method: "DELETE", headers: h })); },
      };
    },
  };
} } };
</script>
"""


class Serveur(ThreadingHTTPServer):
    allow_reuse_address = False   # sous Windows, sinon deux serveurs prennent le même port
    request_queue_size = 128      # 5 par défaut : quand la page demande ses images d'un coup, Windows refuse des connexions


class Table(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript",
                      ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json",
                      ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp"}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ICI / "table"), **k)

    def log_message(self, *a):   # pythonw n'a pas de sortie d'erreur
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def rep(self, code, corps, typ="application/json"):
        b = corps if isinstance(corps, bytes) else json.dumps(corps, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def hote(self):
        if self.headers.get("Host") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}"):
            return True
        self.rep(403, {"erreur": "hôte refusé"})
        return False

    def do_GET(self):
        if not self.hote():
            return
        p = self.path.split("?")[0]
        if p == "/pc/ping":
            return self.rep(200, {"riftbound_pc": 1})
        if p.startswith("/pc/"):
            d = DOSSIERS.get(p[4:])
            if not d:
                return self.rep(404, {"erreur": "inconnu"})
            out = []
            for f in sorted(d.glob("*.json")):
                try:
                    out.append(json.loads(f.read_text(encoding="utf-8")))
                except (OSError, ValueError):
                    pass   # fichier abîmé : il reste sur le disque, la liste continue sans lui
            return self.rep(200, out)
        if p in ("/", "/train.html"):
            try:
                s = (ICI / "table" / "train.html").read_text(encoding="utf-8")
            except OSError:
                return self.rep(500, "Table absente : relancer riftbound/pc/installer.sh".encode(), "text/plain; charset=utf-8")
            i = s.index("<script")
            return self.rep(200, (s[:i] + SCRIPT + s[i:]).encode(), "text/html; charset=utf-8")
        super().do_GET()

    def cible(self):
        """fichier visé par une écriture, ou None (réponse déjà envoyée)"""
        if not self.hote():
            return None
        m = re.fullmatch(r"/pc/(games|decks)/([\w.%-]{1,240})", self.path)
        nom = urllib.parse.unquote(m[2]) if m else ""
        if not m or self.headers.get("X-RB-PC") != "1" or not re.fullmatch(r"[\w.-]{1,80}", nom):
            self.rep(403, {"erreur": "écriture refusée"})
            return None
        return DOSSIERS[m[1]] / f"{'partie' if m[1] == 'games' else 'deck'}-{nom}.json"

    def do_PUT(self):
        f = self.cible()
        if not f:
            return
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= MAX:
            return self.rep(413, {"erreur": "taille"})
        b = self.rfile.read(n)
        try:
            if not isinstance(json.loads(b), dict):
                raise ValueError
        except ValueError:
            return self.rep(400, {"erreur": "JSON attendu"})
        # fichier complet d'abord, puis mis à la place de l'ancien : jamais de partie à moitié écrite
        fd, tmp = tempfile.mkstemp(dir=f.parent, suffix=".tmp")
        with os.fdopen(fd, "wb") as h:
            h.write(b)
        for essai in range(5):   # Windows refuse le remplacement si le fichier est ouvert en lecture au même instant
            try:
                os.replace(tmp, f)
                return self.rep(200, {"ok": 1})
            except PermissionError:
                time.sleep(0.05 * (essai + 1))
        os.unlink(tmp)
        self.rep(500, {"erreur": "fichier occupé"})

    def do_DELETE(self):
        f = self.cible()
        if not f:
            return
        if f.exists():
            shutil.move(str(f), str(ICI / "corbeille" / f"{int(time.time() * 1000)}-{f.name}"))
        self.rep(200, {"ok": 1})


def tourne():
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/pc/ping", timeout=2) as r:
            return json.load(r).get("riftbound_pc") == 1
    except (OSError, ValueError):
        return False


def ouvrir():
    """fenêtre à part (Brave, Edge ou Chrome en mode application), sinon le navigateur par défaut"""
    url = f"http://127.0.0.1:{PORT}/train.html"
    for base in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        for exe in (r"BraveSoftware\Brave-Browser\Application\brave.exe", r"Microsoft\Edge\Application\msedge.exe"):
            p = Path(os.environ.get(base, "")) / exe
            if p.is_file():
                return subprocess.Popen([str(p), f"--app={url}"])
    webbrowser.open(url)


if __name__ == "__main__":
    page = "--sans-page" not in sys.argv
    for d in (*DOSSIERS.values(), ICI / "corbeille"):
        d.mkdir(exist_ok=True)
    if not tourne():
        srv = Serveur(("127.0.0.1", PORT), Table)
        if page:
            ouvrir()
        srv.serve_forever()
    elif page:
        ouvrir()
