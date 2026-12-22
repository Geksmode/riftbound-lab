#!/usr/bin/env python3
"""Serveur web statique des robots navigateur de la porte (`scripts/verifier.sh`).

    python3 scripts/serveur_statique.py <port> [dossier]

Remplace `python3 -m http.server` (2026-11-29), qui faisait échouer des robots sous Windows :
- sa file d'attente est de 5 connexions ; quand une page demande ses images d'un coup, Windows refuse les suivantes
  (`net::ERR_CONNECTION_REFUSED` sur `/img/*.jpg`, vu dans verif_duel, verif_vs, verif_nashor, verif_repeat) ;
- il n'écoute qu'en IPv4, alors que `localhost` y est d'abord essayé en IPv6.
Ici : file de 256 connexions, un fil par requête, écoute IPv6 et IPv4 à la fois (IPv4 seul si IPv6 est absent).
"""
import functools
import http.server
import os
import socket
import sys


class Muet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Serveur(http.server.ThreadingHTTPServer):
    request_queue_size = 256
    daemon_threads = True
    allow_reuse_address = os.name != "nt"  # Windows : sinon deux serveurs acceptent le même port sans erreur


class ServeurDouble(Serveur):
    address_family = socket.AF_INET6

    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


def main():
    port = int(sys.argv[1])
    dossier = sys.argv[2] if len(sys.argv) > 2 else "."
    handler = functools.partial(Muet, directory=dossier)
    try:
        srv = ServeurDouble(("::", port), handler)
    except OSError:  # pas d'IPv6 sur cette machine
        srv = Serveur(("0.0.0.0", port), handler)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
