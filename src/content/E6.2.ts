import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E6.2/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E6.2/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E6.2/gcp/variables.tf?raw';
import gTfvars from '../../starter/E6.2/gcp/terraform.tfvars?raw';
import gImportsTf from '../../starter/E6.2/gcp/imports.tf?raw';
import terraformTf from '../../starter/E6.2/docker/terraform.tf?raw';
import importsTf from '../../starter/E6.2/docker/imports.tf?raw';

export const E6_2: Exercise = {
  id: 'E6.2',
  objective: 6,
  title: 'Import existing infrastructure',
  summary: 'Create a container or bucket by hand, import it with an import block, and review the generated config before applying.',
  minutes: 25,
  concepts: ['import block', 'terraform plan -generate-config-out', 'reviewing generated configuration', 'Plan: 1 to import'],
  variants: {
    docker: {
      vm: { previewPorts: [] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'imports.tf', content: importsTf },
      ],
      docs: [DOCS.importBlock, DOCS.generateConfig, DOCS.dockerContainer, DOCS.lifecycle],
      steps: [
        {
          kind: 'instruction',
          body: 'First, create a container the way someone might have before Terraform: by hand. In any terminal, run:\n\n```\ndocker run -d --name imported-{{token}} nginx:stable-alpine\n```\n\nThen print its full ID, which is what the docker provider uses to import a container:\n\n```\ndocker inspect --format "{{.Id}}" imported-{{token}}\n```',
        },
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E6.2`), run `terraform init`. Then complete the TODO in `imports.tf`: an `import` block with `to = docker_container.imported` and `id` set to the full ID you just printed, in quotes.\n\nThere’s no resource block for `docker_container.imported` yet. Terraform can write one for you.',
          docs: [DOCS.importBlock],
        },
        {
          kind: 'predict',
          id: 'predict-generate',
          question: {
            kind: 'planCounts',
            prompt: 'You run `terraform plan -generate-config-out=generated.tf`. Terraform writes a resource block that describes the running container. What does the plan report?',
            expected: { import: 1, add: 1, change: 0, destroy: 1 },
            explain: 'Surprisingly, it imports the container and then replaces it. One generated argument doesn’t match the running container and forces replacement.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-generate',
          label: 'Plan with generated configuration',
          command: 'terraform plan -generate-config-out=generated.tf -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Terraform has generated configuration and written it to generated\\.tf', describe: 'The note that Terraform wrote generated configuration to `generated.tf`', hint: '“No changes” means there’s no import block: check imports.tf. “Target generated file already exists” means generated.tf is left from an earlier try: delete it and run the command again.' },
            { kind: 'planSummary', import: 1, add: 1, change: 0, destroy: 1, hint: 'The plan should import one container and replace it. A different result usually means the import block’s `id` isn’t the full container ID: print it again with `docker inspect`.' },
            { kind: 'textMatches', regex: '# Warning: this will destroy the imported resource', describe: 'The warning `this will destroy the imported resource`', hint: 'This warning comes with the replacement. Run the plan on a fresh generated.tf, before editing it.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-generate',
          pasteId: 'plan-generate',
          explain: 'Applying this would destroy the container you wanted to adopt. Generated configuration is a starting point, not a finished result; Terraform even warns that config generation is experimental. Always read the plan before applying an import.',
        },
        {
          kind: 'instruction',
          body: 'Open `generated.tf` and find the cause: in the plan, look for `# forces replacement`. It’s `env`. The generated file says `env = null`, but the running container has the environment variables its image set, such as `PATH` and `NGINX_VERSION`.\n\nFix it: delete the `env = null` line, and add `lifecycle { ignore_changes = [env] }` inside the resource block. (Copying the exact values would work too, but they change with every nginx release.)',
          docs: [DOCS.lifecycle],
        },
        {
          kind: 'predict',
          id: 'predict-fixed',
          question: {
            kind: 'planCounts',
            prompt: 'What does `terraform plan` report now?',
            expected: { import: 1, add: 0, change: 1, destroy: 0 },
            explain: 'The import stays, the replacement is gone. One in-place change remains: Terraform records a few provider settings, such as `must_run` and `wait_timeout`, that Docker doesn’t store. The container itself isn’t touched.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-fixed',
          label: 'Plan after fixing generated.tf',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', import: 1, add: 0, change: 1, destroy: 0, hint: 'If it still says “1 to add, 1 to destroy”, look for `# forces replacement` in the plan: the `env = null` line must be gone and `ignore_changes = [env]` set in a lifecycle block.' },
            { kind: 'textMatches', regex: '# docker_container\\.imported will be updated in-place', describe: 'A line saying `docker_container.imported` will be updated in-place', hint: 'The container should be updated in place, not replaced. Check the lifecycle block is inside the resource block in generated.tf.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-fixed',
          pasteId: 'plan-fixed',
          explain: 'Now the plan is safe: one import and an update that only fills in provider settings. This is the normal import workflow: generate, review, fix, plan until it’s safe, then apply.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` and answer `yes`. It reports “1 imported, 0 added, 1 changed”. Then list the state.',
        },
        {
          kind: 'paste',
          id: 'state-list',
          label: 'State list after the import',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceExists', address: 'docker_container.imported', hint: 'Run `terraform apply` and answer `yes`; a plan alone imports nothing.' },
            { kind: 'resourceCount', type: 'docker_container', count: 1, hint: 'There should be exactly one container in the state, the imported one.' },
          ],
        },
        {
          kind: 'paste',
          id: 'plan-after',
          label: 'Plan after the import',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'No changes\\. Your infrastructure matches the configuration\\.', describe: 'The line `No changes. Your infrastructure matches the configuration.`', hint: 'If the plan still shows the import, the apply didn’t run or didn’t finish. Run `terraform apply` again.' },
          ],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder: Terraform manages the imported container now, so it removes it. Then check `docker ps -a` shows no `imported-{{token}}` container.',
    },
    gcp: {
      prerequisites: [...GCP_PREREQS, 'The gcloud CLI, to create a bucket outside Terraform'],
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'providers.tf', content: gProvidersTf },
        { path: 'variables.tf', content: gVariablesTf },
        { path: 'terraform.tfvars', content: gTfvars },
        { path: 'imports.tf', content: gImportsTf },
      ],
      docs: [DOCS.importBlock, DOCS.generateConfig, DOCS.googleBucket],
      steps: [
        {
          kind: 'instruction',
          body: 'First, create a bucket the way someone might have before Terraform: by hand. In any terminal, run:\n\n```\ngcloud storage buckets create gs://imported-{{token}} --location=US-CENTRAL1 --uniform-bucket-level-access\n```\n\nFor a bucket, the import ID is simply its name.',
        },
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E6.2`), put your project ID in `terraform.tfvars` and run `terraform init`. Then complete the TODO in `imports.tf`: an `import` block with `to = google_storage_bucket.imported` and `id = "imported-{{token}}"`.\n\nThere’s no resource block for `google_storage_bucket.imported` yet. Terraform can write one for you.',
          docs: [DOCS.importBlock],
        },
        {
          kind: 'predict',
          id: 'predict-generate',
          question: {
            kind: 'planCounts',
            prompt: 'You run `terraform plan -generate-config-out=generated.tf`. Terraform writes a resource block that describes the bucket. What does the plan report?',
            expected: { import: 1, add: 0, change: 0, destroy: 0 },
            explain: 'The generated block describes the bucket exactly as it is, so the plan only imports it. That isn’t always so: some resources generate an argument that doesn’t match and forces a replacement, so always read the plan.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-generate',
          label: 'Plan with generated configuration',
          command: 'terraform plan -generate-config-out=generated.tf -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Terraform has generated configuration and written it to generated\\.tf', describe: 'The note that Terraform wrote generated configuration to `generated.tf`', hint: '“No changes” means there’s no import block: check imports.tf. “Target generated file already exists” means generated.tf is left from an earlier try: delete it and run the command again.' },
            { kind: 'planSummary', import: 1, add: 0, change: 0, destroy: 0, hint: 'The plan should import one bucket and change nothing. “Cannot import non-existent remote object” means the bucket doesn’t exist or the `id` is misspelled: it must be `imported-{{token}}`.' },
            { kind: 'textMatches', regex: '# google_storage_bucket\\.imported will be imported', describe: 'A line saying `google_storage_bucket.imported` will be imported', hint: 'The import block’s `to` must be `google_storage_bucket.imported`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-generate',
          pasteId: 'plan-generate',
          explain: 'A clean import. Terraform also warns that config generation is experimental: the generated file is a starting point to review, not a finished result.',
        },
        {
          kind: 'instruction',
          body: 'Open `generated.tf` and review it as you would a colleague’s code:\n\n- It hard-codes your project ID. Replace that line with `project = var.project_id`.\n- It has `labels = {}`. Give the bucket an owner instead: `labels = { owner = "{{token}}" }`.\n\nKeep the rest as it is.',
        },
        {
          kind: 'predict',
          id: 'predict-fixed',
          question: {
            kind: 'planCounts',
            prompt: 'What does `terraform plan` report now?',
            expected: { import: 1, add: 0, change: 1, destroy: 0 },
            explain: '`var.project_id` has the same value as before, so it changes nothing. The new label is a real difference, and labels change in place: one import plus one in-place update, applied together.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-fixed',
          label: 'Plan after editing generated.tf',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', import: 1, add: 0, change: 1, destroy: 0, hint: '“0 to change” means the label isn’t set: add `labels = { owner = "{{token}}" }` in generated.tf. “Reference to undeclared input variable” means the variable is misspelled: it is `var.project_id`.' },
            { kind: 'textMatches', regex: '# google_storage_bucket\\.imported will be updated in-place', describe: 'A line saying `google_storage_bucket.imported` will be updated in-place', hint: 'The bucket should be updated in place. If it must be replaced, a generated argument such as `location` or `name` was changed: put it back.' },
            { kind: 'textMatches', regex: '\\+ "owner" = "{{token}}"', describe: 'The new label `owner = "{{token}}"`', hint: 'Set `labels = { owner = "{{token}}" }`, with this attempt’s token.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-fixed',
          pasteId: 'plan-fixed',
          explain: 'This is the normal import workflow: generate, review, tidy, plan until it shows exactly what you intend, then apply. The import and the change happen in the same apply.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` and answer `yes`. It reports “1 imported, 0 added, 1 changed”. Then list the state.',
        },
        {
          kind: 'paste',
          id: 'state-list',
          label: 'State list after the import',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceExists', address: 'google_storage_bucket.imported', hint: 'Run `terraform apply` and answer `yes`; a plan alone imports nothing.' },
            { kind: 'resourceCount', type: 'google_storage_bucket', count: 1, hint: 'There should be exactly one bucket in the state, the imported one.' },
          ],
        },
        {
          kind: 'paste',
          id: 'plan-after',
          label: 'Plan after the import',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'No changes\\. Your infrastructure matches the configuration\\.', describe: 'The line `No changes. Your infrastructure matches the configuration.`', hint: 'If the plan still shows the import, the apply didn’t run or didn’t finish. Run `terraform apply` again.' },
          ],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder: Terraform manages the imported bucket now, so it removes it. Then check `gcloud storage ls` shows no `imported-{{token}}` bucket.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'What does an import block do when you run `terraform plan`?',
      options: [
        'Imports the object immediately and writes the state',
        'Shows the import as part of the plan; the state changes only when you apply',
        'Creates the object if it doesn’t exist',
        'Nothing; import blocks are only read by terraform import',
      ],
      answer: 1,
      explain: 'Import blocks are planned like any other change, so you can review them. The older `terraform import` command writes the state immediately, without a plan.',
    },
    {
      kind: 'truefalse',
      prompt: 'After a successful import, the import block must be deleted, or the next apply imports the object again.',
      answer: false,
      explain: 'Once the object is in the state, the import block has nothing more to do and the plan shows no import. You can keep it as a record or delete it.',
    },
    {
      kind: 'single',
      prompt: 'What must exist before `terraform plan` can import an object?',
      options: [
        'Only the import block',
        'The import block and a resource block for its `to` address, or `-generate-config-out` to create one',
        'A backup of the state',
        'A moved block',
      ],
      answer: 1,
      explain: 'Terraform needs configuration for the imported resource. Write the resource block yourself, or let `-generate-config-out` draft it and review it.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 2 },
};
