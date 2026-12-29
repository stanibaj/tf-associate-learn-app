import type { Exercise } from './types';
import { DOCS } from './docs';
import terraformTf from '../../starter/E2.1/docker/terraform.tf?raw';
import mainTf from '../../starter/E2.1/docker/main.tf?raw';
import gTerraformTf from '../../starter/E2.1/gcp/terraform.tf?raw';
import gMainTf from '../../starter/E2.1/gcp/main.tf?raw';

/**
 * Regex for a constraint line as Terraform prints it, accepting every way to write
 * "from <major>.<minor> on, below the next major": `~> 3.9`, `~> 3.9, < 4.0.0`,
 * `>= 3.9.0, < 4.0.0`. Terraform normalizes the versions and may wrap the line.
 */
function sameMajorFrom(major: number, minor: number, end: string): string {
  const pessimistic = `~>\\s+${major}\\.${minor}(?![.\\d])`;
  const lower = `>=\\s+${major}\\.${minor}\\.0(?!\\d)`;
  const upper = `<\\s+${major + 1}\\.0\\.0(?!\\d)`;
  const has = (term: string) => `(?=[^";]*(?:${pessimistic}|${term}))`;
  return `${has(lower)}${has(upper)}(?:${pessimistic}|${lower}|${upper})(?:,\\s+(?:${pessimistic}|${lower}|${upper}))*${end}`;
}

export const E2_1: Exercise = {
  id: 'E2.1',
  objective: 2,
  title: 'Providers, versions and the lock file',
  summary: 'Pin a provider with ~>, read the lock file, and see when init upgrades.',
  minutes: 15,
  concepts: ['required_providers', 'provider source address', 'version constraints', '~>', '.terraform.lock.hcl', 'terraform init -upgrade'],
  variants: {
    docker: {
      noVm: 'it needs the live Terraform registry, and the browser VM has no network.',
      prerequisites: ['Terraform 1.12 (`terraform version`)', 'Internet access to registry.terraform.io (init downloads the provider)'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.providerRequirements, DOCS.versionConstraints, DOCS.lockFile, DOCS.cmdInit, DOCS.cmdVersion],
      steps: [
        {
          kind: 'predict',
          id: 'predict-unpinned',
          question: {
            kind: 'single',
            prompt: '`main.tf` uses a `docker_image` resource, but `required_providers` in `terraform.tf` is still empty (only a TODO comment). What does `terraform init` do?',
            options: [
              'Installs kreuzwerker/docker, the only Docker provider on the registry',
              'Looks for hashicorp/docker, because providers without a source default to the hashicorp namespace, and fails',
              'Installs nothing and succeeds; providers are downloaded at apply time',
              'Asks which Docker provider to use',
            ],
            answer: 1,
            explain: 'A provider with no `source` in `required_providers` gets the implied address `registry.terraform.io/hashicorp/<name>`. Partner and community providers, like kreuzwerker/docker, must always be declared with their source.',
          },
        },
        {
          kind: 'paste',
          id: 'init-unpinned',
          label: 'Init output with the TODO left in',
          command: 'terraform init -no-color',
          format: 'text',
          checks: [
            {
              kind: 'textMatches',
              regex: 'does not have a\\s+provider named registry\\.terraform\\.io/hashicorp/docker',
              describe: 'The error that the registry has no provider named `registry.terraform.io/hashicorp/docker`',
              hint: 'Run init before you fill in the TODO, in a folder with only the starter files. If you already added the provider, this step has nothing to show: undo the change, delete `.terraform` and `.terraform.lock.hcl`, and run init again.',
            },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-unpinned',
          pasteId: 'init-unpinned',
          explain: 'Terraform guessed `hashicorp/docker` and the registry has no such provider. The error even suggests kreuzwerker/docker. This is why every configuration should list each provider in `required_providers` with an explicit `source`.',
        },
        {
          kind: 'instruction',
          body: 'Complete the TODO in `terraform.tf`: declare the `docker` provider with source `kreuzwerker/docker` and a constraint that allows any 3.x release from 3.9 on, but never 4.0 or later. Then run `terraform init` again.',
          docs: [DOCS.providerRequirements, DOCS.versionConstraints],
        },
        {
          kind: 'predict',
          id: 'predict-version',
          question: {
            kind: 'single',
            prompt: 'The registry has kreuzwerker/docker 3.8.0, 3.9.0, and 4.0.0 up to 4.7.0. Which version does `terraform init` install for `version = "~> 3.9"`?',
            options: ['3.8.0', '3.9.0, the newest version that is at least 3.9 and below 4.0', '4.7.0, the newest version', 'It asks you to choose'],
            answer: 1,
            explain: '`~> 3.9` allows only the rightmost number to grow: at least 3.9, below 4.0. Init picks the newest version that matches. `~> 3.9.0` would be stricter still: 3.9.x only.',
          },
        },
        {
          kind: 'paste',
          id: 'version',
          label: 'Terraform and provider versions',
          command: 'terraform version',
          format: 'text',
          checks: [
            { kind: 'terraformVersion', min: '1.12.0' },
            {
              kind: 'textMatches',
              regex: 'provider registry\\.terraform\\.io/kreuzwerker/docker v3\\.(9|[1-9]\\d)\\.\\d+',
              describe: 'A line with provider `registry.terraform.io/kreuzwerker/docker` at version 3.9 or a later 3.x',
              hint: 'Without a provider line, init didn’t install it: check init finished with “Terraform has been successfully initialized!”. With v4.x, your constraint lets in 4.0 and later; with v3.8 or older, it allows versions below 3.9.',
            },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-version',
          pasteId: 'version',
          explain: '`terraform version` lists the providers installed in this working directory. With `~> 3.9` it is the newest 3.x release, even though 4.x releases exist.',
        },
        {
          kind: 'paste',
          id: 'lock',
          label: 'The dependency lock file',
          command: 'cat .terraform.lock.hcl',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'provider "registry\\.terraform\\.io/kreuzwerker/docker"', describe: 'A `provider "registry.terraform.io/kreuzwerker/docker"` block', hint: 'Init writes `.terraform.lock.hcl` in the working directory when it succeeds. Run the command in the exercise folder after a successful `terraform init`.' },
            { kind: 'textMatches', regex: 'version\\s+= "3\\.\\d+\\.\\d+"', describe: 'The selected version, a 3.x release', hint: 'The `version` line records the exact version selected. If it shows 4.x, the constraint allowed 4.0 and later.' },
            { kind: 'textMatches', regex: `constraints = "${sameMajorFrom(3, 9, '"')}`, describe: 'A constraint that allows 3.9 and later 3.x releases, but not 4.0, such as `~> 3.9`', hint: 'The `constraints` line copies the constraint from `required_providers`. Allow 3.9 and later 3.x only, for example with `version = "~> 3.9"`, then run `terraform init` again. Already fixed it and this line is still the old one? Init rewrites it only when the selected version changes. Delete `.terraform.lock.hcl` and run plain `terraform init` again.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'The lock file records the exact version and its checksums (`hashes`). Commit it to version control, so every teammate and CI run gets the same provider build.\n\nNow loosen the constraint in `terraform.tf` to `">= 3.0"`, which allows 4.x too, and run plain `terraform init`, without `-upgrade`.',
          docs: [DOCS.lockFile],
        },
        {
          kind: 'predict',
          id: 'predict-loose',
          question: {
            kind: 'single',
            prompt: 'The constraint is now `">= 3.0"` and the lock file says 3.9.0. What does plain `terraform init` do?',
            options: ['Upgrades to 4.7.0, the newest allowed version', 'Keeps 3.9.0 from the lock file, because it still matches the constraint', 'Fails, because the lock file and the constraint differ', 'Deletes the lock file'],
            answer: 1,
            explain: 'Init reuses the locked version whenever it still satisfies the constraints. Only `terraform init -upgrade` looks for newer versions.',
          },
        },
        {
          kind: 'paste',
          id: 'init-loose',
          label: 'Init output after loosening the constraint',
          command: 'terraform init -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Reusing previous version of kreuzwerker/docker from the dependency lock file', describe: 'The line `Reusing previous version of kreuzwerker/docker from the dependency lock file`', hint: 'Run plain `terraform init`, without `-upgrade`, and keep `.terraform.lock.hcl`. If you already upgraded, set the constraint back to `"~> 3.9"`, run `terraform init -upgrade` to return to 3.9.0, then loosen it again.' },
            { kind: 'textMatches', regex: 'Using previously-installed kreuzwerker/docker v3\\.', describe: 'A line saying the previously installed 3.x provider is used', hint: 'If this shows v4.x, init upgraded. That happens with `-upgrade`, or when the lock file is missing.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-loose',
          pasteId: 'init-loose',
          explain: 'The lock file pins the selection, not the constraint. Loosening the constraint changes nothing until someone runs `terraform init -upgrade`, which is a deliberate, reviewable step.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform init -upgrade`. It ignores the locked version, picks the newest version that matches `>= 3.0`, and updates `.terraform.lock.hcl`.',
          docs: [DOCS.cmdInit],
        },
        {
          kind: 'paste',
          id: 'version-upgraded',
          label: 'Versions after init -upgrade',
          command: 'terraform version',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'provider registry\\.terraform\\.io/kreuzwerker/docker v4\\.\\d+\\.\\d+', describe: 'The kreuzwerker/docker provider at a 4.x version', hint: 'Check the constraint in `terraform.tf` is `">= 3.0"` and that you ran `terraform init -upgrade`, not plain `terraform init`.' },
          ],
        },
      ],
      cleanup: 'Nothing was created, so there is nothing to destroy. If you ran `terraform apply` anyway, run `terraform destroy` in the exercise folder. Delete the folder when you’re done.',
    },
    gcp: {
      prerequisites: ['Terraform 1.12 (`terraform version`)', 'Internet access to registry.terraform.io (init downloads the provider). No GCP project is needed: nothing is applied'],
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'main.tf', content: gMainTf },
      ],
      docs: [DOCS.providerRequirements, DOCS.versionConstraints, DOCS.lockFile, DOCS.cmdInit, DOCS.cmdVersion],
      steps: [
        {
          kind: 'predict',
          id: 'predict-unpinned',
          question: {
            kind: 'single',
            prompt: '`main.tf` uses a `google_storage_bucket` resource, but `required_providers` is still empty (only a TODO comment). What does `terraform init` do?',
            options: [
              'Fails: every provider must be declared',
              'Installs the newest hashicorp/google, because providers without a source default to the hashicorp namespace',
              'Installs nothing; providers are downloaded at apply time',
              'Asks which Google provider to use',
            ],
            answer: 1,
            explain: 'A provider with no `source` gets the implied address `registry.terraform.io/hashicorp/<name>`. hashicorp/google exists, so init works, but with no constraint it takes the newest version, including a new major release.',
          },
        },
        {
          kind: 'paste',
          id: 'init-unpinned',
          label: 'Init output with the TODO left in',
          command: 'terraform init -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Finding latest version of hashicorp/google', describe: 'The line `Finding latest version of hashicorp/google`', hint: 'Run init before you fill in the TODO, in a folder with only the starter files. If you already added a constraint, init looks for matching versions instead: undo it, delete `.terraform` and `.terraform.lock.hcl`, and run init again.' },
            { kind: 'textMatches', regex: 'Installed hashicorp/google v8\\.\\d+\\.\\d+', describe: 'An 8.x version of hashicorp/google installed', hint: 'With no constraint, init should install the newest release, an 8.x. If init reused a version, a lock file was already there: delete `.terraform.lock.hcl` and run init again.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-unpinned',
          pasteId: 'init-unpinned',
          explain: 'It worked only because the provider happens to live in the hashicorp namespace, and it picked whatever is newest today. Declare every provider with `source` and `version`, so a new major release can’t arrive unannounced.',
        },
        {
          kind: 'instruction',
          body: 'Complete the TODO in `terraform.tf`: declare the `google` provider with source `hashicorp/google` and a constraint that allows any 7.x release, but never 8.0 or later. Then run `terraform init` again, without `-upgrade`.',
          docs: [DOCS.providerRequirements, DOCS.versionConstraints],
        },
        {
          kind: 'predict',
          id: 'predict-locked',
          question: {
            kind: 'single',
            prompt: 'The lock file says 8.12.0 and the constraint is now `~> 7.0`. What does plain `terraform init` do?',
            options: ['Downgrades to the newest 7.x', 'Fails: the locked version doesn’t match, and you must run init -upgrade', 'Keeps 8.12.0 and warns', 'Deletes the lock file'],
            answer: 1,
            explain: 'Plain init never changes a locked selection. When the locked version no longer satisfies the constraint, it stops and tells you to run `terraform init -upgrade`.',
          },
        },
        {
          kind: 'paste',
          id: 'init-locked',
          label: 'Init after adding the constraint',
          command: 'terraform init -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: `locked provider registry\\.terraform\\.io/hashicorp/google\\s+8\\.\\d+\\.\\d+\\s+does\\s+not\\s+match\\s+configured\\s+version\\s+constraint\\s+${sameMajorFrom(7, 0, ';')}`, describe: 'The error that the locked 8.x version doesn’t match a constraint for 7.x only, such as `~> 7.0`', hint: 'Run plain `terraform init`, without `-upgrade`, right after adding `version = "~> 7.0"`. If init succeeded, the lock file was missing or already held a 7.x version.' },
            { kind: 'textMatches', regex: 'must\\s+use\\s+terraform\\s+init\\s+-upgrade', describe: 'The advice to use `terraform init -upgrade`', hint: 'This advice comes with the lock file error. Paste the complete init output.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-locked',
          pasteId: 'init-locked',
          explain: 'The lock file protects you from silent changes in either direction. Changing a selection, up or down, always takes an explicit `-upgrade`.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform init -upgrade`. It picks the newest 7.x release and rewrites `.terraform.lock.hcl`.',
          docs: [DOCS.cmdInit],
        },
        {
          kind: 'paste',
          id: 'version',
          label: 'Terraform and provider versions',
          command: 'terraform version',
          format: 'text',
          checks: [
            { kind: 'terraformVersion', min: '1.12.0' },
            { kind: 'textMatches', regex: 'provider registry\\.terraform\\.io/hashicorp/google v7\\.\\d+\\.\\d+', describe: 'The hashicorp/google provider at a 7.x version', hint: 'With v8.x, the upgrade hasn’t happened or the constraint allows 8.0: check `version = "~> 7.0"` and run `terraform init -upgrade`.' },
          ],
        },
        {
          kind: 'paste',
          id: 'lock',
          label: 'The dependency lock file',
          command: 'cat .terraform.lock.hcl',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'provider "registry\\.terraform\\.io/hashicorp/google"', describe: 'A `provider "registry.terraform.io/hashicorp/google"` block', hint: 'Init writes `.terraform.lock.hcl` when it succeeds. Run the command in the exercise folder.' },
            { kind: 'textMatches', regex: 'version\\s+= "7\\.\\d+\\.\\d+"', describe: 'The selected version, a 7.x release', hint: 'The `version` line records the exact selection. If it shows 8.x, run `terraform init -upgrade` with the `~> 7.0` constraint.' },
            { kind: 'textMatches', regex: `constraints = "${sameMajorFrom(7, 0, '"')}`, describe: 'A constraint that allows any 7.x release, but not 8.0, such as `~> 7.0`', hint: 'The `constraints` line copies the constraint from `required_providers`. Allow 7.x only, for example with `version = "~> 7.0"`. Already fixed it and this line is still the old one? Init rewrites it only when the selected version changes. Delete `.terraform.lock.hcl` and run plain `terraform init` again.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Commit the lock file, so every teammate and CI run gets the same provider build. Now loosen the constraint to `">= 7.0"`, which allows 8.x too, and run plain `terraform init`.',
          docs: [DOCS.lockFile],
        },
        {
          kind: 'predict',
          id: 'predict-loose',
          question: {
            kind: 'single',
            prompt: 'The constraint is now `">= 7.0"` and the lock file holds a 7.x version. What does plain `terraform init` do?',
            options: ['Upgrades to 8.12.0, the newest allowed version', 'Keeps the locked 7.x version, because it still matches', 'Fails, because the lock file and the constraint differ', 'Deletes the lock file'],
            answer: 1,
            explain: 'Init reuses the locked version whenever it still satisfies the constraints. Only `terraform init -upgrade` looks for newer versions.',
          },
        },
        {
          kind: 'paste',
          id: 'init-loose',
          label: 'Init after loosening the constraint',
          command: 'terraform init -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Reusing previous version of hashicorp/google from the dependency lock file', describe: 'The line `Reusing previous version of hashicorp/google from the dependency lock file`', hint: 'Run plain `terraform init`, without `-upgrade`, and keep `.terraform.lock.hcl`.' },
            { kind: 'textMatches', regex: 'Using previously-installed hashicorp/google v7\\.', describe: 'A line saying the installed 7.x provider is used', hint: 'If this shows v8.x, init upgraded. That happens with `-upgrade`, or when the lock file is missing.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-loose',
          pasteId: 'init-loose',
          explain: 'The lock file pins the selection, not the constraint. Loosening the constraint changes nothing until someone runs `terraform init -upgrade`.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform init -upgrade` once more. With `>= 7.0` it now picks the newest release overall.',
          docs: [DOCS.cmdInit],
        },
        {
          kind: 'paste',
          id: 'version-upgraded',
          label: 'Versions after init -upgrade',
          command: 'terraform version',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'provider registry\\.terraform\\.io/hashicorp/google v8\\.\\d+\\.\\d+', describe: 'The hashicorp/google provider at an 8.x version', hint: 'Check the constraint is `">= 7.0"` and that you ran `terraform init -upgrade`, not plain `terraform init`.' },
          ],
        },
      ],
      cleanup: 'Nothing was created, so there is nothing to destroy. If you ran `terraform apply` anyway, run `terraform destroy` in the exercise folder. Delete the folder when you’re done.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'Which versions does `version = "~> 1.4.2"` allow?',
      options: ['1.4.2 and any later 1.x', '1.4.2 up to, but not including, 1.5.0', 'Exactly 1.4.2', 'Any version from 1.4.2 on, including 2.x'],
      answer: 1,
      explain: '`~>` lets only the rightmost given number grow. With three parts, that is the patch number: `>= 1.4.2, < 1.5.0`.',
    },
    {
      kind: 'truefalse',
      prompt: 'You should add `.terraform.lock.hcl` to `.gitignore`, because init regenerates it.',
      answer: false,
      explain: 'Commit the lock file. It makes every run use the same provider versions and checksums. The `.terraform` directory, which holds the downloaded plugins, is what you leave out.',
    },
    {
      kind: 'single',
      prompt: 'What is the full source address Terraform assumes for a provider named `random` with no `source` given?',
      options: ['registry.terraform.io/random/random', 'registry.terraform.io/hashicorp/random', 'github.com/hashicorp/terraform-provider-random', 'random'],
      answer: 1,
      explain: 'Source addresses are `[hostname/]namespace/type`. The hostname defaults to `registry.terraform.io` and, for an implied provider, the namespace defaults to `hashicorp`.',
    },
    {
      kind: 'multi',
      prompt: 'Which statements about `terraform init -upgrade` are true? Select all that apply.',
      options: [
        'It picks the newest provider versions that match the constraints',
        'It updates `.terraform.lock.hcl`',
        'It upgrades the Terraform binary itself',
        'Plain `terraform init` does the same whenever a newer version exists',
      ],
      answers: [0, 1],
      explain: '`-upgrade` ignores the locked selections, chooses the newest matching versions and rewrites the lock file. It never touches the Terraform binary, and plain init keeps locked versions.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
