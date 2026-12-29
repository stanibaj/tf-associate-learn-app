import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E6.1/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E6.1/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E6.1/gcp/variables.tf?raw';
import gTfvars from '../../starter/E6.1/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E6.1/gcp/main.tf?raw';
import terraformTf from '../../starter/E6.1/docker/terraform.tf?raw';
import mainTf from '../../starter/E6.1/docker/main.tf?raw';

export const E6_1: Exercise = {
  id: 'E6.1',
  objective: 6,
  title: 'Inspect and refactor state',
  summary: 'Inspect state, rename a resource with a moved block, and stop managing it with a removed block.',
  minutes: 25,
  concepts: ['terraform state list', 'terraform state show', 'moved block', 'removed block', 'refactoring without replacement'],
  variants: {
    docker: {
      vm: { previewPorts: [] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.cmdStateList, DOCS.cmdStateShow, DOCS.movedBlock, DOCS.removedBlock, DOCS.refactoring],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E6.1`), run `terraform init` and `terraform apply`. Then inspect one resource in the state.',
        },
        {
          kind: 'paste',
          id: 'state-show',
          label: 'terraform state show',
          command: 'terraform state show -no-color docker_container.web',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^# docker_container\\.web:$', flags: 'm', describe: 'The header `# docker_container.web:`', hint: '“No instance found for the given address” means that address isn’t in the state: run `terraform state list` to see what is, and apply first if the list is empty.' },
            { kind: 'textMatches', regex: 'name\\s+= "web-{{token}}"', describe: 'The attribute `name = "web-{{token}}"`', hint: 'The container name must carry this attempt’s token. Use the starter downloaded for this attempt and apply again.' },
          ],
        },
        {
          kind: 'instruction',
          body: '`state show` prints every attribute Terraform stores for one resource, including computed ones such as the container ID you never wrote.\n\nNow rename the resource: change `resource "docker_container" "web"` to `resource "docker_container" "app"`. Then add a `moved` block that tells Terraform the old address became the new one.',
          docs: [DOCS.movedBlock],
        },
        {
          kind: 'predict',
          id: 'predict-moved',
          question: {
            kind: 'planCounts',
            prompt: 'With the rename and the moved block, what will `terraform plan` report?',
            expected: { add: 0, change: 0, destroy: 0 },
            explain: 'The moved block updates the address in state. The container itself is untouched. Without the moved block, the rename would mean: destroy `web`, create `app`.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-moved',
          label: 'Plan with the moved block',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 0, change: 0, destroy: 0, hint: '“1 to add, 1 to destroy” means Terraform doesn’t know about the rename. Add `moved { from = docker_container.web  to = docker_container.app }`, with each argument on its own line.' },
            { kind: 'textMatches', regex: '# docker_container\\.web has moved to docker_container\\.app', describe: 'The line `docker_container.web has moved to docker_container.app`', hint: 'Check the `from` and `to` addresses in the moved block match the old and new names exactly.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-moved',
          pasteId: 'plan-moved',
          explain: 'Moved blocks make refactoring reviewable: the move shows up in the plan, and everyone who applies the change gets it. Keep the block as long as anyone may still have state with the old address. `terraform state mv` does the same thing by hand, for one state at a time.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply`, then list the state.',
        },
        {
          kind: 'paste',
          id: 'state-list-moved',
          label: 'State list after the move',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceExists', address: 'docker_container.app', hint: 'Run `terraform apply` with the moved block in place, then list again.' },
            { kind: 'resourceAbsent', address: 'docker_container.web', hint: 'The old address is still there, so the move wasn’t applied. Did the apply finish with “Apply complete!”?' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Now stop managing the container without deleting it. In `main.tf`, delete the whole `docker_container.app` resource block and the `moved` block, and add a `removed` block with `from = docker_container.app` and a `lifecycle` block containing `destroy = false`.',
          docs: [DOCS.removedBlock],
        },
        {
          kind: 'predict',
          id: 'predict-removed',
          question: {
            kind: 'single',
            prompt: 'What will applying this change do to the running container?',
            options: ['Destroy it', 'Nothing: Terraform deletes it from state and leaves it running', 'Stop it but keep it', 'Rename it'],
            answer: 1,
            explain: 'A removed block with `destroy = false` tells Terraform to forget the object. Deleting the resource block alone would destroy it.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-removed',
          label: 'Plan with the removed block',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '# docker_container\\.app will no longer be managed by Terraform, but will not be destroyed', describe: 'The line saying `docker_container.app` will no longer be managed, but will not be destroyed', hint: 'If the plan says “1 to destroy”, the resource block is gone but the removed block is missing or has `destroy = true`.' },
            { kind: 'planSummary', add: 0, change: 0, destroy: 0, forget: 1, hint: 'Nothing should be added, changed or destroyed, and one object forgotten. Delete the resource block for `docker_container.app`, keep the image, and add the removed block.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-removed',
          pasteId: 'plan-removed',
          explain: 'In Terraform 1.12 the summary line doesn’t count forgotten objects; the “will no longer be managed” line and the warning tell you. Use removed blocks to hand a resource over to another configuration, then import it there.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply`. Then check the state, and check that Docker still runs the container.\n\nIf the `docker ps` command below prints nothing, there’s nothing to paste: the container is gone. That happens when the resource block is deleted without a removed block, so Terraform destroyed it. Start the exercise again with a new attempt.',
        },
        {
          kind: 'paste',
          id: 'state-list-removed',
          label: 'State list after the removed block',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceAbsent', address: 'docker_container.app', hint: 'The container is still in the state. Run `terraform apply` with the removed block in place.' },
            { kind: 'resourceExists', address: 'docker_image.nginx', hint: 'The image should stay managed. Keep its resource block in main.tf.' },
          ],
        },
        {
          kind: 'paste',
          id: 'docker-ps',
          label: 'Is the container still running?',
          command: `docker ps --filter name=web-{{token}} --format "{{.Names}}"`,
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^web-{{token}}$', flags: 'm', describe: 'The running container `web-{{token}}`', hint: 'An empty result means the container is gone: it was destroyed, which happens when the resource block is deleted without a removed block. Check `docker ps -a`.' },
          ],
        },
      ],
      cleanup: 'Terraform no longer manages the container, so remove it yourself: `docker rm -f web-{{token}}`. Then run `terraform destroy` in the exercise folder for the image.',
    },
    gcp: {
      prerequisites: GCP_PREREQS,
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'providers.tf', content: gProvidersTf },
        { path: 'variables.tf', content: gVariablesTf },
        { path: 'terraform.tfvars', content: gTfvars },
        { path: 'main.tf', content: gMainTf },
      ],
      docs: [DOCS.cmdStateShow, DOCS.cmdStateList, DOCS.movedBlock, DOCS.removedBlock, DOCS.refactoring, DOCS.googleBucket],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E6.1`), put your project ID in `terraform.tfvars`, then run `terraform init` and `terraform apply`. It creates two buckets, `logs-{{token}}` and `web-{{token}}`. Then inspect one resource in the state.',
        },
        {
          kind: 'paste',
          id: 'state-show',
          label: 'terraform state show',
          command: 'terraform state show -no-color google_storage_bucket.web',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^# google_storage_bucket\\.web:$', flags: 'm', describe: 'The header `# google_storage_bucket.web:`', hint: '“No instance found for the given address” means that address isn’t in the state: run `terraform state list` to see what is, and apply first if the list is empty.' },
            { kind: 'textMatches', regex: 'name\\s+= "web-{{token}}"', describe: 'The attribute `name = "web-{{token}}"`', hint: 'The bucket name must carry this attempt’s token. Use the starter downloaded for this attempt and apply again.' },
          ],
        },
        {
          kind: 'instruction',
          body: '`state show` prints every attribute Terraform stores for one resource, including computed ones such as `self_link` and `url` that you never wrote.\n\nNow rename the resource: change `resource "google_storage_bucket" "web"` to `resource "google_storage_bucket" "app"`. Then add a `moved` block that tells Terraform the old address became the new one.',
          docs: [DOCS.movedBlock],
        },
        {
          kind: 'predict',
          id: 'predict-moved',
          question: {
            kind: 'planCounts',
            prompt: 'With the rename and the moved block, what will `terraform plan` report?',
            expected: { add: 0, change: 0, destroy: 0 },
            explain: 'The moved block updates the address in state. The bucket itself is untouched. Without the moved block, the rename would mean: destroy `web`, create `app`.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-moved',
          label: 'Plan with the moved block',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 0, change: 0, destroy: 0, hint: '“1 to add, 1 to destroy” means Terraform doesn’t know about the rename. Add `moved { from = google_storage_bucket.web  to = google_storage_bucket.app }`, with each argument on its own line.' },
            { kind: 'textMatches', regex: '# google_storage_bucket\\.web has moved to google_storage_bucket\\.app', describe: 'The line `google_storage_bucket.web has moved to google_storage_bucket.app`', hint: 'Check the `from` and `to` addresses in the moved block match the old and new names exactly.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-moved',
          pasteId: 'plan-moved',
          explain: 'Moved blocks make refactoring reviewable: the move shows up in the plan, and everyone who applies the change gets it. Keep the block as long as anyone may still have state with the old address. `terraform state mv` does the same thing by hand, for one state at a time.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply`, then list the state.',
        },
        {
          kind: 'paste',
          id: 'state-list-moved',
          label: 'State list after the move',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceExists', address: 'google_storage_bucket.app', hint: 'Run `terraform apply` with the moved block in place, then list again.' },
            { kind: 'resourceAbsent', address: 'google_storage_bucket.web', hint: 'The old address is still there, so the move wasn’t applied. Did the apply finish with “Apply complete!”?' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Now stop managing the web bucket without deleting it. In `main.tf`, delete the whole `google_storage_bucket.app` resource block and the `moved` block, and add a `removed` block with `from = google_storage_bucket.app` and a `lifecycle` block containing `destroy = false`.',
          docs: [DOCS.removedBlock],
        },
        {
          kind: 'predict',
          id: 'predict-removed',
          question: {
            kind: 'single',
            prompt: 'What will applying this change do to the web bucket?',
            options: ['Destroy it', 'Nothing: Terraform deletes it from state and leaves the bucket in place', 'Empty it but keep it', 'Rename it'],
            answer: 1,
            explain: 'A removed block with `destroy = false` tells Terraform to forget the object. Deleting the resource block alone would destroy it.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-removed',
          label: 'Plan with the removed block',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '# google_storage_bucket\\.app will no longer be managed by Terraform, but will not be destroyed', describe: 'The line saying `google_storage_bucket.app` will no longer be managed, but will not be destroyed', hint: 'If the plan says “1 to destroy”, the resource block is gone but the removed block is missing or has `destroy = true`.' },
            { kind: 'planSummary', add: 0, change: 0, destroy: 0, forget: 1, hint: 'Nothing should be added, changed or destroyed, and one object forgotten. Delete the resource block for `google_storage_bucket.app`, keep the logs bucket, and add the removed block.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-removed',
          pasteId: 'plan-removed',
          explain: 'In Terraform 1.12 the summary line doesn’t count forgotten objects; the “will no longer be managed” line and the warning tell you. Use removed blocks to hand a resource over to another configuration, then import it there.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply`. Then check the state, and check that the web bucket still exists in Google Cloud.',
        },
        {
          kind: 'paste',
          id: 'state-list-removed',
          label: 'State list after the removed block',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceAbsent', address: 'google_storage_bucket.app', hint: 'The web bucket is still in the state. Run `terraform apply` with the removed block in place.' },
            { kind: 'resourceExists', address: 'google_storage_bucket.logs', hint: 'The logs bucket should stay managed. Keep its resource block in main.tf.' },
          ],
        },
        {
          kind: 'paste',
          id: 'bucket-check',
          label: 'Does the web bucket still exist?',
          command: `gcloud storage buckets describe gs://web-{{token}} --format="value(name)"`,
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^web-{{token}}$', flags: 'm', describe: 'The bucket name `web-{{token}}`', hint: '“not found: 404” means the bucket is gone: it was destroyed, which happens when the resource block is deleted without a removed block. Start the exercise again with a new attempt.' },
          ],
        },
      ],
      cleanup: 'Terraform no longer manages the web bucket, so delete it yourself: `gcloud storage rm -r gs://web-{{token}}`. Then run `terraform destroy` in the exercise folder for the logs bucket, and check `gcloud storage ls` shows neither.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'You rename a resource and forget the moved block. What does the next plan show?',
      options: ['No changes', 'The old address destroyed and the new one created', 'An error', 'A rename in place'],
      answer: 1,
      explain: 'Terraform tracks resources by address. A new address with no history looks like a new resource, and the old one looks deleted.',
    },
    {
      kind: 'single',
      prompt: 'Which command shows the attributes of one resource in the state?',
      options: ['terraform state list', 'terraform state show <address>', 'terraform output', 'terraform state pull <address>'],
      answer: 1,
      explain: '`state list` lists addresses; `state show <address>` prints one resource’s attributes. `state pull` prints the whole raw state.',
    },
    {
      kind: 'truefalse',
      prompt: 'A removed block with `destroy = false` deletes the real object and keeps it in state.',
      answer: false,
      explain: 'It’s the opposite: the object keeps existing and only Terraform’s record of it is dropped.',
    },
    {
      kind: 'single',
      prompt: 'What is the advantage of a moved block over `terraform state mv`?',
      options: [
        'It’s faster',
        'It’s part of the code: reviewed, shown in the plan and applied to every state that uses the configuration',
        'It works without a state file',
        'It can move resources between providers',
      ],
      answer: 1,
      explain: '`state mv` changes one state by hand and leaves no trace in the code. A moved block travels with the configuration, which matters for shared modules.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
