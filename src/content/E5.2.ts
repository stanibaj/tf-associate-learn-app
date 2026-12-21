import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E5.2/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E5.2/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E5.2/gcp/variables.tf?raw';
import gTfvars from '../../starter/E5.2/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E5.2/gcp/main.tf?raw';
import gOutputsTf from '../../starter/E5.2/gcp/outputs.tf?raw';

export const E5_2: Exercise = {
  id: 'E5.2',
  objective: 5,
  title: 'Registry modules and versions',
  summary: 'Use a public module from the Terraform Registry, pinned with a version constraint.',
  minutes: 20,
  concepts: ['Terraform Registry', 'module source', 'module version constraints', 'submodules', 'terraform init', 'provider requirements from modules'],
  variants: {
    gcp: {
      prerequisites: GCP_PREREQS,
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'providers.tf', content: gProvidersTf },
        { path: 'variables.tf', content: gVariablesTf },
        { path: 'terraform.tfvars', content: gTfvars },
        { path: 'main.tf', content: gMainTf },
        { path: 'outputs.tf', content: gOutputsTf },
      ],
      docs: [DOCS.cloudStorageModule, DOCS.moduleSources, DOCS.moduleVersion, DOCS.versionConstraints, DOCS.cmdInit, DOCS.cmdProviders],
      steps: [
        {
          kind: 'instruction',
          body: `In the exercise folder you made in Set up (\`tf-practice/E5.2\`), put your project ID in \`terraform.tfvars\`.

Then complete the TODO in \`main.tf\`: a \`module "bucket"\` block that calls the registry module \`terraform-google-modules/cloud-storage/google\`, submodule \`simple_bucket\`. In a source address, \`//\` separates the package from the folder inside it: \`terraform-google-modules/cloud-storage/google//modules/simple_bucket\`.

Pin it with a \`version\` constraint that allows any 12.x release from 12.4 on, but never 13.0. The module page under Reference docs lists its inputs.`,
          docs: [DOCS.cloudStorageModule, DOCS.moduleSources, DOCS.versionConstraints],
        },
        {
          kind: 'predict',
          id: 'predict-init',
          question: {
            kind: 'single',
            prompt: 'You run `terraform init`. What happens to the module?',
            options: [
              'Nothing until `terraform apply`, which fetches modules as it needs them',
              'Init downloads the newest matching release from the registry into `.terraform/modules`, plus any modules it calls',
              'Init records the module in `.terraform.lock.hcl`, like a provider',
              'Init fails: registry modules need a Git URL',
            ],
            answer: 1,
            explain: 'Init resolves the version constraint against the registry and downloads the module, and any modules it calls in turn, into `.terraform/modules`. The lock file only records providers, not modules.',
          },
        },
        {
          kind: 'paste',
          id: 'init',
          label: 'Init output',
          command: 'terraform init -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Downloading registry\\.terraform\\.io/terraform-google-modules/cloud-storage/google 12\\.\\d+\\.\\d+ for bucket\\.\\.\\.', describe: 'A line saying a 12.x release of the cloud-storage module was downloaded for `bucket`', hint: 'Check the `module "bucket"` block: the source must be `terraform-google-modules/cloud-storage/google//modules/simple_bucket`, and the version constraint `~> 12.4`. If init shows no “Initializing modules…” download at all, the module block is missing or still commented out.' },
            { kind: 'textMatches', regex: '- bucket in \\.terraform/modules/bucket/modules/simple_bucket', describe: 'The line `- bucket in .terraform/modules/bucket/modules/simple_bucket`', hint: 'The part after `//` in the source picks the folder inside the package. It must be `//modules/simple_bucket`.' },
            { kind: 'textMatches', regex: 'Terraform has been successfully initialized!', describe: 'The line `Terraform has been successfully initialized!`', hint: 'Init stopped with an error. Read the error above it; a provider version error usually means the version constraint isn’t `~> 12.4`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-init',
          pasteId: 'init',
          explain: 'Init downloaded the whole package once, then pointed `bucket` at its `modules/simple_bucket` folder. It also downloaded a second module, `kms`, because simple_bucket calls it. Modules can call modules, and init fetches the whole tree.',
        },
        {
          kind: 'predict',
          id: 'predict-plan',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan` report?',
            expected: { add: 1, change: 0, destroy: 0 },
            explain: 'With these inputs the module creates just one bucket. Its other resources (IAM members, the KMS key) are switched off by default, through `count` or `for_each` on empty inputs.',
          },
        },
        {
          kind: 'paste',
          id: 'plan',
          label: 'Plan output',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 0, hint: 'The module should create one bucket. More resources usually means extra inputs, such as `iam_members`, were set; fewer means the folder already has state.' },
            { kind: 'textMatches', regex: '# module\\.bucket\\.google_storage_bucket\\.bucket will be created', describe: 'A line saying `module.bucket.google_storage_bucket.bucket` will be created', hint: 'The address starts with `module.<call name>`. Check the block is named `module "bucket"`.' },
            { kind: 'textMatches', regex: 'name\\s+= "web-{{token}}"', describe: 'The bucket name `web-{{token}}` in the plan', hint: 'Pass `name = "web-{{token}}"` to the module, with this attempt’s token.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-plan',
          pasteId: 'plan',
          explain: 'You wrote nine lines and got a bucket configured the way the module’s authors recommend, such as with versioning on. That is the value of a registry module; the cost is learning its inputs and trusting its authors, which is why you pin its version.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` and answer `yes`.',
        },
        {
          kind: 'paste',
          id: 'output-json',
          label: 'Outputs as JSON',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'bucket_url', value: 'gs://web-{{token}}', hint: 'The root output reads the module’s `url` output as `module.bucket.url`. Apply first, with the name `web-{{token}}`.' },
          ],
        },
        {
          kind: 'paste',
          id: 'state-list',
          label: 'Resources in the state',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^module\\.bucket\\.google_storage_bucket\\.bucket$', flags: 'm', describe: 'The line `module.bucket.google_storage_bucket.bucket`', hint: 'Run `terraform apply` first, then `terraform state list` in the exercise folder.' },
            { kind: 'textMatches', regex: '^module\\.bucket\\.data\\.google_storage_project_service_account\\.gcs_account$', flags: 'm', describe: 'The module’s data source, `module.bucket.data.google_storage_project_service_account.gcs_account`', hint: 'The module reads this data source on every run. If it’s missing, the apply didn’t finish.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'The state holds what the module created under its own prefix, including a data source you never wrote. Run `terraform destroy` and answer `yes` now; the last step changes only the configuration.\n\nThen change the module’s constraint to `"~> 11.0"`, an older major version, and run plain `terraform init`, without `-upgrade`.',
          docs: [DOCS.moduleVersion],
        },
        {
          kind: 'predict',
          id: 'predict-11',
          question: {
            kind: 'single',
            prompt: 'Version 11 of the module requires hashicorp/google below 8.0. Your `terraform.tf` says `~> 8.12`, and the lock file holds 8.12.0. What does `terraform init` do?',
            options: [
              'Keeps module 12.4.1, because modules are locked like providers',
              'Downloads module 11.x, then fails because no google version satisfies both the module and your configuration',
              'Downloads module 11.x and installs google 7.x',
              'Ignores the module’s provider requirement',
            ],
            answer: 1,
            explain: 'Modules aren’t in the lock file, so init fetches a release matching the new constraint straight away. But a module’s `required_providers` adds to yours, and `< 8.0` and `~> 8.12` can’t both hold.',
          },
        },
        {
          kind: 'paste',
          id: 'init-11',
          label: 'Init with the module at ~> 11.0',
          command: 'terraform init -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Downloading registry\\.terraform\\.io/terraform-google-modules/cloud-storage/google 11\\.\\d+\\.\\d+ for bucket\\.\\.\\.', describe: 'A line saying an 11.x release of the module was downloaded', hint: 'Change the module’s `version` to `"~> 11.0"`, save main.tf, and run `terraform init`. A 12.x download means the change wasn’t saved.' },
            { kind: 'textMatches', regex: 'does not match configured version constraint[\\s\\S]*<\\s*8\\.0\\.0[\\s\\S]*~> 8\\.12', describe: 'The error listing the combined constraint, with both `< 8.0.0` and `~> 8.12`', hint: 'Keep `version = "~> 8.12"` for google in `terraform.tf`. The error appears because the module wants google below 8.0 and the root wants 8.12 or newer.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-11',
          pasteId: 'init-11',
          explain: 'Terraform merges every `required_providers` constraint, from the root and from every module, into one list, and a provider version must satisfy all of them. `terraform providers` shows which module asks for what. Set the module back to `"~> 12.4"` and run `terraform init` to fix the folder.',
        },
      ],
      cleanup: 'You destroyed the bucket before the last step. Check `gcloud storage ls` shows no `web-{{token}}` bucket; if it’s still there, set the module version back to `"~> 12.4"`, run `terraform init`, then `terraform destroy`.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'What does `version = "~> 12.4"` allow for a module?',
      options: ['Exactly 12.4.0', '12.4.0 and any later 12.x release, but not 13.0', 'Any version from 12.4 on, including 13.x', 'Only 12.4.x patch releases'],
      answer: 1,
      explain: '`~>` allows the rightmost given number to increase. With two numbers, `~> 12.4` means `>= 12.4, < 13.0`. With three, `~> 12.4.0` would mean `>= 12.4.0, < 12.5.0`.',
    },
    {
      kind: 'truefalse',
      prompt: 'The `version` argument works for modules from a local path, such as `source = "./modules/site"`.',
      answer: false,
      explain: '`version` is only for registry sources (public or private). Local paths have no versions; Git sources select one with `?ref=` in the URL.',
    },
    {
      kind: 'single',
      prompt: 'Where are module versions recorded so that every teammate gets the same one?',
      options: [
        'In `.terraform.lock.hcl`, next to providers',
        'Nowhere: the lock file covers providers only, so pin modules with a version constraint',
        'In the state file',
        'In `.terraform/modules`, which you commit',
      ],
      answer: 1,
      explain: 'The dependency lock file records providers only. For modules, the version constraint is all there is: pin it tightly enough that a new release can’t surprise you.',
    },
    {
      kind: 'multi',
      prompt: 'Which are valid module sources? Pick all that apply.',
      options: [
        '`terraform-google-modules/network/google`',
        '`./modules/web`',
        '`git::https://example.com/vpc.git?ref=v1.2.0`',
        '`hashicorp/google`',
      ],
      answers: [0, 1, 2],
      explain: 'Registry addresses have three parts, namespace/name/provider. Local paths start with `./` or `../`, and Git sources use `git::`. `hashicorp/google` is a provider address, not a module.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
