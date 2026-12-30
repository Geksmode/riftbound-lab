# syntax=docker/dockerfile:1
# WebSocket relay of the duels between friends (serveur.mjs), on a distroless Node base. Context: this folder.

FROM node:22.24.0-trixie-slim@sha256:45721e27b64d8e502e2f73c1662ecc4ec1e21da6c750402cbff7b508b4e42298 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM gcr.io/distroless/nodejs22-debian13:nonroot@sha256:985b7a195968208e02e7af9713e0941b395b71a0cc861f218991076a73a28533
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json serveur.mjs ./
USER 65532:65532
EXPOSE 8081
HEALTHCHECK --interval=30s --timeout=3s --start-period=3s CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 8081) + '/sante').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["serveur.mjs"]
