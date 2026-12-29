# Terraform Associate (004) practice

Hands-on exercises for the HashiCorp Terraform Associate (004) exam. You run
real Terraform, paste the output back, and the page checks it, entirely in your
browser. No backend, no accounts; pasted output is never stored or sent
anywhere. Page visits and load times are measured with a self-hosted Umami,
without cookies (`src/lib/analytics.ts`).

Where the commands run:

- **Run in browser** (most Docker exercises): a Linux VM with Docker and
  Terraform runs in your browser, so there is nothing to install. It needs a
  window at least 1024 pixels wide (not a phone) and a recent browser (Chrome or
  Edge 137, Firefox 153, Safari 27), downloads about 186 MB and needs about
  2 GB of memory. It has no network. Its files stay in this browser, can be
  cleared by the browser, and are never sent.
- **Use my own machine** (the default, and the only way for GCP and for E2.1,
  E6.4 and E8.1): install Terraform 1.12 and Docker or gcloud yourself.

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
npm run dev          # then http://localhost:5173/#/exercise/E3.1
npm run test:vm      # the real VM in Chromium; honours E2E_BASE_URL (a running production container)
npm run test:vm -- -g "exercise E4.2"    # one exercise
VM_ALL_BROWSERS=1 npm run test:vm -- --project=firefox --project=webkit e3.1 page terminal reset persistence
```

`vm-lab.html` is a bare page on the VM's API (`src/vm/types.ts`), used by the
tests. `npm run build` doesn't need the VM files; CI runs `test:vm` against the
production container. Firefox and WebKit need their system libraries
(`npx playwright install --with-deps firefox webkit`, or Playwright's Docker
image of the version in `package.json`). Set `VM_RELEASED` in
`src/lib/vmFlag.ts` to `false` to switch the VM off (`?vm=1` then still turns it
on), and keep `TESTED` there to the browser families that passed.

Files in `~/tf-practice`, Terraform state and containers are kept in the
browser's storage (docs/DECISIONS.md).

`vm/` and the `vm-*` stages of the `Dockerfile` build the root file system
from checksummed downloads (`vm/downloads.lock`, `vm/debs.lock`). Nothing arm64
runs during the build. The production image serves it under `/vm/`, with
`/vm/licenses.txt`.

### Update what is in the VM

After any of these, run `npm run vm:build` and all of `npm run test:vm`, and
record the results in `docs/DECISIONS.md`.

- **Terraform:** the `terraform.zip` line in `vm/downloads.lock` (URL and the
  SHA-256 from HashiCorp's `SHA256SUMS`, `linux_arm64`) and the version in
  `vm/assemble.py` (`licenses`). The exercises require 1.12.
- **A provider:** its line in `vm/downloads.lock`, its `mirror` line in
  `vm/build.sh`, and its entry in `vm/assemble.py`. The version must satisfy the
  starter files' constraint.
- **The nginx image:** `NGINX_DIGEST` in the `Dockerfile`, and the
  `nginx.LICENSE` line in `vm/downloads.lock` to match its nginx version.
- **Debian packages:** `SNAPSHOT` or `DEBIAN_ARM64` in the `Dockerfile`, then
  `sh vm/lock-debs.sh`. If Docker is upgraded, the reload test matters (it
  reads Docker's own files).
- If old disks can't be used by the new image, raise
  `vm/rootfs/etc/practice-disk-version`.

### Mark an exercise as supported

1. Add its steps to `vm-tests/recipes.ts`: every paste step, from the starter
   files to the clean-up.
2. Set `vm: { previewPorts: [...] }` on its Docker variant (`[]` when it
   publishes no port).
3. `npm run test:vm -- -g "exercise <id>"`, then all of `npm run test:vm`.

A Docker exercise that can't run there gets `noVm` with a short reason instead,
shown on the page. GCP variants are never marked.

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
E2E_BASE_URL=http://127.0.0.1:8080 npm run test:vm
```
