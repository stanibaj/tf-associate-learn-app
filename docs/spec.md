# Terraform Associate 004 practice app: specification

Dec 21, 2026 · @Stanislav Bajer

## Overview

This app is a static, single-page study tool for the HashiCorp Terraform Associate (004) exam, which tests Terraform 1.12. It gives the learner hands-on exercises to run on their own machine, then checks the work from output they paste back in. For Docker exercises the learner can instead use an optional Linux VM that runs in their own browser; nothing runs on our servers, and the VM has no network. The app holds no cloud credentials.

Each exercise follows the same loop: read the task, predict what Terraform will do, run it, paste real output, answer concept questions. An exercise passes only when the pasted output proves the task was done and the answers show the topic was understood.

### Goals

- Cover all 8 exam objectives of Terraform Associate 004, with at least one hands-on exercise for each of objectives 2 to 8.
- Let the learner pick a provider per exercise: **Docker** (default, free, local) or **GCP** (Google Cloud).
- Verify completion from pasted CLI output, with no access to the learner’s infrastructure.
- Test understanding with predict-then-observe steps and concept questions, not just completion.
- Keep everything in the browser: no backend, no accounts, no data leaves the page.

### Non-goals

- No hosted sandbox or remote execution: nothing the learner runs, runs on our servers. (An optional Linux VM in the learner’s own browser is allowed for Docker exercises. It has no network.)
- No user accounts, server-side storage or analytics.
- No anti-cheating. A learner who fakes output only fools themselves.
- No reproduction of HashiCorp’s official sample questions or other copyrighted exam-prep material. All questions are original.

## Notes for the coding agent

Build the engine and three complete exercises first, prove them end to end against real Terraform, then add the rest of the catalogue. Treat this spec as the source of truth. Where it is silent, choose the simplest option and record the choice in `docs/DECISIONS.md`.

### Ask the user before starting

1. **Deployment target.** Where should the static site be hosted (see Deployment)? Do not guess cloud accounts, projects or domains.
2. **Repository.** A new repo or an existing one, and its name.
3. **GCP project ID** to use when testing GCP variants. If none, ship GCP variants and test them with recorded fixtures only, and say so.

### Order of work

1. Install the skills listed in Agent skills to install, then scaffold the app, the content schema and the verification engine, with unit tests.
2. Write exercises E3.1, E4.1 and E6.3 for Docker. Run each one yourself with Terraform 1.12 and Docker, and save the real outputs as test fixtures.
3. Show the user the running app and get approval on the format.
4. Write the rest of the catalogue, Docker first, then GCP variants.
5. Deploy, then report the URL and anything not done.

### Rules

- Every `expected` value, plan line and JSON path in an exercise must come from a real run, not from memory. Terraform’s output formats change between versions.
- Pin `terraform { required_version = "~> 1.12" }` in every starter config and record the exact provider versions used.
- Write all questions yourself. Do not copy questions from HashiCorp, Udemy, KodeKloud or other prep sites.
- Never add code that sends pasted output anywhere.

## Agent skills to install

Install these skills before writing any code. They cover UI design, UI review, testing, engineering discipline and Terraform, which together are every kind of work in this project. The app has no backend, so no backend or database skills are needed.

| Skill | Source | Use it for | Install |
| --- | --- | --- | --- |
| [frontend-design](https://github.com/anthropics/skills) | Anthropic | Overall look and layout, so the app doesn’t look like a generic template | `npx skills add anthropics/skills --skill frontend-design` |
| [webapp-testing](https://mcp.so/skills/webapp-testing) | Anthropic | Driving the running app in a browser with Playwright: screenshots, console logs, checking that a change works | `npx skills add anthropics/skills --skill webapp-testing` |
| [web-design-guidelines](https://github.com/vercel-labs/agent-skills) | Vercel | Auditing UI code for accessibility and UX before each review; supports the Lighthouse target | `npx skills add vercel-labs/agent-skills --skill web-design-guidelines` |
| [vercel-react-best-practices](https://mcpservers.org/agent-skills/vercel/react-best-practices) | Vercel | React performance rules. Ignore the Next.js and server-side rules: this app is a client-only Vite build | `npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices` |
| [Superpowers](https://github.com/obra/superpowers): test-driven-development, systematic-debugging, verification-before-completion | obra (community) | Tests first, root-cause debugging, and proof from real command output before claiming a task is done. Fits the fixture-first rule above | `/plugin marketplace add obra/superpowers-marketplace`, then `/plugin install superpowers@superpowers-marketplace` |
| [terraform-style-guide, terraform-test](https://github.com/hashicorp/agent-skills) | HashiCorp | Every starter config, fixture config and the deployment config: HashiCorp style conventions and `.tftest.hcl` tests | `claude plugin marketplace add hashicorp/agent-skills`, then `claude plugin install terraform@hashicorp` |

### Rules for skills

- Install at project level (`.claude/skills/` or the project’s plugin settings), so they are versioned with the repo. List each skill and when to use it in `CLAUDE.md`.
- Read every third-party `SKILL.md` and any scripts it ships before installing. Skills run with the agent’s permissions. Pin to a commit where the installer allows it.
- When skills conflict, this spec wins, then accessibility. For example, a bold visual idea from frontend-design never overrides contrast or keyboard rules.
- Add a deployment skill only for the target the user picks, for example Vercel’s `deploy-to-vercel` if they choose Vercel.
- If a skill has been renamed or moved since this spec was written, find its current location in the same repository rather than a copy elsewhere.

## Architecture and tech stack

The app is a static site built once and served from any static host. All logic, including verification, runs in the browser.

| Part | Choice | Why |
| --- | --- | --- |
| Language | TypeScript, strict mode | Typed exercise schema catches content mistakes at build time |
| UI | React 18 + Vite | Small, fast static build |
| Styling | Plain CSS modules or Tailwind | Agent’s choice; no component library needed |
| Code display | Shiki or Prism with HCL highlighting | Starter configs and solutions are HCL |
| Content | One TypeScript file per exercise in `src/content/` | Type-checked; no runtime loading |
| Storage | `localStorage` behind a small wrapper with try/catch | Progress only (see Storage) |
| Tests | Vitest + Testing Library; Playwright for one end-to-end path | Engine tests run against real recorded outputs |
| Routing | Hash routing (`#/exercise/E3.1`) | Works on any static host without rewrite rules |

### Folder layout

```
src/
  engine/         # parsers + check runners, no React
  content/        # exercises, one file each, plus index.ts
  components/     # UI
  storage/        # progress wrapper
fixtures/         # real Terraform outputs per exercise and provider
starter/          # downloadable starter configs, per exercise and provider
```

The engine must have no UI dependencies, so it can be unit-tested against fixtures alone.

## Exercise content model

Every exercise is one typed object. Provider-specific parts live under `variants`, and an exercise may offer one or both providers.

```ts
type Provider = 'docker' | 'gcp';

interface Exercise {
  id: string;                 // 'E3.1'
  objective: 1|2|3|4|5|6|7|8;
  title: string;
  summary: string;            // one line for the list view
  minutes: number;            // estimated time
  concepts: string[];         // exam terms covered, shown as tags
  variants: Partial<Record<Provider, Variant>>;
  conceptQuestions: Question[]; // asked after the hands-on steps
  passRule: { allChecks: true; minConceptCorrect: number };
}

interface Variant {
  prerequisites: string[];    // e.g. 'Docker running', 'gcloud auth application-default login'
  starterFiles?: { path: string; content: string }[]; // shown + downloadable as zip
  steps: Step[];
  cleanup: string;            // markdown; always ends with terraform destroy
}

type Step =
  | { kind: 'instruction'; body: string }            // markdown with {{token}} placeholders
  | { kind: 'predict'; id: string; question: Question } // answered and locked BEFORE the next step
  | { kind: 'paste'; id: string; label: string;
      command: string;                                // exact command to run, copy button
      format: 'json' | 'text';
      checks: Check[] }
  | { kind: 'compare'; predictId: string; pasteId: string; explain: string };

type Question =
  | { kind: 'single'; prompt: string; options: string[]; answer: number; explain: string }
  | { kind: 'multi'; prompt: string; options: string[]; answers: number[]; explain: string }
  | { kind: 'truefalse'; prompt: string; answer: boolean; explain: string }
  | { kind: 'planCounts'; prompt: string; explain: string }; // learner enters add/change/destroy/import numbers
```

### Token

Each exercise attempt gets a token: `tfx-` plus 5 random characters from `a-z0-9`, for example `tfx-k7q2x`. It is valid in Docker container names, GCP labels and GCS bucket names. Instructions insert it wherever `{{token}}` appears, and checks can require it. A new attempt gets a new token.

## Verification engine

The engine takes pasted text plus a list of checks and returns one result per check: `pass`, `fail` with a hint, or `error` when the paste can’t be parsed. It is pure TypeScript with no UI code.

### Inputs it must parse

| Source command | Format | What the engine reads |
| --- | --- | --- |
| `terraform show -json` | JSON | `values.root_module.resources[]` and, recursively, `child_modules[].resources[]`; each has `address`, `type`, `name`, `values` |
| `terraform output -json` | JSON | Map of output name to `{ sensitive, type, value }` |
| `terraform state list` | Text | One resource address per line |
| `terraform plan -no-color` | Text | The summary line, `No changes.`, and `must be replaced` / `has moved to` markers |
| `terraform apply -no-color` | Text | `Apply complete! Resources: X added, Y changed, Z destroyed.` |
| Error output | Text | Free text, matched with regex |

Ask for `-no-color` in every text command, and strip ANSI escape codes anyway. Treat a missing `values` key in `show -json` as an empty state. Collect resources from all module levels into one flat list keyed by full address.

### Plan summary parsing

Match `Plan: [N to import, ]N to add, N to change, N to destroy[, N to forget].` Treat `No changes.` as all zeros. Confirm the exact wording of the import and forget parts from a real Terraform 1.12 run, and record it in a fixture.

### Check types

| Check | Parameters | Passes when |
| --- | --- | --- |
| `jsonValid` | none | The paste parses as JSON |
| `resourceExists` | `address` | That address is in the flattened state or state list |
| `resourceAbsent` | `address` | That address is not present |
| `resourceCount` | `type`, `count` | Exactly `count` resources of `type` exist |
| `attrEquals` | `address`, `path`, `value` | The attribute at that path equals `value` |
| `attrMatches` | `address`, `path`, `regex` | The attribute’s string value matches |
| `outputEquals` | `name`, `value` | The output’s `value` equals `value` |
| `outputSensitive` | `name` | The output is marked `sensitive: true` |
| `planSummary` | `add`, `change`, `destroy`, `import?`, `forget?` | The parsed numbers match |
| `textMatches` | `regex`, `flags?` | The text matches |
| `tokenPresent` | none | The attempt’s token appears anywhere in the paste |
| `terraformVersion` | `min` | `terraform_version` in JSON, or the `terraform version` text, is at least `min`; failure is a warning only |

Any string parameter may contain `{{token}}`, which is replaced before comparison. `path` uses dot and bracket notation, for example `ports[0].external`.

### Feedback rules

- Show every check’s result, not just the first failure.
- A failure hint says what was looked for and roughly what was found, for example “No resource `docker_container.web` found. Found: `docker_container.app`.” It does not show the solution.
- `compare` steps show the learner’s locked prediction next to the parsed result, then the `explain` text, whether the prediction was right or not. A wrong prediction does not fail the exercise; it is recorded.

## Exercise catalogue

The first release has 22 exercises across the 8 objectives. Docker variants use the `kreuzwerker/docker` provider with the `nginx` image. GCP variants use only free or near-free resources (GCS buckets, VPC networks) and remind the learner to destroy. Concept-only exercises have an empty `variants` map. Fill in each exercise’s prompts, starter files and expected values from real runs, as Notes for the coding agent requires.

| ID | Obj. | Title | Docker | GCP | Hands-on task and what the checks prove |
| --- | --- | --- | --- | --- | --- |
| E1.1 | 1 | Infrastructure as Code concepts |  |  | Concept-only: declarative vs imperative, idempotency, multi-cloud, why state exists |
| E2.1 | 2 | Providers, versions and the lock file | Yes | Yes | Pin a provider with `~>`. Paste `terraform version` and the lock file; checks find the provider address and constraint. Predict which versions `~>` allows |
| E2.2 | 2 | How Terraform talks to providers |  |  | Concept-only: plugin model, registry addresses, provider aliases |
| E3.1 | 3 | First resource: init, plan, apply, destroy | Yes | Yes | Create `web-{{token}}` (container on port 8080, or bucket). Predict and paste plan; paste `show -json`; paste destroy output |
| E3.2 | 3 | Saved plans | Yes | Yes | Save a plan, change the config, apply the saved plan. Predict which value gets applied; `show -json` proves it |
| E4.1 | 4 | Variables, tfvars and precedence | Yes | Yes | Set one variable by default, `terraform.tfvars`, `*.auto.tfvars`, `TF_VAR_` and `-var`. Predict the winner; `output -json` proves it |
| E4.2 | 4 | Validation and custom conditions | Yes | Yes | Add a `validation` block, a `precondition` and a `check` block. Paste the error and warning text; regex checks |
| E4.3 | 4 | `count` vs `for_each` | Yes | Yes | Build 3 resources each way, remove the middle one. Predict both plans; `state list` and plan summaries prove the index shift |
| E4.4 | 4 | Dependencies and lifecycle | Yes | Yes | Implicit reference vs `depends_on`; `create_before_destroy`, `prevent_destroy`, `ignore_changes`. Paste the `prevent_destroy` error and plan summaries |
| E4.5 | 4 | Sensitive values and secrets | Yes | Yes | Mark a variable and output sensitive. `output -json` proves `sensitive: true`; questions show the value is still plain text in state. Cover ephemeral values if verified on 1.12 |
| E4.6 | 4 | Data sources and functions | Yes | Yes | Read an existing object with a `data` block; use functions in `terraform console`. Paste console output |
| E5.1 | 5 | Write and call a local module | Yes | Yes | Call one module twice with different inputs. `show -json` must show both instances under `child_modules` |
| E5.2 | 5 | Registry modules and versions |  | Yes | Use a public registry module with a version constraint. Paste `init` output showing the download |
| E6.1 | 6 | Inspect and refactor state | Yes | Yes | `state list`, `state show`, rename with a `moved` block, stop managing with a `removed` block. Predict both plans |
| E6.2 | 6 | Import existing infrastructure | Yes | Yes | Create `imported-{{token}}` outside Terraform, then import it with an `import` block. Plan must show 1 to import |
| E6.3 | 6 | Drift and refresh-only mode | Yes | Yes | Worked example below |
| E6.4 | 6 | Remote backend and locking | Yes | Yes | Docker: `pg` backend on a Postgres container. GCP: `gcs` backend. Migrate local state; paste `init` output |
| E7.1 | 7 | Replace a resource | Yes | Yes | Use `-replace`. Predict the plan; questions cover why `taint` is deprecated |
| E7.2 | 7 | Troubleshooting | Yes | Yes | Fix a broken starter config with `fmt -check`, `validate` and `TF_LOG`. Paste `validate` success |
| E7.3 | 7 | CLI workspaces | Yes | Yes | Create `dev` and `prod` workspaces, use `terraform.workspace` in names. Paste `workspace list` and `state list` from each |
| E8.1 | 8 | HCP Terraform: CLI-driven run | Yes | Yes | Free HCP account, a `cloud` block, workspace named `{{token}}`. Use `terraform_data`, since remote runs can’t reach local Docker. Paste plan output; regex finds the run URL and the token |
| E8.2 | 8 | HCP Terraform: projects, variable sets, policies |  |  | Concept-only, with optional steps in the HCP UI |

E8.1 lists both providers only so the provider switch doesn’t hide it. Its config is the same for both.

### Worked example: E6.3 Drift and refresh-only mode (Docker)

1. **Instruction.** Apply the starter config. It creates image `nginx` and container `web-{{token}}` with label `owner = "{{token}}"`.
2. **Paste.** `terraform show -json`. Checks: `resourceExists docker_container.web`, `attrEquals docker_container.web name = web-{{token}}`, `tokenPresent`.
3. **Instruction.** Outside Terraform, run `docker rm -f web-{{token}}`.
4. **Predict** (`planCounts`). “What will `terraform plan` report now?”
5. **Paste.** `terraform plan -no-color`. Check: `planSummary add=1 change=0 destroy=0`.
6. **Compare.** Prediction vs result. Explain: plan refreshes state first, finds the container gone, and plans to recreate it.
7. **Predict** (`single`). “What does `terraform apply -refresh-only` change?” Options: the container, only state, nothing, the image.
8. **Paste.** Run `terraform apply -refresh-only -auto-approve`, then `terraform state list`. Checks: `resourceAbsent docker_container.web`, `resourceExists docker_image.nginx`.
9. **Compare**, then **instruction**: `terraform apply` to recreate it, and cleanup with `terraform destroy`.

Concept questions (pass with at least 2 of 3): whether refresh-only can change infrastructure; which command replaced the deprecated `terraform refresh`; what `plan` does before computing changes.

## Screens and user flow

The app has four screens. Each exercise is one scrolling page where steps unlock in order.

### Home

- Progress per objective, for example “Objective 6: 2 of 4 passed”, and an overall bar.
- A global provider switch, Docker or GCP, stored as the default. Exercises can override it.
- A setup checklist: install Terraform 1.12, Docker or gcloud, and run `terraform version`.

### Exercise list

- Grouped by objective. Each row shows ID, title, minutes, providers offered and status: not started, in progress or passed.
- Concept-only exercises are labelled as such.

### Exercise page

1. Header: title, objective, concepts as tags, provider switch, token with a copy button and a “New attempt” button.
2. Prerequisites and starter files, each with a copy button, plus a one-line download-and-unpack command (bash/zsh and PowerShell) and “Download starter as zip”.
3. For Docker exercises, the choice **Run in browser** or **Use my own machine**. **Run in browser** shows the download size and starts the VM only after a click; the terminal then opens beside the instructions. The choice is not offered where the VM can’t do the exercise (it needs the internet, as E8.1 does) or on phones.
4. Steps in order. A `predict` step locks once answered, and later steps stay hidden until it is. A `paste` step has a large monospace text area, the exact command with a copy button, and a “Check” button. The next step unlocks when all its checks pass.
5. Concept questions after the last step, with explanations shown after each answer.
6. Result: passed or not, predictions right out of total, and the cleanup instructions, always shown.

A failed check never blocks retries. The learner fixes their config, runs the command again and pastes the new output.

*Diagram: A step unlocks only when every check passes (exercise loop · predict, run, paste, check)*

A failed check loops back to the terminal; a wrong prediction is recorded but never blocks progress.

### Review

- Every concept and predict question from passed exercises, as a shuffled quiz or as flashcards.
- A list of predictions the learner got wrong, linking back to the step. These are their weak spots.

### Accessibility

Keyboard navigation throughout, visible focus, labelled form controls, and colour plus an icon or text for pass and fail. Support light and dark modes from the system setting.

## Progress, storage and privacy

Progress lives in `localStorage` under one versioned key, and the choice of where to run (browser or own machine) under a second key. A third lists the tokens of attempts given up in browser mode, until the learner has been asked about their containers. The app never stores pasted output: it can hold real values from state, including secrets. The browser VM’s disk, including its Terraform state, is kept in this browser’s storage and never sent.

### What is stored

```ts
interface SavedProgress {
  version: 1;
  defaultProvider: 'docker' | 'gcp';
  exercises: Record<string, {
    provider: 'docker' | 'gcp';
    token: string;
    status: 'in-progress' | 'passed';
    stepsPassed: string[];        // step ids
    predictions: Record<string, { answer: unknown; correct: boolean }>;
    conceptCorrect: number;
    passedAt?: string;            // ISO date
  }>;
}
```

### Rules

- Wrap every read and write in try/catch. If storage fails or is empty, start fresh without errors.
- Offer “Export progress” (download JSON) and “Import progress” so the learner can move between browsers. Import first shows what will change per exercise and asks whether to keep current progress and add from the file (default) or replace everything. Plus “Reset all progress” with a confirmation.
- Clear text areas when the learner leaves an exercise.
- No network calls at runtime other than loading the app’s own static files (the VM’s files among them, from our own site and only after the learner starts the VM) and the analytics below: no other scripts, fonts from CDNs or error reporting. Self-host fonts or use system fonts.
- Analytics go to our own Umami (`https://stats.stab.cloud`), on `tf-associate.stab.cloud` only, without cookies or a visitor id. Umami’s tracker is loaded from there, as in our other apps. It sends page views (home, exercises, review or the exercise id, and the page title), page load times, the referring site’s origin, browser language and screen size, and named events if a button is given one. Every request passes a filter that drops all other fields (`filterPayload` in `src/lib/analytics.ts`). Never pasted output, answers, progress, tokens or step ids. No error tracking, visitor identification or session recording. The app works the same if analytics are blocked.
- Say so on the home page: “Page visits and load times are measured without cookies; what you paste is never sent.”
- Show a one-line notice above each paste box: “Output stays in your browser. State can contain secrets; don’t paste real production state.”
- Set a Content Security Policy that allows only `'self'` and `https://stats.stab.cloud` for scripts and `connect-src 'self' https://stats.stab.cloud`, plus what the browser VM needs: `'wasm-unsafe-eval'` for scripts and `worker-src 'self' blob:`. Never `'unsafe-eval'`. Set it as headers if the host supports them. Otherwise use a `<meta>` tag.

## Testing and acceptance criteria

The release is done when every box below is ticked and `npm test` passes in CI.

### Fixtures

For every exercise variant, record real output from Terraform 1.12 in `fixtures/<id>/<provider>/`: one passing paste per `paste` step and at least one realistic failing paste, such as a wrong name or a missing resource. Record the Terraform and provider versions in `fixtures/VERSIONS.md`.

### Tests

- Engine unit tests: each check type against passing and failing fixtures, ANSI-coloured input, empty state, nested modules and malformed JSON.
- Content test: every exercise’s passing fixtures pass all its checks, and every failing fixture fails at least one. This test catches content broken by a Terraform upgrade.
- Schema test: every exercise compiles, IDs are unique, each objective 2 to 8 has at least one hands-on exercise, and every `compare` step points at existing `predict` and `paste` steps.
- One Playwright test: complete E3.1 (Docker) using fixtures, reload, and see it marked passed.

### Acceptance

- [ ] All 22 exercises from the catalogue exist, with Docker and GCP variants where the table says Yes.
- [ ] Each hands-on variant was run end to end by the agent, or is marked fixture-only in `DECISIONS.md` with the reason.
- [ ] A predict step cannot be changed after it is answered, and the steps after it stay hidden until then.
- [ ] Pasted output is not found in `localStorage` after an exercise is completed.
- [ ] The built site makes no network requests besides its own files (checked in the browser’s network panel).
- [ ] Lighthouse accessibility score of 95 or more on the home and exercise pages.
- [ ] Works in the current Chrome, Firefox and Safari, and on a 390 px wide phone screen. The browser VM is not offered on phones.

## Deployment

The build output (`dist/`) is plain static files, so any static host works. The agent asks the user which target to use and deploys only there. If possible, write the deployment itself in Terraform: it is extra practice for the user.

| Target | Good when | How |
| --- | --- | --- |
| Local Docker container | Only you use it | `nginx:alpine` image serving `dist/`, managed by a small Terraform config with the Docker provider, port 8080 |
| Google Cloud Storage | You already have a GCP project | Terraform: `google_storage_bucket` with `website` settings, upload with `google_storage_bucket_object` or `gsutil rsync`; public read only if you want it public |
| GitHub Pages | The repo is on GitHub | GitHub Actions workflow: build, test, deploy on push to `main` |
| Cloudflare Pages or Netlify | You want a free public URL with headers support | Connect the repo; build command `npm run build`, output `dist` |

### Requirements for any target

- CI runs `npm ci`, `npm run lint`, `npm test` and `npm run build`, and deploys only when all pass.
- Set the Vite `base` path to match the host, for example `/<repo>/` on GitHub Pages.
- Document in `README.md`: how to run locally (`npm run dev`), how to deploy, and how to add an exercise.
- After deploying, open the live URL, complete E3.1 with fixtures, and report the URL to the user.
