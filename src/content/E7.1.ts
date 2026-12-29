import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E7.1/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E7.1/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E7.1/gcp/variables.tf?raw';
import gTfvars from '../../starter/E7.1/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E7.1/gcp/main.tf?raw';
import terraformTf from '../../starter/E7.1/docker/terraform.tf?raw';
import mainTf from '../../starter/E7.1/docker/main.tf?raw';

export const E7_1: Exercise = {
  id: 'E7.1',
  objective: 7,
  title: 'Replace a resource',
  summary: 'Force Terraform to recreate a healthy-looking resource with -replace, and see why taint is deprecated.',
  minutes: 15,
  concepts: ['-replace', 'forced replacement', 'terraform taint (deprecated)', 'terraform untaint'],
  variants: {
    docker: {
      vm: { previewPorts: [] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.planReplace, DOCS.cmdApply, DOCS.cmdTaint],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E7.1`), run `terraform init` and `terraform apply`. Then note the container’s ID with `docker ps --filter name=web-{{token}}`.\n\nImagine the container is misbehaving in a way Terraform can’t see: the configuration and the state agree, so a plain plan says “No changes”. You want a fresh one anyway.',
        },
        {
          kind: 'predict',
          id: 'predict-replace',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan -replace=docker_container.web` report?',
            expected: { add: 1, change: 0, destroy: 1 },
            explain: '`-replace` plans a destroy and a create for that one resource, even though nothing changed. The image is untouched.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-replace',
          label: 'Plan with -replace',
          command: 'terraform plan -replace=docker_container.web -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 1, hint: '“No changes” means `-replace` was missing or the address was wrong. Use the exact address from `terraform state list`: `docker_container.web`.' },
            { kind: 'textMatches', regex: '# docker_container\\.web will be replaced, as requested', describe: 'The line `docker_container.web will be replaced, as requested`', hint: 'The reason should be “as requested”. If the plan replaces it for another reason, main.tf was changed: start from the starter files.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-replace',
          pasteId: 'plan-replace',
          explain: '“as requested” tells reviewers the replacement came from the command line, not from a config change. You can pass `-replace` several times to replace several resources.',
        },
        {
          kind: 'paste',
          id: 'apply-replace',
          label: 'Apply with -replace',
          command: 'terraform apply -replace=docker_container.web -auto-approve -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 1, hint: 'The apply should end with “Apply complete! Resources: 1 added, 0 changed, 1 destroyed.” Use `-replace=docker_container.web` on the apply too: the plan you ran earlier wasn’t saved.' },
            { kind: 'textMatches', regex: 'docker_container\\.web: Destroying\\.\\.\\.[\\s\\S]*docker_container\\.web: Creating\\.\\.\\.', describe: 'The old container destroyed before the new one was created', hint: 'The output should show the container being destroyed and then created. Run the exact command shown.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Run `docker ps --filter name=web-{{token}}` again: same name, new container ID.\n\nBefore Terraform 0.15.2, you did this with `terraform taint docker_container.web`, then a plan. Taint is deprecated: it changes the state immediately, before anyone sees a plan, and a teammate’s next apply would replace the resource without knowing why. `-replace` puts the decision in the plan where it can be reviewed. If you ever find a tainted resource you don’t want replaced, `terraform untaint` clears the mark.',
          docs: [DOCS.cmdTaint],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `docker ps -a` shows no `web-{{token}}` container.',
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
      docs: [DOCS.planReplace, DOCS.cmdApply, DOCS.cmdTaint, DOCS.googleBucket],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E7.1`), put your project ID in `terraform.tfvars`, then run `terraform init` and `terraform apply`. It creates two buckets, `logs-{{token}}` and `web-{{token}}`. Note when the web bucket was created:\n\n```\ngcloud storage buckets describe gs://web-{{token}} --format="value(creation_time)"\n```\n\nImagine the web bucket is in a bad state Terraform can’t see: the configuration and the state agree, so a plain plan says “No changes”. You want a fresh one anyway.',
        },
        {
          kind: 'predict',
          id: 'predict-replace',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan -replace=google_storage_bucket.web` report?',
            expected: { add: 1, change: 0, destroy: 1 },
            explain: '`-replace` plans a destroy and a create for that one resource, even though nothing changed. The logs bucket is untouched.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-replace',
          label: 'Plan with -replace',
          command: 'terraform plan -replace=google_storage_bucket.web -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 1, hint: '“No changes” means `-replace` was missing or the address was wrong. Use the exact address from `terraform state list`: `google_storage_bucket.web`.' },
            { kind: 'textMatches', regex: '# google_storage_bucket\\.web will be replaced, as requested', describe: 'The line `google_storage_bucket.web will be replaced, as requested`', hint: 'The reason should be “as requested”. If the plan replaces it for another reason, main.tf was changed: start from the starter files.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-replace',
          pasteId: 'plan-replace',
          explain: '“as requested” tells reviewers the replacement came from the command line, not from a config change. You can pass `-replace` several times to replace several resources.',
        },
        {
          kind: 'paste',
          id: 'apply-replace',
          label: 'Apply with -replace',
          command: 'terraform apply -replace=google_storage_bucket.web -auto-approve -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 1, hint: 'The apply should end with “Apply complete! Resources: 1 added, 0 changed, 1 destroyed.” Use `-replace=google_storage_bucket.web` on the apply too: the plan you ran earlier wasn’t saved.' },
            { kind: 'textMatches', regex: 'google_storage_bucket\\.web: Destroying\\.\\.\\.[\\s\\S]*google_storage_bucket\\.web: Creating\\.\\.\\.', describe: 'The old bucket destroyed before the new one was created', hint: 'The output should show the bucket being destroyed and then created. Run the exact command shown.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Run the `gcloud storage buckets describe` command again: same name, new creation time. Any objects in the old bucket would be gone, so in real use, check what a replacement destroys.\n\nBefore Terraform 0.15.2, you did this with `terraform taint google_storage_bucket.web`, then a plan. Taint is deprecated: it changes the state immediately, before anyone sees a plan, and a teammate’s next apply would replace the resource without knowing why. `-replace` puts the decision in the plan where it can be reviewed. If you ever find a tainted resource you don’t want replaced, `terraform untaint` clears the mark.',
          docs: [DOCS.cmdTaint],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `gcloud storage ls` shows no `logs-{{token}}` or `web-{{token}}` bucket. A bucket recreated seconds before the destroy can be briefly invisible, so Terraform may skip it: if `web-{{token}}` is still listed, delete it with `gcloud storage rm -r gs://web-{{token}}`.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'Why is `terraform taint` deprecated in favour of `-replace`?',
      options: [
        'Taint was too slow',
        'Taint modifies the state right away, without a plan to review; -replace shows the replacement in a plan first',
        'Taint only worked with AWS',
        'Taint destroyed resources without recreating them',
      ],
      answer: 1,
      explain: 'With `-replace` the replacement is part of a reviewable plan, and nothing changes until you apply it.',
    },
    {
      kind: 'truefalse',
      prompt: 'After `terraform apply -replace=<address>`, the next plain `terraform plan` replaces that resource again.',
      answer: false,
      explain: '`-replace` applies to one run only and leaves no mark in the state. A tainted resource, by contrast, stays tainted until it’s replaced or untainted.',
    },
    {
      kind: 'single',
      prompt: 'What does Terraform show in a plan for a resource that was tainted with `terraform taint`?',
      options: ['will be replaced, as requested', 'is tainted, so must be replaced', 'must be replaced (forces replacement)', 'will be updated in-place'],
      answer: 1,
      explain: 'Tainted resources show “is tainted, so must be replaced”. `-replace` shows “will be replaced, as requested”.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 2 },
};
