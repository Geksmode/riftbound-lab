# syntax=docker/dockerfile:1
# Account server of the table (serveur/comptes.mjs): one file, no dependency, on a distroless Node base.
# /donnees holds the SQLite database: it must be a volume.

FROM node:22.24.0-trixie-slim@sha256:45721e27b64d8e502e2f73c1662ecc4ec1e21da6c750402cbff7b508b4e42298 AS dossier
RUN mkdir /donnees

FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:5fdb66b60fd1637afb585b529db7d4a3c58df77d6deecae93e6fb918844497fe
COPY --from=dossier --chown=65532:65532 /donnees /donnees
COPY comptes.mjs /app/comptes.mjs
ENV RB_DONNEES=/donnees RB_PORT=8081 NODE_OPTIONS=--disable-warning=ExperimentalWarning
VOLUME /donnees
USER 65532:65532
EXPOSE 8081
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["/nodejs/bin/node", "/app/comptes.mjs", "--sante"]
CMD ["/app/comptes.mjs"]
