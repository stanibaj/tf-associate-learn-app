# Terraform Associate (004) practice

Hands-on exercises for the HashiCorp Terraform Associate (004) exam. You run
real Terraform on your own machine (Docker or GCP), paste the output back, and
the page checks it, entirely in your browser. No backend, no accounts; pasted
output is never stored or sent anywhere. An optional Linux VM in the browser
(in development, see `vm-lab.html`) runs Docker and Terraform without a network. Page visits and load times
are measured with a self-hosted Umami, without cookies (`src/lib/analytics.ts`).

## Run locally

```sh
npm ci
npm run dev          # http://localhost:5173
```

Other scripts: `npm run lint`, `npm test` (engine, content and schema tests
against recorded fixtures), `npm run build`, `npm run test:e2e` (Playwright,
against the production build).

## The browser VM

```sh
npm run vm:build     # needs Docker; exports the VM files to vm/dist (not in git)
npm run dev          # then http://localhost:5173/vm-lab.html
npm run test:vm      # E3.1 inside the VM, and what survives a reload; honours E2E_BASE_URL
```

Files in `~/tf-practice`, Terraform state and containers are kept in the
browser's storage (docs/DECISIONS.md). The API is `src/vm/types.ts`.

`vm/` and the `vm-*` stages of the `Dockerfile` build the root file system
from checksummed downloads (`vm/downloads.lock`, `vm/debs.lock`; regenerate
the latter with `sh vm/lock-debs.sh`). Nothing arm64 runs during the build.
The production image serves it under `/vm/`, with `/vm/licenses.txt`.
`npm run build` doesn't need it; CI runs `test:vm` against the production container.

## Add an exercise

1. Write the starter config in `starter/<id>/<provider>/` with `{{token}}` where
   the attempt token goes. `terraform.tf` pins `required_version = "~> 1.12"`.
2. Run it for real with Terraform 1.12 (`scripts/render-starter.sh` renders the
   token) and save each paste step's output in `fixtures/<id>/<provider>/` as
   `<pasteId>.pass.<json|txt>`, plus at least one realistic
   `<pasteId>.fail-<reason>.<ext>`, and `meta.json` with the token.
3. Write `src/content/<id>.ts` (see `src/content/types.ts`), importing the
   starter files with `?raw`, and add it to `src/content/index.ts`.
4. Add `docs` links for the syntax the exercise needs (`src/content/docs.ts`;
   provider pages pinned to the recorded provider version), and run
   `node scripts/check-doc-links.mjs`.
5. `npm test`: the content test proves the passing fixtures pass every check and
   the failing ones fail at least one.

## Deploy

Deployed to the homelab as `tf-associate` (https://tf-associate.stab.cloud):
CI builds the image and pushes it to Harbor; `homelab-iac` deploys a pinned
digest.

- `Dockerfile`: Node builds the static files; unprivileged nginx (UID 101)
  serves them on port 8080. Health check: `GET /healthz`. It runs with a
  read-only root filesystem and a tmpfs on `/tmp`.
- `docker/nginx.conf` and `docker/security-headers.conf`: caching, filling the
  attempt token into the starter downloads (`/starter/<token>/<id>-<provider>.tar`),
  and the security headers. The CSP header must match `CSP` in `vite.config.ts`
  (checked by `tests/docker.test.ts`).
- `.github/workflows/image.yml`: builds on every push and PR; on `main` pushes
  `harbor.beefalo-fort.ts.net/apps/tf-associate:<sha>` and prints the digest
  to pin in `homelab-iac` `apps/tf-associate/app.yml`.
- `.github/workflows/secrets-scan.yml` (gitleaks, findings in DefectDojo),
  `ci.yml` (lint and unit tests) and `.github/dependabot.yml`.

Try the production image locally:

```sh
docker build --target production -t tf-associate:local .
docker run --rm --read-only --tmpfs /tmp --cap-drop ALL -p 127.0.0.1:8080:8080 tf-associate:local
E2E_BASE_URL=http://127.0.0.1:8080 npm run test:e2e
```
