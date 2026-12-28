# tf-associate (Terraform Associate 004 practice app)

Static React + Vite app; all verification runs in the browser. Source of truth:
`docs/spec.md`. Decisions where the spec is silent: `docs/DECISIONS.md`.
Deployment: the homelab (`~/homelab/docs/app-onboarding.md`), app name `tf-associate`.

## Rules

- Every expected value, plan line and JSON path in an exercise comes from a real
  run with `tools/terraform` (1.12.2) and real Docker, saved under `fixtures/`.
  Never write expected output from memory.
- Never add code that sends pasted output anywhere, and never store pastes. The only
  requests the app makes are for its own files (the browser VM's under `/vm/`, only after
  the learner starts it) and Umami's, through the filter in `src/lib/analytics.ts`:
  never put learner input in an event, and don't turn on error tracking or recording.
- Write all questions yourself.
- Run `npm run lint && npm test && npm run build` before claiming anything works;
  `npm run test:e2e` for the browser path, and `npm run vm:build && npm run test:vm`
  after changing `vm/` or `src/vm/`.
- Docker in this session: the user's shell may predate the docker group, so run
  Docker and Terraform-with-Docker commands via `sg docker -c '...'`.

## Dev factory

Issues labelled `ai:ready` are worked on by agents (`stanibaj/dev-factory`). Their
sandbox has internet access, Docker, a browser and the npm registry, but no Terraform
and no accounts:

- `docs/spec.md` is this repo's SPEC.md. It belongs to the owner.
- Run `npm run lint && npm test && npm run build`, and the browser tests of what you changed.
- Record fixtures only from a real Terraform run, never by hand. If you can't do that
  run, stop and say which one is missing.

## Project skills (`.claude/skills/`, pinned in SOURCES.md)

| Skill | Use it when |
| --- | --- |
| frontend-design | Changing layout, palette, type or adding a screen |
| web-design-guidelines | Before each UI review: audit components for accessibility/UX |
| webapp-testing | Driving the built app in a browser: screenshots, console logs |
| vercel-react-best-practices | Writing or reviewing React components (ignore Next.js/server rules) |
| test-driven-development | Any engine, storage or flow change: test first, watch it fail |
| systematic-debugging | Any failing test or unexpected Terraform output |
| verification-before-completion | Before saying something is done or passing |
| terraform-style-guide | Writing starter, fixture or solution configs |
| terraform-test | Writing `.tftest.hcl` tests |

When skills conflict: the spec wins, then accessibility.
