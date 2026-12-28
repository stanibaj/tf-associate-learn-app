# syntax=docker/dockerfile:1
# Production image for tf-associate: a static Vite build served by unprivileged
# nginx on port 8080 (UID 101). No environment variables, no secrets, no
# required build args (GIT_SHA only fills /version). Built and pushed to Harbor by .github/workflows/image.yml.

# The browser VM image (vm/), served under /vm/. Nothing arm64 is run while
# building it, so no emulation is needed. After changing SNAPSHOT or
# DEBIAN_ARM64, run vm/lock-debs.sh.
ARG SNAPSHOT=20261220T000000Z
ARG DEBIAN_AMD64=debian:trixie-slim@sha256:110eb7328fd5fe79e6ffe98b9049db1d444f645f6978f5b3575aefdf998d4dea
ARG DEBIAN_ARM64=debian:trixie-slim@sha256:ce37a7687975666b0c8a9df65d81d466f03c8bc7296f4e1d36ecc5e4a592e0e7
# nginx:stable-alpine for arm64, the image exercise E3.1 runs inside the VM.
ARG NGINX_DIGEST=sha256:5cb308c346c6d2bea51b7d4b71c2a60833d97925e5460a9eb18d656016aa9559

# The build tools, from the same day's Debian, so mkfs.erofs doesn't change
# under us and the same inputs give the same VM image.
FROM --platform=$BUILDPLATFORM ${DEBIAN_AMD64} AS vm-tools
ARG SNAPSHOT
RUN rm -f /etc/apt/sources.list.d/* \
  && printf 'deb http://snapshot.debian.org/archive/debian/%s trixie main\ndeb http://snapshot.debian.org/archive/debian-security/%s trixie-security main\n' "$SNAPSHOT" "$SNAPSHOT" > /etc/apt/sources.list \
  && apt-get -o Acquire::Check-Valid-Until=false -o Acquire::Retries=5 update -qq \
  && apt-get install -y -qq --no-install-recommends ca-certificates curl erofs-utils python3 unzip xz-utils >/dev/null

# Root file systems to copy from. Nothing runs in these.
FROM --platform=linux/arm64 ${DEBIAN_ARM64} AS vm-debian
FROM --platform=linux/arm64 nginx@${NGINX_DIGEST} AS vm-nginx

FROM vm-tools AS vm-downloads
ARG NGINX_DIGEST
COPY vm/downloads.lock vm/debs.lock vm/fetch.sh /src/
WORKDIR /downloads
RUN bash /src/fetch.sh "$NGINX_DIGEST"
COPY --from=vm-nginx /lib/apk/db/installed /downloads/nginx-apk-installed

FROM vm-tools AS vm-build
COPY --from=vm-debian / /rootfs
COPY --from=vm-downloads /downloads /downloads
COPY vm /src
RUN bash /src/build.sh

# What /vm/ serves; "npm run vm:build" exports it to vm/dist.
FROM scratch AS vm-files
COPY --from=vm-build /out/vm /

# Stage 1: build the static files.
FROM node:25-alpine@sha256:bdf2cca6fe3dabd014ea60163eca3f0f7015fbd5c7ee1b0e9ccb4ced6eb02ef4 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
# Served at /version, so a deployment can be told apart from the one before it.
ARG GIT_SHA=unknown
RUN printf '{"commit":"%s"}\n' "$GIT_SHA" > dist/version.json

# Stage 2: serve them. The image's nginx runs as UID 101 and keeps its pid and
# temp files in /tmp, so the container can run with a read-only root
# filesystem and a tmpfs on /tmp. alpine-slim leaves out curl, libxml2 and
# other libraries this nginx doesn't need; apk upgrade picks up Alpine fixes
# released after the base image was built (Harbor's Trivy scan flags them).
FROM nginxinc/nginx-unprivileged:1.31-alpine-slim@sha256:a8cb0f33d51fa107c96fd2bd3a71aaf564ec131e9d2bdf8700944f0ed8b170d7 AS production
USER root
RUN apk upgrade --no-cache
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=vm-files / /usr/share/nginx/html/vm
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
