import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E6.3/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E6.3/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E6.3/gcp/variables.tf?raw';
import gTfvars from '../../starter/E6.3/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E6.3/gcp/main.tf?raw';
import terraformTf from '../../starter/E6.3/docker/terraform.tf?raw';
import mainTf from '../../starter/E6.3/docker/main.tf?raw';

export const E6_3: Exercise = {
  id: 'E6.3',
  objective: 6,
  title: 'Drift and refresh-only mode',
  summary: 'Delete a container or bucket behind Terraform’s back and see how plan and refresh-only react.',
  minutes: 20,
  concepts: ['drift', 'refresh', 'terraform apply -refresh-only', 'state', 'terraform state list'],
  variants: {
    docker: {
      vm: { previewPorts: [8080] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)', 'Port 8080 free on this machine'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.cmdPlanModes, DOCS.driftTutorial, DOCS.cmdStateList, DOCS.cmdShow, DOCS.dockerContainer],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E6.3`), with the starter files in it, run `terraform init` and `terraform apply`. The apply creates the nginx image and a container `web-{{token}}` labelled `owner = "{{token}}"`.',
        },
        {
          kind: 'paste',
          id: 'show',
          label: 'State as JSON',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'resourceExists', address: 'docker_container.web', hint: 'Run `terraform apply` in the exercise folder first and check it finished with “Apply complete!”. `terraform show -json` lists only what is in the state.' },
            { kind: 'attrEquals', address: 'docker_container.web', path: 'name', value: 'web-{{token}}', hint: 'Look at the `name` argument of the container resource. It must be `web-{{token}}` with this attempt’s token; after “New attempt” the token changes. Fix main.tf, run `terraform apply`, then paste again.' },
            { kind: 'tokenPresent' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Now cause drift. Outside Terraform, delete the container:\n\n```\ndocker rm -f web-{{token}}\n```\n\nThe state still records the container; the real world no longer has it.',
        },
        {
          kind: 'predict',
          id: 'predict-plan',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan` report now?',
            expected: { add: 1, change: 0, destroy: 0 },
            explain: 'Plan refreshes first, finds the container gone and plans to create it again. The image is untouched.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-drift',
          label: 'Plan output after the drift',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 0, hint: 'Did you delete the container with `docker rm -f web-{{token}}` before running the plan? “No changes” means the container still exists; `docker ps -a` shows it.' },
            { kind: 'textMatches', regex: '# docker_container\\.web will be created', describe: 'A line saying `docker_container.web` will be created', hint: 'After the container is deleted outside Terraform, the plan should create `docker_container.web` again. If another resource appears, check you’re in the exercise folder.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-plan',
          pasteId: 'plan-drift',
          explain: 'Before computing changes, `plan` refreshes: it asks the provider for the current state of every resource. The container is gone, so the refreshed state no longer has it, and the plan creates it to match the configuration. Plan itself never writes the refreshed state.',
        },
        {
          kind: 'predict',
          id: 'predict-refresh',
          question: {
            kind: 'single',
            prompt: 'What does `terraform apply -refresh-only -auto-approve` change?',
            options: ['It recreates the container', 'Only the state: it forgets the deleted container', 'Nothing at all', 'It deletes the image to match'],
            answer: 1,
            explain: 'Refresh-only mode updates the state to match the real world and never changes infrastructure.',
          },
        },
        { kind: 'instruction', body: 'Run `terraform apply -refresh-only -auto-approve`. Read its output, then list what is in the state.', docs: [DOCS.cmdPlanModes] },
        {
          kind: 'paste',
          id: 'state-list-after',
          label: 'State list after the refresh-only apply',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceAbsent', address: 'docker_container.web', hint: 'The container is still in the state. Run `terraform apply -refresh-only -auto-approve`, not plain `terraform apply`, which recreates it. If you already ran a plain apply, delete the container again with `docker rm -f web-{{token}}` and repeat.' },
            { kind: 'resourceExists', address: 'docker_image.nginx', hint: 'The image should still be in the state: refresh-only only drops what is gone. If it’s missing, run `terraform apply` to recreate everything and redo the drift steps.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-refresh',
          pasteId: 'state-list-after',
          explain: 'The refresh-only apply reported "docker_container.web has been deleted" and removed it from the state, but created nothing. Only the image is left in the state. Use refresh-only to accept drift into state on purpose, after reviewing it.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` once more. The container is not in the state but is in the configuration, so Terraform creates it again: the plan says 1 to add.',
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `docker ps -a` shows no `web-{{token}}` container.',
    },
    gcp: {
      prerequisites: [...GCP_PREREQS, 'The gcloud CLI, to delete a bucket outside Terraform'],
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'providers.tf', content: gProvidersTf },
        { path: 'variables.tf', content: gVariablesTf },
        { path: 'terraform.tfvars', content: gTfvars },
        { path: 'main.tf', content: gMainTf },
      ],
      docs: [DOCS.cmdPlanModes, DOCS.driftTutorial, DOCS.cmdStateList, DOCS.cmdShow, DOCS.googleBucket],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E6.3`), with the starter files in it, put your project ID in `terraform.tfvars`, then run `terraform init` and `terraform apply`. The apply creates two buckets: `logs-{{token}}`, and `web-{{token}}` labelled `owner = "{{token}}"`.',
        },
        {
          kind: 'paste',
          id: 'show',
          label: 'State as JSON',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'resourceExists', address: 'google_storage_bucket.web', hint: 'Run `terraform apply` in the exercise folder first and check it finished with “Apply complete!”. `terraform show -json` lists only what is in the state.' },
            { kind: 'attrEquals', address: 'google_storage_bucket.web', path: 'name', value: 'web-{{token}}', hint: 'Look at the `name` argument of the web bucket. It must be `web-{{token}}` with this attempt’s token; after “New attempt” the token changes. Fix main.tf, run `terraform apply`, then paste again.' },
            { kind: 'tokenPresent' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Now cause drift. Outside Terraform, delete the web bucket:\n\n```\ngcloud storage rm -r gs://web-{{token}}\n```\n\nThe state still records the bucket; the real world no longer has it.',
        },
        {
          kind: 'predict',
          id: 'predict-plan',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan` report now?',
            expected: { add: 1, change: 0, destroy: 0 },
            explain: 'Plan refreshes first, finds the web bucket gone and plans to create it again. The logs bucket is untouched.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-drift',
          label: 'Plan output after the drift',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 0, hint: 'Did you delete the bucket with `gcloud storage rm -r gs://web-{{token}}` before running the plan? “No changes” means the bucket still exists; `gcloud storage ls` shows it.' },
            { kind: 'textMatches', regex: '# google_storage_bucket\\.web will be created', describe: 'A line saying `google_storage_bucket.web` will be created', hint: 'After the bucket is deleted outside Terraform, the plan should create `google_storage_bucket.web` again. If another resource appears, check you’re in the exercise folder.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-plan',
          pasteId: 'plan-drift',
          explain: 'Before computing changes, `plan` refreshes: it asks the provider for the current state of every resource. The bucket is gone, so the refreshed state no longer has it, and the plan creates it to match the configuration. Plan itself never writes the refreshed state.',
        },
        {
          kind: 'predict',
          id: 'predict-refresh',
          question: {
            kind: 'single',
            prompt: 'What does `terraform apply -refresh-only -auto-approve` change?',
            options: ['It recreates the bucket', 'Only the state: it forgets the deleted bucket', 'Nothing at all', 'It deletes the logs bucket to match'],
            answer: 1,
            explain: 'Refresh-only mode updates the state to match the real world and never changes infrastructure.',
          },
        },
        { kind: 'instruction', body: 'Run `terraform apply -refresh-only -auto-approve`. Read its output, then list what is in the state.', docs: [DOCS.cmdPlanModes] },
        {
          kind: 'paste',
          id: 'state-list-after',
          label: 'State list after the refresh-only apply',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceAbsent', address: 'google_storage_bucket.web', hint: 'The web bucket is still in the state. Run `terraform apply -refresh-only -auto-approve`, not plain `terraform apply`, which recreates it. If you already ran a plain apply, delete the bucket again with `gcloud storage rm -r gs://web-{{token}}` and repeat.' },
            { kind: 'resourceExists', address: 'google_storage_bucket.logs', hint: 'The logs bucket should still be in the state: refresh-only only drops what is gone. If it’s missing, run `terraform apply` to recreate everything and redo the drift steps.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-refresh',
          pasteId: 'state-list-after',
          explain: 'The refresh-only apply reported "google_storage_bucket.web has been deleted" and removed it from the state, but created nothing. It may also report that the logs bucket “has changed”: computed values the API updates by itself are refreshed too. Only the logs bucket is left in the state. Use refresh-only to accept drift into state on purpose, after reviewing it.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` once more. The web bucket is not in the state but is in the configuration, so Terraform creates it again: the plan says 1 to add.',
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `gcloud storage ls` shows no `logs-{{token}}` or `web-{{token}}` bucket.',
    },
  },
  conceptQuestions: [
    {
      kind: 'truefalse',
      prompt: '`terraform apply -refresh-only` can create, change or delete infrastructure.',
      answer: false,
      explain: 'Refresh-only mode only updates the state file (and outputs) to match what exists. It never calls create, update or delete on the provider.',
    },
    {
      kind: 'single',
      prompt: 'Which command replaced the deprecated `terraform refresh`?',
      options: ['terraform plan -refresh=false', 'terraform apply -refresh-only', 'terraform state pull', 'terraform import'],
      answer: 1,
      explain: '`terraform refresh` updated the state with no chance to review. `terraform apply -refresh-only` shows what changed and asks before writing the state.',
    },
    {
      kind: 'single',
      prompt: 'What does `terraform plan` do before it computes changes?',
      options: [
        'Runs terraform init',
        'Refreshes: reads the current state of each managed resource from the provider',
        'Locks and uploads the state to the registry',
        'Formats the configuration files',
      ],
      answer: 1,
      explain: 'Plan refreshes first by default, so it compares the configuration with reality, not with stale state. `-refresh=false` skips that step.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 2 },
};
