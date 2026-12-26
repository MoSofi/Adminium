# syntax=docker/dockerfile:1.7
#
# The Adminium image — `ghcr.io/mosofi/adminium`.
#
# Multi-stage (compile → build → node:22-slim runtime), non-root, `dumb-init` as PID 1,
# multi-arch (linux/amd64 + linux/arm64 via buildx). It runs the SAME CLI the
# npm package exposes — `adminium start` — so the container and `npx
# @adminiumjs/adminium` are one code path with two front doors, not two boot
# paths.
#
# NO SECRET IS BAKED IN: `ADMINIUM_SECRET` arrives via the environment at run
# time. The image ships only code.
#
# Both stages are Debian bookworm, and node:22-slim is bookworm-slim. The reason
# used to be an ABI one: `better-sqlite3` and `argon2` were native modules
# COMPILED in the build stage and loaded in the runtime stage, so the two had to
# share a glibc ABI, and swapping either for Alpine (musl) produced an image that
# built and then died at require().
#
# THAT IS NO LONGER WHY (2026-08-14). Neither module compiles here anymore, and
# both handle musl on their own:
#
#   better-sqlite3 >= 13  N-API, ships prebuilds/{linux,linuxmusl}-{x64,arm64}
#                         and picks one at load time via `isLinuxMusl()`
#                         (process.report … glibcVersionRuntime).
#   argon2 >= 0.44        N-API, ships linux-{x64,arm64,arm} prebuilds tagged
#                         `.glibc.node` / `.musl.node`, picked at load time by
#                         node-gyp-build (LIBC env var, else Alpine detection).
#
# Selection happens independently in whichever stage does the loading, so there is
# no cross-stage ABI to keep aligned. Staying on bookworm is still the right
# default — it is what CI, the npm package and every smoke test exercise, and it
# is a known-good glibc — but it is no longer load-bearing for these two modules.
# An Alpine runtime is now plausible rather than fatal; it is also completely
# untested here, so do not treat the above as a green light.

# ────────────────────────── compile ──────────────────────────
# Everything that is only JavaScript, CSS and pictures is built ONCE, on the
# machine that builds the image (`$BUILDPLATFORM`). It is the same for every
# platform, and building it again for arm64 under QEMU took 45 minutes of the
# release's hour. What does depend on the platform, the installed packages and
# the tree made of them, is still made on the target platform in `build` below.
FROM --platform=$BUILDPLATFORM node:22-bookworm AS compile

ENV CI=true \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0

RUN corepack enable

WORKDIR /repo

COPY . .

RUN pnpm install --frozen-lockfile

# `--filter=<pkg>...` = the package plus everything it depends on. The dashboard
# is not a server dependency (it is a separate SPA build) so it is named too.
RUN pnpm turbo run build --filter=@adminium/server... --filter=@adminium/dashboard...

# The `dist` folders are all a build writes (turbo.json's `outputs`).
RUN find apps packages -type d \( -name node_modules -prune -o -name dist -print0 -prune \) > /built.list \
    && tar --null --files-from=/built.list -cf /built.tar

# ─────────────────────────── build ───────────────────────────
FROM node:22-bookworm AS build

# CI=true keeps pnpm non-interactive (it otherwise aborts on "no TTY" prompts).
ENV CI=true \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0

# Toolchain for the native modules above. buildx runs this stage on the TARGET
# platform, so anything compiled here already matches the runtime arch and no
# cross-compilation is involved.
#
# On the two platforms this image is built for (linux/amd64, linux/arm64) NOTHING
# is expected to compile anymore — better-sqlite3 13 and argon2 0.44 both resolve
# a bundled glibc prebuild for those tuples, which is why an install that used to
# spend minutes on arm64 under QEMU is now fast. The toolchain stays as the
# fallback that keeps the build honest: node-gyp-build compiles when no prebuild
# matches, so a future dependency, platform, or a dropped prebuild variant fails
# LOUDLY at build time here rather than silently shipping an image that dies at
# require(). Removing it would trade a slower build for a broken release.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

# pnpm comes from the `packageManager` field in the root package.json — one
# pinned version for the repo, CI, and this image.
RUN corepack enable

WORKDIR /repo

# The whole workspace is copied before install (rather than the manifests-then-
# sources dance, or `pnpm fetch`) because this image is built on release tags,
# not per commit: reproducing CI's exact, proven `install --frozen-lockfile` is
# worth more here than shaving a cached layer off a build that runs on release.
# .dockerignore keeps the context to sources.
COPY . .

RUN pnpm install --frozen-lockfile

# What `compile` built, in the places it was built in.
COPY --from=compile /built.tar /tmp/built.tar
RUN tar -xf /tmp/built.tar && rm /tmp/built.tar

# The distributable bundles the server, the dashboard `dist/`, and the
# meta migrations". This copies apps/dashboard/dist → apps/server/dashboard,
# which is on the server package's `files` allow-list. It MUST run before
# `pnpm deploy` below, which honours that allow-list — skip it and the image
# boots API-only and never renders the first-run wizard.
RUN node apps/server/scripts/bundle-dashboard.mjs

# Same deal for the LLM allow-lists (`@adminium/widgets` is not a server
# dependency and cannot be — it is `private: true` — so `pnpm deploy` will not
# inject it). Snapshot the two vocabularies into apps/server/vocabulary, which
# is likewise on the `files` allow-list and is the first path the CLI probes.
# Skip it and `generate-prompt` / `apply-llm-response` die in the container.
# `--check` re-reads what was written, so a silently empty emit fails the build
# here rather than at a user's terminal.
RUN node apps/server/scripts/bundle-allowlists.mjs \
    && node apps/server/scripts/bundle-allowlists.mjs --check

# Resolve the workspace into a self-contained tree: prod deps only, workspace
# packages (@adminium/meta and its migrations, engine, llm, …) injected as real
# directories, every symlink relative to the tree itself. That is what makes the
# single `COPY --from=build` below sufficient.
RUN pnpm deploy --filter=@adminium/server --prod --legacy /app

# The comments come out of Adminium's own built JavaScript in the image (the npm
# package keeps them). V8 holds every loaded module's source for the life of the
# process, so they cost every container about 18 MB of heap for nothing at run time.
# The meta migrations are left as they are: the migrator checks them by their
# source text. See the script's header.
RUN node scripts/release/strip-image-comments.mjs /app

# The stripping keeps licence comments. This proves it, on the image's own copy:
# every built file of every Adminium package in it still carries its SPDX line.
RUN node scripts/check-dist-spdx.mjs /app

# The starter store: the embedded meta store with every migration applied and
# nothing else in it. A first start copies it to the data folder instead of
# running the migrations, which was most of that start's time and memory. Each
# instance still writes its own roles, settings, instance id and setup token.
# After the stripping, because the migration ledger holds a hash of each
# migration's source text as the image runs it. See meta/starter.ts.
RUN node scripts/release/make-starter-store.mjs /app

# The bundled add-on set: the six first-party add-on tarballs plus their
# `.integrity` sidecars, fetched from downloads.adminium.dev and verified against
# the exact sha512 pins in scripts/release/add-ons-bundle.json before a byte lands.
# Parked at /app/add-ons-bundle because the runtime stage keeps WORKDIR /app, so the
# server's CWD-relative default `./add-ons-bundle` (compose.ts BUNDLED_ADD_ONS_DIR)
# finds it with no env var, and the single `COPY --from=build /app /app` below
# carries it. The layer is keyed by this script + pin file like any other build
# input, so a pin bump — the per-release refresh — invalidates it; the boot seed
# re-verifies every hash again on the way into the store, copy-if-absent.
RUN node scripts/release/fetch-add-ons-bundle.mjs /app/add-ons-bundle

# The launch site templates, so "Start from a template" is never empty offline:
# each pinned package of scripts/release/templates-bundle.json from
# downloads.adminium.dev, checked against its sha512 and its manifest, and the
# folder's index (catalog.json). Parked at /app/templates-bundle, the server's
# CWD-relative default `./templates-bundle` (compose.ts BUNDLED_TEMPLATES_DIR).
# While the pins are of packages not published yet ("published": false) it
# bundles none and says so; the release workflow refuses such pins. The server
# checks each package against its compiled pins again before a remix reads it.
RUN node scripts/release/fetch-templates-bundle.mjs /app/templates-bundle

# esbuild for the Designer's app builds in an operator project (adminium.app trials). The server finds esbuild by
# walking up from the project folder to `/node_modules` (`project/build.ts`, `projectBundlerManifest`), and an
# operator project's folder is `/data/project`, so it goes to `/node_modules/esbuild`. Installed here, in the stage
# buildx runs on the TARGET platform, so npm picks the one `@esbuild/linux-<arch>` binary that matches the image.
# Exact version (the lockfile's 0.28 line, `ESBUILD_RANGE` in `project/scaffold.ts`). About 10 MB per image.
# Custom screens stay off on trials (`designerCode`): this builds the declarative apps' own files only.
ARG ESBUILD_VERSION=0.28.2
RUN mkdir -p /esbuild \
    && npm install --prefix /esbuild --no-save --no-package-lock --no-audit --no-fund "esbuild@${ESBUILD_VERSION}" \
    && node -e "require('/esbuild/node_modules/esbuild').transformSync('let a=1')"

# ────────────────────────── runtime ──────────────────────────
FROM node:22-slim AS runtime

# dumb-init reaps zombies and forwards signals, so `docker stop` reaches Fastify
# as a real SIGTERM instead of being swallowed by a PID-1 node process.
RUN apt-get update \
    && apt-get install -y --no-install-recommends dumb-init \
    && rm -rf /var/lib/apt/lists/*

# NODE_OPTIONS: a 512 MB heap ceiling. The server uses about 245 MB of heap right
# after it boots, and on a machine or container with 1 GB of memory or less Node
# picks a ceiling near 256 MB on its own, which a few hours of use fill (owner's
# walk, 2026-10-22). So the image asks for 512 MB and the docs ask for the memory
# to back it: 1 GB for this container alone, 2 GB (or 1 GB and swap) for a server
# that also runs a database and a proxy. Set NODE_OPTIONS yourself to change it.
ENV NODE_ENV=production \
    NODE_OPTIONS=--max-old-space-size=512 \
    ADMINIUM_DATA_DIR=/data \
    PORT=4600 \
    HOST=0.0.0.0

WORKDIR /app

COPY --from=build --chown=node:node /app /app

# esbuild (see the build stage): read-only to the server, owned by root.
COPY --from=build /esbuild/node_modules /node_modules

# `adminium <cmd>` for `docker compose exec` / one-shot overrides
# (e.g. `docker run … adminium migrate`). The default CMD stays on the explicit
# `node dist/cli/index.js` path so booting never depends on this symlink.
RUN chmod +x /app/dist/cli/index.js \
    && ln -s /app/dist/cli/index.js /usr/local/bin/adminium

# The adminium-data volume mounts here; ADMINIUM_DATA_DIR points at it.
# Created and owned before USER drops, because a non-root process cannot chown
# its own mount point.
RUN mkdir -p /data && chown -R node:node /data
VOLUME ["/data"]

# node:22-slim ships an unprivileged `node` user (uid 1000) — no root at runtime.
USER node

EXPOSE 4600

# LIVENESS. The probe hits the REAL API health route, /api/v1/healthz, and
# asserts the JSON body's `ok`.
#
# It deliberately does NOT hit bare /healthz: that path has no route, so the SPA
# history fallback answers it with index.html and HTTP 200 — a check there
# passes as long as the static files exist on disk, whether or not the API is
# running at all. Asserting on parsed JSON is what binds this to the server.
#
# WHAT IT DOES NOT DO: check dependencies. /api/v1/healthz answers `{ok:true}`
# unconditionally, so an instance whose meta store has died stays "healthy"
# here. That is correct for a Docker healthcheck — it drives `restart`, and
# restarting cannot reconnect a dead Postgres; failing here would turn a
# database blip into a crash-loop. Use /api/v1/readyz, which does check the meta
# store and answers 503 when it is unreachable, for load-balancer or
# orchestrator readiness gating.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT||4600}/api/v1/healthz`).then(r=>r.ok?r.json():Promise.reject(r.status)).then(b=>process.exit(b.ok===true?0:1)).catch(()=>process.exit(1))"]

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "/app/dist/cli/index.js", "start"]
