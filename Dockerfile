# syntax=docker/dockerfile:1
# Production image for tf-associate: a static Vite build served by unprivileged
# nginx on port 8080 (UID 101). No environment variables, no secrets, no
# build args. Built and pushed to Harbor by .github/workflows/image.yml.

# Stage 1: build the static files.
FROM node:25-alpine@sha256:bdf2cca6fe3dabd014ea60163eca3f0f7015fbd5c7ee1b0e9ccb4ced6eb02ef4 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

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
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
