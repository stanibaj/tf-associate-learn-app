# Terraform Associate (004) practice

Hands-on exercises for the HashiCorp Terraform Associate (004) exam. You run
real Terraform on your own machine (Docker or GCP), paste the output back, and
the page checks it, entirely in your browser. No backend, no accounts, no
analytics; pasted output is never stored or sent anywhere.

## Run locally

```sh
npm ci
npm run dev          # http://localhost:5173
```

Other scripts: `npm run lint`, `npm test` (engine, content and schema tests
against recorded fixtures), `npm run build`, `npm run test:e2e` (Playwright,
against the production build).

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
digest. Details are added with the Dockerfile and CI workflow.
