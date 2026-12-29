import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E4.5/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E4.5/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E4.5/gcp/variables.tf?raw';
import gTfvars from '../../starter/E4.5/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E4.5/gcp/main.tf?raw';
import gOutputsTf from '../../starter/E4.5/gcp/outputs.tf?raw';
import terraformTf from '../../starter/E4.5/docker/terraform.tf?raw';
import variablesTf from '../../starter/E4.5/docker/variables.tf?raw';
import tfvars from '../../starter/E4.5/docker/terraform.tfvars?raw';
import mainTf from '../../starter/E4.5/docker/main.tf?raw';
import outputsTf from '../../starter/E4.5/docker/outputs.tf?raw';

export const E4_5: Exercise = {
  id: 'E4.5',
  objective: 4,
  title: 'Sensitive values and secrets',
  summary: 'Mark a variable and an output sensitive, then find out where the value is still plain text.',
  minutes: 20,
  concepts: ['sensitive variables', 'sensitive outputs', 'terraform output -json', 'secrets in state', 'ephemeral variables'],
  variants: {
    docker: {
      vm: { previewPorts: [] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'variables.tf', content: variablesTf },
        { path: 'terraform.tfvars', content: tfvars },
        { path: 'main.tf', content: mainTf },
        { path: 'outputs.tf', content: outputsTf },
      ],
      docs: [DOCS.sensitiveVariable, DOCS.sensitiveOutput, DOCS.sensitiveState, DOCS.ephemeralVariable, DOCS.cmdOutput],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E4.5`), run `terraform init`. The variable `api_key` is marked `sensitive = true`; its practice value is in `terraform.tfvars`. The container gets it as an environment variable, and `outputs.tf` exports it.',
        },
        {
          kind: 'predict',
          id: 'predict-output-error',
          question: {
            kind: 'single',
            prompt: 'The output `api_key_used` returns the sensitive variable but is not marked sensitive itself. What does `terraform plan` do?',
            options: ['Plans normally and prints the key', 'Fails: a root output that contains sensitive data must be marked sensitive', 'Plans normally and prints <sensitive>', 'Removes the sensitive flag from the variable'],
            answer: 1,
            explain: 'Terraform won’t let sensitive data leave through a root module output by accident. You must confirm it with `sensitive = true` on the output.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-output-error',
          label: 'Plan with the unmarked output',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Output refers to sensitive values', describe: 'The error `Output refers to sensitive values`', hint: 'Run the plan before changing outputs.tf. If you already added `sensitive = true` there, remove it for this step.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-output-error',
          pasteId: 'plan-output-error',
          explain: 'Sensitivity propagates: anything derived from a sensitive value is sensitive too. For a root output, Terraform makes you state that intent explicitly.',
        },
        {
          kind: 'instruction',
          body: 'Add `sensitive = true` to the output in `outputs.tf`. Run `terraform apply` and look at the plan: the `env` value is shown as `(sensitive value)`. Answer `yes`.',
          docs: [DOCS.sensitiveOutput],
        },
        {
          kind: 'paste',
          id: 'output',
          label: 'terraform output',
          command: 'terraform output -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^api_key_used = <sensitive>$', flags: 'm', describe: 'The line `api_key_used = <sensitive>`', hint: 'If you see the key itself, the output isn’t marked sensitive. If you see “No outputs found”, apply first.' },
          ],
        },
        {
          kind: 'predict',
          id: 'predict-json',
          question: {
            kind: 'single',
            prompt: 'What does `terraform output -json` show for `api_key_used`?',
            options: ['"<sensitive>"', 'The real value, with `"sensitive": true` next to it', 'Nothing: sensitive outputs are left out', 'An error'],
            answer: 1,
            explain: 'JSON output is meant for scripts and pipelines, which need real values. Terraform prints the value and flags it as sensitive.',
          },
        },
        {
          kind: 'paste',
          id: 'output-json',
          label: 'terraform output -json',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputSensitive', name: 'api_key_used', hint: 'The output must have `sensitive = true` in outputs.tf, followed by an apply.' },
            { kind: 'outputEquals', name: 'api_key_used', value: 'key-{{token}}-practice-only', hint: 'The value comes from `terraform.tfvars`. Use the starter files downloaded for this attempt, so the key carries your current token, then apply again.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-json',
          pasteId: 'output-json',
          explain: '`sensitive` only hides values in the normal CLI output. Anyone who can run `terraform output -json` sees the real value.',
        },
        {
          kind: 'paste',
          id: 'show',
          label: 'State as JSON',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'attrMatches', address: 'docker_container.web', path: 'env[0]', regex: '^API_KEY=key-{{token}}-practice-only$', hint: 'The container’s `env` should hold the key. Run `terraform apply` first, with the starter files for this attempt.' },
            { kind: 'tokenPresent' },
          ],
        },
        {
          kind: 'instruction',
          body: 'There it is in plain text: the state stores every attribute, sensitive or not. In this run the key appears twice in `terraform.tfstate`, once in the container and once in the output. Protect state like a password file: use a remote backend that encrypts it at rest, restrict who can read it, and never commit it.\n\nTerraform 1.10 added a way to keep a value out of state entirely: ephemeral variables. In `variables.tf`, change `sensitive = true` to `ephemeral = true`.',
          docs: [DOCS.sensitiveState, DOCS.ephemeralVariable],
        },
        {
          kind: 'predict',
          id: 'predict-ephemeral',
          question: {
            kind: 'single',
            prompt: 'The ephemeral variable still feeds the container’s `env` argument and the output. What does `terraform plan` do?',
            options: [
              'Plans normally and keeps the key out of state',
              'Fails: an ephemeral value can’t go into an argument that is stored in state',
              'Stores the key in state anyway, with a warning',
              'Treats the variable as sensitive instead',
            ],
            answer: 1,
            explain: 'Ephemeral values exist only during a run. Terraform allows them only where nothing is persisted: write-only arguments, provider configuration, locals and ephemeral outputs.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-ephemeral',
          label: 'Plan with the ephemeral variable',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Invalid use of ephemeral value', describe: 'The error `Invalid use of ephemeral value`', hint: 'Change `sensitive = true` to `ephemeral = true` in `variables.tf`, and leave main.tf and outputs.tf as they are.' },
            { kind: 'textMatches', regex: 'not a write-only\\s+attribute and must be persisted to state', describe: 'The reason: `env` is not a write-only attribute and must be persisted to state', hint: 'This explanation comes with the error for `env`. If you only see an error about the output, check that main.tf still uses `var.api_key` in `env`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-ephemeral',
          pasteId: 'plan-ephemeral',
          explain: 'kreuzwerker/docker 3.9 has no write-only arguments, so an ephemeral value has nowhere to go in this container. Providers add write-only arguments (Terraform 1.11 and later) for things like database passwords; until then, sensitive plus a protected backend is the practical choice.',
        },
        {
          kind: 'instruction',
          body: 'Change `ephemeral = true` back to `sensitive = true`, so the configuration is valid again for the cleanup.',
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `docker ps -a` shows no `web-{{token}}` container. The state file still contained the key, so delete `terraform.tfstate*` when you delete the folder.',
    },
    gcp: {
      prerequisites: GCP_PREREQS,
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'providers.tf', content: gProvidersTf },
        { path: 'variables.tf', content: gVariablesTf },
        { path: 'main.tf', content: gMainTf },
        { path: 'outputs.tf', content: gOutputsTf },
        { path: 'terraform.tfvars', content: gTfvars },
      ],
      docs: [DOCS.sensitiveVariable, DOCS.sensitiveOutput, DOCS.sensitiveState, DOCS.ephemeralVariable, DOCS.googleBucketObject],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E4.5`), put your project ID in `terraform.tfvars` and run `terraform init`. The variable `api_key` is marked `sensitive = true`; its practice value is in `terraform.tfvars`. An object `config.env` in the bucket gets it as its content, and `outputs.tf` exports it.',
        },
        {
          kind: 'predict',
          id: 'predict-output-error',
          question: {
            kind: 'single',
            prompt: 'The output `api_key_used` returns the sensitive variable but is not marked sensitive itself. What does `terraform plan` do?',
            options: ['Plans normally and prints the key', 'Fails: a root output that contains sensitive data must be marked sensitive', 'Plans normally and prints <sensitive>', 'Removes the sensitive flag from the variable'],
            answer: 1,
            explain: 'Terraform won’t let sensitive data leave through a root module output by accident. You must confirm it with `sensitive = true` on the output.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-output-error',
          label: 'Plan with the unmarked output',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Output refers to sensitive values', describe: 'The error `Output refers to sensitive values`', hint: 'Run the plan before changing outputs.tf. If you already added `sensitive = true` there, remove it for this step.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-output-error',
          pasteId: 'plan-output-error',
          explain: 'Sensitivity propagates: anything derived from a sensitive value is sensitive too. For a root output, Terraform makes you state that intent explicitly.',
        },
        {
          kind: 'instruction',
          body: 'Add `sensitive = true` to the output in `outputs.tf`. Run `terraform apply` and look at the plan: the object’s `content` is shown as `(sensitive value)`. Answer `yes`.',
          docs: [DOCS.sensitiveOutput],
        },
        {
          kind: 'paste',
          id: 'output',
          label: 'terraform output',
          command: 'terraform output -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^api_key_used = <sensitive>$', flags: 'm', describe: 'The line `api_key_used = <sensitive>`', hint: 'If you see the key itself, the output isn’t marked sensitive. If you see “No outputs found”, apply first.' },
          ],
        },
        {
          kind: 'predict',
          id: 'predict-json',
          question: {
            kind: 'single',
            prompt: 'What does `terraform output -json` show for `api_key_used`?',
            options: ['"<sensitive>"', 'The real value, with `"sensitive": true` next to it', 'Nothing: sensitive outputs are left out', 'An error'],
            answer: 1,
            explain: 'JSON output is meant for scripts and pipelines, which need real values. Terraform prints the value and flags it as sensitive.',
          },
        },
        {
          kind: 'paste',
          id: 'output-json',
          label: 'terraform output -json',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputSensitive', name: 'api_key_used', hint: 'The output must have `sensitive = true` in outputs.tf, followed by an apply.' },
            { kind: 'outputEquals', name: 'api_key_used', value: 'key-{{token}}-practice-only', hint: 'The value comes from `terraform.tfvars`. Use the starter files downloaded for this attempt, so the key carries your current token, then apply again.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-json',
          pasteId: 'output-json',
          explain: '`sensitive` only hides values in the normal CLI output. Anyone who can run `terraform output -json` sees the real value.',
        },
        {
          kind: 'paste',
          id: 'show',
          label: 'State as JSON',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'attrMatches', address: 'google_storage_bucket_object.config', path: 'content', regex: '^API_KEY=key-{{token}}-practice-only$', hint: 'The object’s `content` should hold the key. Run `terraform apply` first, with the starter files for this attempt.' },
            { kind: 'tokenPresent' },
          ],
        },
        {
          kind: 'instruction',
          body: 'There it is in plain text: the state stores every attribute, sensitive or not. In this run the key appears twice in `terraform.tfstate`, once in the object and once in the output. It is also in the object itself, readable by anyone with access to the bucket. Protect state like a password file: use a remote backend that encrypts it at rest, restrict who can read it, and never commit it.\n\nTerraform 1.10 added a way to keep a value out of state entirely: ephemeral variables. In `variables.tf`, change `sensitive = true` to `ephemeral = true`.',
          docs: [DOCS.sensitiveState, DOCS.ephemeralVariable],
        },
        {
          kind: 'predict',
          id: 'predict-ephemeral',
          question: {
            kind: 'single',
            prompt: 'The ephemeral variable still feeds the object’s `content` argument and the output. What does `terraform plan` do?',
            options: [
              'Plans normally and keeps the key out of state',
              'Fails: an ephemeral value can’t go into an argument that is stored in state',
              'Stores the key in state anyway, with a warning',
              'Treats the variable as sensitive instead',
            ],
            answer: 1,
            explain: 'Ephemeral values exist only during a run. Terraform allows them only where nothing is persisted: write-only arguments, provider configuration, locals and ephemeral outputs.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-ephemeral',
          label: 'Plan with the ephemeral variable',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Invalid use of ephemeral value', describe: 'The error `Invalid use of ephemeral value`', hint: 'Change `sensitive = true` to `ephemeral = true` in `variables.tf`, and leave main.tf and outputs.tf as they are.' },
            { kind: 'textMatches', regex: 'not valid for "content", because it is not a write-only\\s+attribute and must be persisted to state', describe: 'The reason: `content` is not a write-only attribute and must be persisted to state', hint: 'This explanation comes with the error for `content`. If you only see an error about the output, check that main.tf still uses `var.api_key` in `content`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-ephemeral',
          pasteId: 'plan-ephemeral',
          explain: 'An object’s `content` is stored in state, so an ephemeral value can’t go there. Providers add write-only arguments (Terraform 1.11 and later) for things like database passwords; where a resource has none, sensitive plus a protected backend is the practical choice. The output failed too: only an output declared `ephemeral = true`, in a child module, may return an ephemeral value.',
        },
        {
          kind: 'instruction',
          body: 'Change `ephemeral = true` back to `sensitive = true`, so the configuration is valid again for the cleanup.',
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `gcloud storage ls` shows no `web-{{token}}` bucket. The state file still contained the key, so delete `terraform.tfstate*` when you delete the folder.',
    },
  },
  conceptQuestions: [
    {
      kind: 'truefalse',
      prompt: 'Marking a variable `sensitive = true` encrypts its value in the state file.',
      answer: false,
      explain: 'It only redacts the value in plan and apply output. The state stores it in plain text, which is why the backend and its access controls matter.',
    },
    {
      kind: 'multi',
      prompt: 'Where could someone still read the key in this exercise? Select all that apply.',
      options: ['terraform output -json', 'terraform.tfstate', 'terraform plan output', 'terraform show -json'],
      answers: [0, 1, 3],
      explain: 'Plan output redacts it as (sensitive value). JSON output and the state file show the real value.',
    },
    {
      kind: 'single',
      prompt: 'Which is the best way to keep a database password out of your Terraform code?',
      options: [
        'Commit it in terraform.tfvars',
        'Read it at run time, for example from a secrets manager through a data source, or from a TF_VAR_ environment variable',
        'Put it in a comment',
        'Mark it sensitive and commit it in variables.tf as the default',
      ],
      answer: 1,
      explain: 'Keep secrets out of version control. Supply them at run time from a secrets manager or the environment; the state still needs protecting.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 2 },
};
