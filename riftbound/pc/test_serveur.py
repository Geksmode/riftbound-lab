"""Test du serveur de la version PC, dans un dossier temporaire : python riftbound/pc/test_serveur.py"""
import json, os, shutil, socket, subprocess, sys, tempfile, time, urllib.error, urllib.request
from pathlib import Path

with socket.socket() as so:   # port libre à chaque passage : deux portes de suite (ou à la fois) ne se gênent pas
    so.bind(("127.0.0.1", 0))
    PORT = str(so.getsockname()[1])
U = f"http://127.0.0.1:{PORT}"
H = {"X-RB-PC": "1", "Content-Type": "application/json"}


def req(m, p, corps=None, h=H):
    r = urllib.request.Request(U + p, method=m, data=None if corps is None else corps.encode(), headers=h)
    try:
        with urllib.request.urlopen(r, timeout=5) as x:
            return x.status, x.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, ""


with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    shutil.copy(Path(__file__).with_name("serveur.py"), t)
    (t / "table").mkdir()
    (t / "table" / "train.html").write_text("<!doctype html><title>é</title><script>1</script>", encoding="utf-8")
    p = subprocess.Popen([sys.executable, str(t / "serveur.py"), "--sans-page"], env={**os.environ, "RB_PC_PORT": PORT})
    try:
        for _ in range(50):
            try:
                if req("GET", "/pc/ping")[0] == 200:
                    break
            except OSError:
                time.sleep(0.1)
        s, page = req("GET", "/train.html")
        assert s == 200 and page.index("RB_PC") < page.index("<script>1") and "é" in page
        assert req("PUT", "/pc/games/ab1-7", '{"id":"ab1-7","moves":[1],"n":"é"}')[0] == 200
        assert req("PUT", "/pc/games/ab1-7", '{"id":"ab1-7","moves":[1,2],"n":"é"}')[0] == 200
        assert json.loads((t / "parties" / "partie-ab1-7.json").read_text(encoding="utf-8")) == {"id": "ab1-7", "moves": [1, 2], "n": "é"}
        assert [g["id"] for g in json.loads(req("GET", "/pc/games")[1])] == ["ab1-7"]
        # refus : sans l'en-tête, autre site, chemin qui sort du dossier, JSON abîmé, liste, suppression d'inconnu
        assert req("PUT", "/pc/games/x", "{}", {})[0] == 403
        assert req("PUT", "/pc/games/x", "{}", {**H, "Host": "mal.example"})[0] == 403
        assert req("GET", "/pc/games", h={"Host": "mal.example"})[0] == 403
        assert req("PUT", "/pc/games/..%2Fserveur", "{}")[0] == 403
        assert req("PUT", "/pc/games/x", "{abc")[0] == 400
        assert req("PUT", "/pc/games/x", "[]")[0] == 400
        assert not list((t / "parties").glob("*.tmp")) and len(list((t / "parties").iterdir())) == 1
        # deck supprimé : déplacé, pas effacé
        assert req("PUT", "/pc/decks/con", '{"id":"con"}')[0] == 200
        assert req("DELETE", "/pc/decks/con")[0] == 200
        assert not list((t / "decks").iterdir()) and len(list((t / "corbeille").iterdir())) == 1
        # deuxième lancement : le serveur déjà là suffit
        assert subprocess.run([sys.executable, str(t / "serveur.py"), "--sans-page"], env={**os.environ, "RB_PC_PORT": PORT}, timeout=10).returncode == 0
    finally:
        p.terminate()
        p.wait()
print("serveur PC : OK")
