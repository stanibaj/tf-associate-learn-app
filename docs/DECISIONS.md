# Decisions

Choices made where the spec is silent or where reality differed from it.
Newest at the bottom of each section.

## Environment and deployment (answers from the owner, 2026-12-21)

- **Deployment target: the homelab**, following `~/homelab/docs/app-onboarding.md`
  instead of the spec's Deployment table. CI builds an nginx image, pushes it to
  Harbor `apps/tf-associate`, and `homelab-iac` deploys it to the production host (test VM
  first). The spec's "write the deployment in Terraform" does not apply: homelab
  apps are deployed by `homelab-iac` (Ansible + Compose).
- **App name `tf-associate`, public** at `https://tf-associate.stab.cloud`.
- **Repo**: existing `github.com/stanibaj/tf-associate-learn-app`, branch `main`.
- **GCP variants were recorded in the owner's own GCP project** (not named
  here; recorders take it from `GCP_PROJECT`).
- **Container runtime: real Docker Engine.** Podman was tried first: rootless
  Podman reports `pid_mode = "private"` and default `ulimit`s, which the
  `kreuzwerker/docker` provider treats as forcing replacement, so every plan
  after apply wanted to replace the container. A host-side `containers.conf`
  change did not help, and no maintained Podman provider exists (only
  `project0/podman` v0.0.1, 2022). The owner installed Docker 29.10.2.
- **Terraform 1.12.2** (latest 1.12 patch), downloaded into `tools/` (gitignored,
  checksum-verified) and used for every fixture. The host's global Terraform is
  1.16.4 and is not used for fixtures.

- **E8.1 was recorded in the owner's HCP Terraform organization** (free plan,
  not named here; the recorder takes it from `HCP_ORG`, and the CLI is logged
  in with `terraform login`). Fixtures replace
  the name with `my-org`.

## Content model

- `planCounts` questions carry `expected: { add, change, destroy, import? }`,
  taken from a real run. The spec's type had no answer field, so a planCounts
  prediction could not be scored otherwise.
- `textMatches` checks carry a required `describe` string. The feedback rule
  needs the hint to say what was looked for; a regex alone can't say that in words.
- Check objects use `kind` as the discriminator (like steps and questions), so
  `resourceCount` keeps the spec's `type` parameter name for the resource type.
- `terraformVersion` failures have status `warn`, which does not block a step.
- Starter files live in `starter/<id>/<provider>/` and are imported into the
  exercise files with Vite `?raw`, so the shown, downloaded and tested configs
  are the same files.
- A paste step runs exactly one command (the schema test forbids `&&`). Commands
  such as `apply` that produce their own output go in an instruction step
  before the paste, so the paste stays parseable (pure JSON or one command's text).

- **Documentation links (owner request, 2026-12-21).** Each variant has a
  required `docs` list shown under "Reference docs" in Set up, and an
  instruction step can add `docs` shown as "Syntax help" right below it. All
  URLs live in `src/content/docs.ts`. Provider links are pinned to the recorded
  provider version (`kreuzwerker/docker/3.9.0`), so the syntax matches the
  fixtures; bump them with the provider. The schema test allows only https
  links to registry.terraform.io, developer.hashicorp.com, cloud.google.com and
  docs.docker.com. `node scripts/check-doc-links.mjs` checks they all resolve;
  it needs the network, so it isn't part of `npm test`.

- **Folder per exercise (owner request).** Set up shows how to create
  `~/tf-practice/<id>` and unzip the starter into it, for Linux/macOS (bash/zsh)
  and Windows (PowerShell); the shell is guessed from the browser and can be
  switched, kept in memory only. Home has an optional plugin-cache tip using
  `TF_PLUGIN_CACHE_DIR` (verified with Terraform 1.12.2 on Linux). The
  PowerShell commands are written from the PowerShell docs and have not been
  run: no Windows or pwsh on the build host. Commands are built by
  `src/lib/shell.ts`, which only accepts shell-safe ids and file names.
- **One-line starter download (owner request, 2026-12-22).** Set up leads with
  one command that makes the folder, downloads the starter and unpacks it; the
  zip stays under "Use a zip file instead". The build writes one uncompressed
  tar per variant to `dist/starter/` (`scripts/starter-archives.ts`, from the
  exercise content, so it matches the files shown). nginx serves it at
  `/starter/<token>/<id>-<provider>.tar` and replaces `{{token}}` with the
  URL's token (`sub_filter`). Token and placeholder are both 9 bytes, so the
  tar stays valid; a zip would fail its checksums. No backend is involved, and
  only the random attempt token is sent, by the learner's own `curl`. On Windows
  it uses the built-in `curl.exe` and `tar.exe`, through a file because
  PowerShell 5.1 corrupts binary pipes. That command was run with PowerShell on
  Linux (`curl`/`tar` standing in for the `.exe`s), not on Windows. A static host without this rewriting
  would need another way to fill in the token.
- **Copy buttons work on plain HTTP.** `navigator.clipboard` exists only in
  secure contexts (HTTPS or localhost), so on a plain-HTTP address such as a
  tailnet IP the app falls back to a hidden textarea and
  `document.execCommand('copy')`. `e2e/copy.spec.ts` checks the clipboard
  contents; run it with `E2E_INSECURE_URL=http://<non-localhost>:<port>` to
  cover the plain-HTTP path.

- **Step titles are headings (owner feedback).** Each step and concept question
  has an `<h3>` with the step number in the accent colour and a specific title
  (e.g. "Run and paste: Plan output"), so the page is easy to follow and to
  navigate by heading.
- **Docker help (owner feedback).** Docker variants show a collapsible help box
  for "docker ps says permission denied": the docker-group fix with commands,
  a warning that the group is root-equivalent, and links to Docker's install
  and non-root guides (Docker Desktop on Windows). Home's setup checklist links
  the same guides.

- **Hints on failed checks (owner feedback).** Every check has a hint shown
  only when it fails: where to look or the usual mistake, never the solution.
  Generic checks (valid JSON, token, version) share built-in hints in the
  engine; every other check must carry its own, and the schema test fails
  without one.
- **Repeated checks are visible (owner feedback).** Each check shows its number
  and time, says when the paste is the same as the check before, and marks the
  result as old once the text is edited.
- **Import never loses progress silently (owner feedback).** The import dialog
  lists every exercise here, in the file and after the import. Keeping is the
  default: per exercise, the attempt that is further along wins (passed beats
  unfinished, the current one wins a tie), taken whole because its steps belong
  to its token. A checkbox per exercise overrides that choice. Any passed exercise
  that would be lost is named. In an empty browser there is no keep/replace
  question, only the checkboxes.
- **Several tabs share progress.** Each change is applied to what is stored now,
  not to the tab's own copy, and tabs follow each other's saves (`storage` event).
- **Equivalent answers pass (owner feedback).** E2.1 accepts every constraint that
  means the same as `~> 3.9`, such as `~> 3.9, < 4.0.0` or `>= 3.9, < 4.0`. When a
  task can be solved correctly in more than one way, record the others as
  `<pasteId>.pass-<variant>.<ext>`; the content test requires them to pass.
- **E2.1 lock file constraints (owner feedback, confirmed on 1.12.2,
  `fixtures/E2.1/docker/lock.fail-stale-constraint.txt`).** Init, with or
  without `-upgrade`, leaves the `constraints` line alone when the selected
  version stays the same. The hint says to delete the lock file and run init.
- **Exercise list panel (owner feedback).** Exercise pages have a sticky left
  panel (from 64rem) listing all exercises by objective with passed/current
  marks; only the open exercise expands into its steps, with status and "you
  are here". (A first version with separate "This exercise" and "Exam
  practice" blocks was rejected.) Locked steps are shown but are not jump
  targets, so the panel can't bypass the predict gate. On phones it is a
  collapsed "All exercises" section above the exercise. The result box links
  the next exercise.

### Recording fixtures

- Every exercise with real runs has a recorder, `scripts/record/<id>-<provider>.sh`
  (E8.1: `scripts/record/E8.1.sh`), using the helpers in `scripts/record/lib.sh`.
  Reference solutions live in `scripts/record/solutions/<id>-<provider>/`; a
  recorder copies them into the fixture's `solution/` folder. Re-run a recorder
  to regenerate an exercise's fixtures. Only `*.pass.*` and `*.fail-*.*` files
  are checked by tests; `*.log` files are kept as evidence of the run.
- GCP recorders need `GCP_PROJECT=<id>`; on exit they replace the project ID,
  project number and gcloud account in every fixture (`my-practice-project`,
  `123456789012`, `learner@example.com`). E8.1 needs `HCP_ORG=<org>` and
  replaces the organization name. Lock-info `Who:` lines and the local
  Terraform path in `TF_LOG` output are redacted too. Nothing is checked
  against those values.
- Each GCP recorder destroys what it created and lists any leftover buckets or
  networks with the token.

### GCP variants

- **Resources: Cloud Storage buckets and objects, and VPC networks and
  subnetworks only**, per the spec. Provider `hashicorp/google ~> 8.12`
  (recorded with 8.12.0), docs pinned to 8.12.0. Every GCP starter has the same
  `providers.tf`, `variables.tf` and `terraform.tfvars` (from
  `starter/_gcp-common/`): `project_id` with a `REPLACE-ME` placeholder and a
  validation rule that says to set it.
- Where GCP behaves differently from Docker, the GCP variant teaches what GCP
  really does rather than copying the Docker lesson:
  - E3.2: a label change is an in-place update, not a replacement.
  - E4.2: the check block reads an object with a scoped data source; a missing
    object is a data-source error reported as a warning (`Error downloading
    storage bucket object`), and deleting the object outside Terraform is the
    drift step.
  - E4.4: the `team` label is ignored with `ignore_changes`; changing
    `location` forces the replacement, and create_before_destroy fails with
    error 409 because bucket names are global.
  - E6.2: importing a bucket is clean (1 to import, nothing else), so the
    lesson is reviewing the generated file: replace the hard-coded project with
    `var.project_id` and add a label (import plus in-place change in one apply).
  - E7.2: the two mistakes are in different resources, so the first validate
    reports both at once.
- **E5.2** (GCP only) uses `terraform-google-modules/cloud-storage/google//modules/simple_bucket`
  `~> 12.4` (recorded 12.4.1). Its last step sets `~> 11.0`: init downloads
  the module straight away (modules aren't in the lock file), then fails
  because module 11 needs google `< 8.0`. That is the real behaviour on 1.12.2.
- **A bucket recreated seconds before a destroy can be invisible to the
  refresh**, so Terraform drops it from state and leaves it behind (seen while
  recording E4.4). Recorders wait 20 s before destroying after a replacement,
  and the E4.4 and E7.1 cleanups tell the learner how to spot and delete a
  leftover bucket.

### E8.1

- One config for both variants (spec), with `terraform_data` only. The
  fixtures were recorded once and copied to `fixtures/E8.1/gcp`. The recorder
  deletes the workspace through the API afterwards.

## Verification engine

- **Plan summary, import and forget (confirmed on 1.12.2,
  `fixtures/engine/plan-import-forget.txt`)**: the summary is
  `Plan: 1 to import, 1 to add, 0 to change, 1 to destroy.`. Terraform 1.12
  does **not** print `N to forget`. It marks each forgotten object with
  `# <address> will no longer be managed by Terraform, but will not be destroyed`.
  The engine reads `N to forget` when present (newer versions) and otherwise
  counts those markers.
- When a paste contains both a plan line and an `Apply complete!` /
  `Destroy complete!` line, the result line wins.
- A **cancelled destroy still prints its plan** (`Plan: 0 to add, 0 to change,
  2 to destroy.`) before the prompt. Destroy steps therefore check for the
  `Destroy complete!` line, never the plan numbers.
- In text format, `resourceExists`/`resourceAbsent`/`resourceCount` read
  `terraform state list` lines; lines that aren't addresses are ignored.
- Pasted JSON may have text around it, such as a copied shell prompt: if the
  whole paste isn't JSON, the engine parses from the first `{` or `[` to the
  last `}` or `]`. Cut-off JSON is still reported as unreadable.
- `{{token}}` is filled in inside lists and maps in `outputEquals` values too.

## UI

- Styling is one plain CSS file (`src/styles.css`) with CSS custom properties
  for light and dark mode, rather than CSS modules: the app is small and the
  design relies on a few shared tokens.
- HCL highlighting with Prism (`prismjs` + the `hcl` grammar); small and has no
  WASM, unlike Shiki.
- The `<meta>` CSP is added by a Vite plugin at build time only, because the dev
  server needs inline scripts. nginx sends the same policy as a header.
- Analytics use Umami's full tracker (2026-12-22; the spec first said no
  analytics), loaded from `stats.stab.cloud` like in our other apps, so it
  upgrades with the server. A copy inside the app was tried first and dropped
  for consistency. It means code from that server runs next to pasted state:
  whoever controls it could read pastes, and `filterPayload` wouldn't stop that.
- Umami ignores hash-only navigation, so the app reports page changes itself.
  Umami's error tracking is off: error messages can quote the text being parsed.
- The trade-off: the CSP used to block every connection, now it allows one
  host, so "pastes are never sent" rests on `filterPayload` and on never
  passing learner input to Umami, checked by `src/lib/analytics.test.ts` and
  `e2e/analytics.spec.ts`.
- An exercise attempt (and its token) is created only when the learner clicks
  "Start exercise", so visiting a page doesn't mark it in progress.
- Concept answers are kept in memory only (the storage schema stores the count).
  After a reload, a passed exercise shows its score and lets you answer again.
- Compare steps show the plan counts parsed from the paste while it is in
  memory; after a reload (pastes are never stored) they show the recorded
  expected result, which the passed checks have already confirmed.
- Switching provider on an exercise starts a new attempt (new token), after a
  confirmation if there was progress.
- Status uses Terraform's plan symbols (+ passed, ~ in progress, - failed,
  · not started), always next to text.
- The Docker permission help is shown only for variants whose prerequisites
  mention Docker, so it doesn't appear in E8.1, which runs remotely.

## The browser VM (issue #19, 2026-12-28)

**Go.** E3.1 (Docker) runs from `init` to `destroy`, and applies again, in
Chromium, Firefox and WebKit.

- Changed rule about requests (spec, “Rules”): besides Umami's, the app may now
  also request its own VM files under `/vm/`, and only after the learner starts
  the VM. It still never sends or stores pastes. `CLAUDE.md` is unchanged (owner,
  on issue #19), so where it says the only requests are Umami's, this applies.
- `unkernel` 0.3.0-261211-8c60aa6 (exact), kernel 7.3.8, one CPU, 2048 MiB,
  in a worker. Worker mode needs no cross-origin isolation, so no COEP. Its
  worker starts from a `blob:` URL, hence `worker-src 'self' blob:`.
- The root file system is our own: `debian:trixie-slim` arm64 plus the packages
  in `vm/debs.lock` (from snapshot.debian.org), unpacked without running their
  maintainer scripts, as a zstd level 6 erofs image. unkernel's kernel bundle
  supplies the initramfs and guest tools. Level 6, not 15: 45 s instead of
  306 s to compress on two cores, for 8% more size.
- Docker setup as in unkernel's Debian image (crun wrapper, `daemon.json`).
  Its data root is on the data disk (below).
- `nginx:stable-alpine` comes from a read-only `docker-registry` inside the VM,
  set as the registry mirror, so it can be pulled again after `destroy`.
- Terraform reads providers from an unpacked filesystem mirror
  (`~/.terraformrc`, which also turns the update check off). The lock file a
  learner gets therefore has only the `linux_arm64` `h1:` hash.
- The kernel's source is served under `/vm/sources/`: the kernel.org 7.3.8
  tarball and the unkernel repository at 8c60aa6 (patches, `kw_defconfig`,
  build scripts), plus BusyBox 1.37.0 and Alpine's patches for r32. Alpine has
  removed the r32 binary that unkernel pins; its recipe is still in aports.
- Licence texts for the nginx image's Alpine packages are the SPDX texts (with
  nginx's own licence file); their copyright notices are in the linked sources.

### Measurements

Production container on localhost, headless browsers on a 2-core amd64 Linux
machine, so no real network time. Browsers are those of Playwright 1.66.1.

| | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| Start to `docker ps` | 8.3 s | 8.1 s | 8.5 s |
| `terraform version` | 1.5 s | 1.5 s | 1.5 s |
| `terraform init` | 1.3 s | 1.3 s | 1.2 s |
| `terraform plan` | 4.2 s | 4.5 s | 4.9 s |
| `terraform apply` | 17.3 s | 20.2 s | 20.2 s |
| `terraform destroy` | 6.3 s | 7.9 s | 7.6 s |
| apply after destroy | 15.1 s | 18.2 s | 17.8 s |

- Download: the image is 186 MB (the manifest's total); a full E3.1 run read
  145 MB of it by range requests. The kernel adds 13.3 MB, sent uncompressed
  (nginx doesn't gzip `application/wasm`).
- Memory: the guest sees 2006 MiB and used about 110 to 120 MiB after the run
  (Terraform not running). The whole headless Chromium peaked at 1.4 GB (PSS).
- Firefox and WebKit ran in Playwright's `v1.66.1-noble` Docker image, sharing
  the container's network, because this host lacks their system libraries.
  Real Safari and phones were not tried.
- Build: the VM stages take about 83 s with `--no-cache` on two cores,
  downloads included. Two such builds gave identical files. The production
  image grows by about 356 MB (image 186 MB, sources 170 MB).

## Keeping the VM's work (issue #20, 2026-12-28)

- **What is on the disk.** unkernel's data disk (an ext4 file system of up to
  4 GiB, kept block by block in IndexedDB database `kwdisk:tf-associate-v1`;
  only written blocks take space) holds `~/tf-practice`, Docker's data
  directory (images, containers, volumes, networks) and a version number. The
  rest of the system comes from the served image at every start: the image no
  longer has `/usr/lib/kw-distro`, which would make unkernel keep every root
  file system change on the disk. So files elsewhere, such as in the home
  folder outside `tf-practice`, are lost on reload.
- **IndexedDB, not OPFS.** It is unkernel's default, and each flush is one
  transaction, so the disk is always as it was after some complete flush.
- **What is flushed, and when.** A guest `sync` returns once IndexedDB has
  committed (unkernel uses strict durability). `practice-save` runs it after
  every `run()`, before `stop()` and before each prompt of an interactive shell.
  It first runs `docker inspect` on all containers: `docker stop` returns before
  Docker has written that the container stopped, and inspect waits for the same
  lock. Without that a stopped container came back after a quick reload. Writes
  by programs still running are flushed within about a second (ext4 `commit=1`).
- **How containers are restored.** Before `dockerd` starts, `practice-boot`
  lists the containers whose `config.v2.json` says they are running, then
  `docker start`s those. Stopped and removed ones are not on the list. The list
  is kept on the disk until done, in case that start is cut off. No restart
  policy, which would show in plans. This reads Docker's internal file format:
  check it (`npm run test:vm` does) when Docker is upgraded.
- **Disk version.** `vm/rootfs/etc/practice-disk-version` (now 1) is written to
  a new disk. Raise it when a new image can't use old contents: the VM then
  fails with `disk-unusable` and the disk is kept until `deleteDisk()`.
- **One owner.** The page takes the Web Lock `tf-associate-vm-disk` before it
  touches the disk, and waits 3 s for a reloading page to let go of it.
- **Storage.** After one E3.1 apply, Chromium's `navigator.storage.estimate()`
  says 57 MiB (the disk's file system reports 70 MiB used). A new disk needs
  500 MiB free, to leave room for later exercises.
- **Start time with an existing disk**, click to ready, headless Chromium on a
  2-core amd64 machine against the production container: 5.1 to 7.8 s, and
  7.8 s after quitting and relaunching the browser with its profile on disk.
  A new disk takes about 6 s. Firefox, WebKit and Safari were not tried.
- **Time limits** (`machine.ts`). The kernel's download and compile fail with
  `files-unavailable` after 60 s without progress. From then on the VM has 180 s
  to be ready (`boot-timeout`); one that dies before that fails at once
  (`vm-error`). Stopping saves first, for at most 30 s. A kernel that doesn't
  stop within 15 s, during a boot or later, can't be ended from the page: the
  tab keeps the disk's lock until it has stopped, and starting again says to
  reload. This happens while the worker is stuck reading the disk image; once
  the read ends, starting works again without a reload.
- **Retrying the code download.** Browsers before about Chrome 156 remember a
  failed `import()` until a reload (seen in Chrome 150). A retry imports
  unkernel's chunk with a new query, at the URL from `virtual:unkernel-url`
  (`scripts/vm-files.ts`).
- **API** (`src/vm/types.ts`): `getPracticeVm()` gives one VM per tab. The state
  machine (`controller.ts`) is separate from the browser parts (`machine.ts`),
  and `createFakeVm()` runs the same one without a VM. `vm-error` is a seventh
  failure reason, for what the others don't cover. unkernel's progress covers
  the kernel download; the disk image is read in ranges during boot.

## The terminal on the exercise page (issue #21, 2026-12-28)

- **Flag.** `src/lib/vmFlag.ts`, on since issue #24 (below). The choice is kept in `tf-associate:run-mode:v1`.
- **xterm.js 6.0.0 and the CSP.** `style-src` stays `'self'`. xterm.js makes
  `<style>` elements in `Terminal.open()` and sets `style` attributes on spans
  (true colour, minimum contrast), which the CSP blocks, and no renderer or
  option avoids both. `src/components/terminal/cspStyles.ts` reroutes them to
  the CSSOM: constructed stylesheets for the elements, `style.cssText` for the
  attribute. It relies on xterm.js internals, so check it when upgrading
  (`e2e/vm-terminal.spec.ts` fails on any CSP violation). A canvas terminal
  (`ghostty-web`) needs no styles but has nothing for screen readers.
- **Keyboard.** Tab and Shift+Tab go to the shell. Ctrl+M leaves the terminal,
  back to where the keyboard was; a terminal reads Ctrl+M as Enter, so no key is
  lost. Screen reader mode is on.
- **Layout.** Beside the instructions from 80rem, docked at the bottom from
  64rem, not offered below that. The terminal has at least 80 columns
  (`TERMINAL_MIN_COLS`). So beside the instructions it is at least 46rem wide,
  and below 100rem the progress panel sits above the instructions rather than in
  a column of its own. A panel still too narrow, as with large fonts, scrolls
  sideways.
- **Terraform's width** (changed in issue #24). Terraform hard-wraps its
  messages to the terminal's width, and some checks need a phrase on one line:
  at 99 columns, a 1280 px window with a narrow monospace font, E4.5's last
  paste step failed on correct output. In the VM, `terraform` is a wrapper
  (`vm/rootfs/usr/local/bin/terraform`) that sets a wider terminal to 78 columns
  for the command, Terraform's own width without a terminal and the one the
  fixtures were recorded at. The checks are unchanged. A learner's own terminal
  is not affected by this: there E4.5's check still depends on where the line
  breaks. `vm-tests/exercises.spec.ts` runs every paste command in a 99-column
  terminal.
- **Before Start.** Selecting "Run in browser" requests only the manifest, for
  the size shown (`totalBytes`). unkernel's own `checkSupport()` runs after
  Start (changed in issue #24, so that none of its code loads before); a browser
  it refuses then gets its reason and the usual instructions.
- **One terminal.** It is kept across page changes, so a running command isn't
  cut off. Another exercise or token gets a new shell in its own folder.
  Choosing "Use my own machine" stops the VM.
- **Folders.** `tf-practice/<id>/.tf-practice-token` says whose attempt a folder
  is. A folder of another attempt moves to `tf-practice/.previous/<id>-<token>`
  (with `-2` and so on if that exists); nothing is deleted. Its containers keep
  running, so one can still hold port 8080.
- **Fake VM.** Only a build with `VITE_VM_FAKE=1` (Playwright's web server) has
  it, and there only a test that sets `window.__vmFake` gets it.

## Insert, terminal output and preview (issue #22, 2026-12-28)

- **Marks.** The page gives the VM's shell a `PROMPT_COMMAND` that prints OSC
  133 marks (`src/lib/terminalCapture.ts`), so the image is unchanged. The
  command's text comes from `history`, so `HISTCONTROL` and `HISTIGNORE` are
  emptied in that shell: repeated commands and ones starting with a space are
  kept in history. A learner who replaces `PROMPT_COMMAND` loses the two
  features in that shell until a new one.
- **Output** is what the data stream holds between the marks, so it includes a
  question and the typed answer. Colour and other escape codes are removed. Over
  1,000,000 characters it is dropped and the box isn't filled. Only the last
  command's is kept, in memory.
- **Insert** clears the line first (Ctrl+E, Ctrl+U), so half-typed text doesn't
  become part of the command. It refuses control characters, line breaks
  included. It is on the command of each "Run and paste" step; commands named in
  the prose of a step are typed by hand.
- **Preview** (`src/lib/preview.ts`): a dialog with an `<iframe sandbox="">` and
  `srcdoc`. Scripts, styles, `<link>`, `<meta>`, frames and every URL except
  `data:` images are removed first, and the document gets `default-src 'none'`.
  So pictures and styles from the container don't show. Redirects aren't
  followed. The first 1 MB of a page is shown; no answer within 20 s counts as
  none.

## New attempt and Reset environment in browser mode (issue #23, 2026-12-28)

- **Old containers.** In browser mode, New attempt (and switching the provider)
  notes the old token in `tf-associate:vm-cleanup:v1`. Once the VM runs, the
  containers and networks whose name contains that full token are listed, and
  removed only on “Remove them”. Escape keeps them. The VM is never started for
  this. The entry goes once the learner chose “Keep them”, the removal
  succeeded or nothing was found; after a failed removal it stays, and the
  learner is asked again. Every tab reads the list from storage.
- **Volumes** aren't listed: no exercise makes one.
- **Getting ready.** The folder is written and `nginx:stable-alpine` is pulled
  from the VM's own registry if `destroy` removed it. Then running containers
  that publish the exercise's preview ports (8080 for E3.1) are named. The
  starter files are written one at a time (`queueStarter`), since the terminal
  writes them too.
- **A running command** (by the terminal's command marks) refuses the new
  attempt. A program in the background isn't detected.
- **Reset environment** is in the terminal's header, and beside Retry for a
  `disk-unusable` failure. It uses `deleteDisk()`, which deletes nothing while
  another tab has the disk.

## Release of Run in browser (issue #24, 2026-12-29)

- **On by default.** `VM_RELEASED` in `src/lib/vmFlag.ts`; "Use my own machine"
  stays the default choice. `vm-lab.html` stays: the VM tests drive it.
- **Exercises.** `vm-tests/exercises.spec.ts` runs each from the starter files
  to the clean-up, one after another on one disk, and checks every paste step's
  output from the VM with the exercise's own checks. All 15 passed with no change
  to the VM image, the checks or the fixtures. Commands run through the VM's API
  with `-auto-approve` where a learner would answer `yes`; E3.1 through the
  terminal is `vm-tests/page.spec.ts`. Times: headless Chromium, 2-core amd64,
  production container.
- **E4.3 can fail an apply with a name conflict.** After `"b"` leaves
  `count_names`, `by_count[1]` is recreated as `…-c` while `by_count[2]`, which
  has that name, may still be being removed. The second apply succeeds. It is
  the exercise, not the VM: Terraform 1.12.2 on real Docker (29.10.2) gave the
  same error when `"b"` was put back. It failed one CI run; the VM test now
  applies once more on exactly this error. E4.3 stays supported.
- **Reload.** `terraform plan` shows no changes after a reload on E3.1 and on
  E4.3 (six containers).
- **Not offered:** E2.1 (needs the live registry: its own error message and an
  upgrade to provider 4.x), E6.4 (two terminals and a Postgres image), E8.1
  (HCP Terraform needs the internet), and every GCP variant.
- **Browsers.** E3.1 and the other E3.1-based VM tests (terminal, reload, New
  attempt, Reset) in the browsers of Playwright 1.66.1:

  | | Chromium | Firefox | WebKit |
  | --- | --- | --- | --- |
  | `e3.1` (bare VM page) | passed | passed | passed |
  | `page` (exercise page, preview) | passed | passed | passed |
  | `terminal`, `reset`, `persistence` | passed | passed | passed |
  | Offered | yes | yes | yes |

  Two tests that launch or need Chromium itself are skipped elsewhere. WebKit
  takes no screenshots in `page`: Playwright adds a stylesheet for them, which
  the CSP reports. Firefox and WebKit ran in `mcr.microsoft.com/playwright:v1.66.1-noble`,
  sharing the app container's network.

  By engine, from the user agent: every browser on iOS counts as WebKit. Real
  Safari was not tried.
- **Narrow windows** (under 64rem, so phones) get the reason in place of the
  choice, and the usual instructions.

- **Accessibility** (Lighthouse 13.9.1, accessibility only, production
  container, headless Chromium 1260). The terminal needs a click and a running
  VM, so it was audited in snapshot mode.

  | Page | Desktop | Mobile |
  | --- | --- | --- |
  | Home | 100 | 100 |
  | E3.1, not started | 100 | 100 |
  | E3.1, started, own machine (snapshot) | 96 | not run |
  | E3.1, terminal open (snapshot) | 97 | not offered |

  The one finding in both snapshots is `color-contrast` on strings in the
  highlighted code blocks (`#1a7f37` on `#eef1f6`, 4.48:1 for 4.5:1). It is in
  own-machine mode too, so not from the terminal; left as it is.
- **The whole VM suite** took 28 minutes (25 tests, 2-core amd64), of CI’s
  150-minute limit.
- **Results.**

  | Exercise | Result | Slowest command | Preview ports |
  | --- | --- | --- | --- |
  | E3.1 | passed | `terraform apply`, 16.7 s | 8080 |
  | E3.2 | passed | `terraform apply tfplan`, 14.9 s | none |
  | E4.1 | passed | `terraform destroy`, 7.2 s | none |
  | E4.2 | passed | `terraform apply`, 16.5 s | 8080 |
  | E4.3 | passed | `terraform apply`, 14.5 s | none |
  | E4.4 | passed | `terraform destroy`, 11.2 s | none |
  | E4.5 | passed | `terraform apply`, 5.5 s | none |
  | E4.6 | passed | `terraform destroy`, 5.5 s | none |
  | E5.1 | passed | `terraform apply`, 7.4 s | 8081, 8082 |
  | E6.1 | passed | `terraform apply`, 5.1 s | none |
  | E6.2 | passed | `terraform destroy`, 5.1 s | none |
  | E6.3 | passed | `terraform destroy`, 7.1 s | 8080 |
  | E7.1 | passed | `terraform apply`, 15.1 s | none |
  | E7.2 | passed | `terraform validate`, 2.2 s | none |
  | E7.3 | passed | `terraform destroy`, 5.2 s | 8083, 8084 |

## Tooling

- TypeScript 6.0 (not 7.x: `typescript-eslint` supports `<6.1`) and ESLint 9
  (`eslint-plugin-jsx-a11y` supports up to 9).
- Skills are copied into `.claude/skills/` pinned to reviewed commits
  (`.claude/skills/SOURCES.md`) rather than installed with `npx skills` or the
  plugin marketplace. Only the three Superpowers skills the spec names are included.

## Not done yet / known gaps

- Firefox and WebKit can't run on this host until their system libraries are
  installed (`sudo npx playwright install-deps`); apart from the browser VM
  tests above, only Chromium was tested so far. CI runs Chromium only.
