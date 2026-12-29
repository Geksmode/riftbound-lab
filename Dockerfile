# syntax=docker/dockerfile:1
# Training table (static page + Rust engine in WebAssembly), served by static-web-server on a distroless base.

FROM node:22.24.0-trixie-slim@sha256:45721e27b64d8e502e2f73c1662ecc4ec1e21da6c750402cbff7b508b4e42298 AS vendor
WORKDIR /src/riftbound/train
COPY riftbound/train/fetch_vendor.sh ./
RUN bash fetch_vendor.sh

FROM rust:1.100.1-slim-trixie@sha256:ad7ede69a91f2774ba938f9beeb7971568f056854f269b7be7b27cfb4d72062e AS build
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 \
 && rm -rf /var/lib/apt/lists/* \
 && rustup target add wasm32-unknown-unknown
WORKDIR /src
COPY . .
COPY --from=vendor /src/riftbound/train/vendor-cache riftbound/train/vendor-cache
# The build context has no .git folder: CI gives the commit, which the page shows.
ARG RB_COMMIT=""
RUN RB_COMMIT="${RB_COMMIT}" bash riftbound/train/build.sh \
 && cp riftbound/train/build/train.html riftbound/train/build/index.html
# The menu no longer opens the replay viewer (27 MB): leave it out. Everything the game shows stays, large images included.
RUN cd riftbound/train/build && rm -r games replays.html

FROM ghcr.io/static-web-server/static-web-server:2.44.4@sha256:9816c7236b4ff2b591f0866870943efd56887803bf6fd4e7d7195790933b58d9 AS sws

FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
COPY --from=sws /static-web-server /usr/local/bin/static-web-server
COPY docker/sws.toml /etc/sws.toml
COPY --from=build /src/riftbound/train/build /public
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/static-web-server", "--config-file", "/etc/sws.toml"]
