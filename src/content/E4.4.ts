import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E4.4/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E4.4/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E4.4/gcp/variables.tf?raw';
import gTfvars from '../../starter/E4.4/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E4.4/gcp/main.tf?raw';
import terraformTf from '../../starter/E4.4/docker/terraform.tf?raw';
import mainTf from '../../starter/E4.4/docker/main.tf?raw';

export const E4_4: Exercise = {
  id: 'E4.4',
  objective: 4,
  title: 'Dependencies and lifecycle',
  summary: 'See implicit and explicit dependencies in the apply order, then try prevent_destroy, ignore_changes and create_before_destroy.',
  minutes: 30,
  concepts: ['implicit dependency', 'depends_on', 'prevent_destroy', 'ignore_changes', 'create_before_destroy', 'lifecycle'],
  variants: {
    docker: {
      vm: { previewPorts: [] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.references, DOCS.dependsOn, DOCS.lifecycle, DOCS.dockerContainer, DOCS.dockerNetwork],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E4.4`), read `main.tf`. The `web` container refers to `docker_network.app.name`, which is an implicit dependency. The `probe` container refers to nothing in `web`.\n\nDo **TODO 1**: make the probe wait for `docker_container.web` with the `depends_on` meta-argument. Then run `terraform init` and the apply below.',
          docs: [DOCS.references, DOCS.dependsOn],
        },
        {
          kind: 'paste',
          id: 'apply',
          label: 'Apply output',
          command: 'terraform apply -auto-approve -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 4, change: 0, destroy: 0, hint: 'The first apply should create four things: the image, the network and two containers. If it shows fewer, the folder already has state: run `terraform destroy` and apply again.' },
            { kind: 'textMatches', regex: 'docker_network\\.app: Creation complete[\\s\\S]*docker_container\\.web: Creating\\.\\.\\.', describe: 'The network finished before the web container started', hint: 'Keep the reference `name = docker_network.app.name` inside `networks_advanced`. That reference is what orders the two.' },
            { kind: 'textMatches', regex: 'docker_container\\.web: Creation complete[\\s\\S]*docker_container\\.probe: Creating\\.\\.\\.', describe: 'The web container finished before the probe started', hint: 'Add `depends_on = [docker_container.web]` inside the probe resource. Without it, Terraform may create both containers at the same time.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Terraform builds a dependency graph from references, and runs independent resources in parallel; the image and the network started together. `depends_on` adds an edge Terraform can’t see from references. Use it sparingly: a reference is clearer.\n\nNow add a `lifecycle` block to `docker_container.web` with `prevent_destroy = true`. Then preview a destroy, which is safe: a plan never changes anything.',
          docs: [DOCS.lifecycle],
        },
        {
          kind: 'paste',
          id: 'prevent',
          label: 'Destroy plan with prevent_destroy',
          command: 'terraform plan -destroy -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Instance cannot be destroyed', describe: 'The error `Instance cannot be destroyed`', hint: 'If the plan shows “4 to destroy” and no error, the setting isn’t active. It goes inside `docker_container.web`, as `lifecycle { prevent_destroy = true }`.' },
            { kind: 'textMatches', regex: 'Resource docker_container\\.web has lifecycle\\.prevent_destroy set', describe: 'The explanation naming `docker_container.web`', hint: 'The error should name `docker_container.web`. Check you put the lifecycle block in the web container, not in the probe.' },
          ],
        },
        {
          kind: 'instruction',
          body: '`prevent_destroy` blocks any plan that would destroy the resource, including replacements. Remove it again: delete the `prevent_destroy = true` line.\n\nNext, change the label value from `"blue"` to `"green"` and add `ignore_changes = [labels]` to the lifecycle block.',
        },
        {
          kind: 'predict',
          id: 'predict-label',
          question: {
            kind: 'planCounts',
            prompt: 'The label in main.tf now says "green", and `ignore_changes = [labels]` is set. What will `terraform plan` report?',
            expected: { add: 0, change: 0, destroy: 0 },
            explain: 'ignore_changes tells Terraform to ignore differences in those arguments after creation. Without it, a label change forces this container to be replaced: 1 to add, 1 to destroy.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-label',
          label: 'Plan with ignore_changes',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 0, change: 0, destroy: 0, hint: 'A replacement here means the label change isn’t ignored. Add `ignore_changes = [labels]` inside `lifecycle` in the web container; `labels` is not quoted.' },
            { kind: 'textMatches', regex: 'No changes\\. Your infrastructure matches the configuration\\.', describe: 'The line `No changes. Your infrastructure matches the configuration.`', hint: 'Make sure `prevent_destroy` is removed and the only change to main.tf is the label value.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-label',
          pasteId: 'plan-label',
          explain: 'The configuration says green, the container says blue, and Terraform doesn’t care. Use ignore_changes for attributes something else manages after creation, such as tags set by a policy tool. It hides real drift too, so keep the list short.',
        },
        {
          kind: 'instruction',
          body: 'Now change `hostname = "v1"` to `hostname = "v2"`, which forces a replacement, and add `create_before_destroy = true` to the lifecycle block.',
        },
        {
          kind: 'paste',
          id: 'plan-cbd',
          label: 'Plan with create_before_destroy',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 1, hint: 'The hostname change should replace the web container: 1 to add, 1 to destroy. Check main.tf says `hostname = "v2"`.' },
            { kind: 'textMatches', regex: '\\+/- create replacement and then destroy', describe: 'The symbol `+/- create replacement and then destroy`', hint: 'The default order is `-/+ destroy and then create replacement`. Add `create_before_destroy = true` to the web container’s lifecycle block.' },
          ],
        },
        {
          kind: 'predict',
          id: 'predict-cbd',
          question: {
            kind: 'single',
            prompt: 'The new container gets the same name, `web-{{token}}`, as the old one, which is still running. What happens when you apply?',
            options: [
              'It works: Terraform renames the old container first',
              'Docker refuses to create the new container, because the name is already in use',
              'Terraform destroys the old one first anyway',
              'Both containers run under the same name',
            ],
            answer: 1,
            explain: 'With create_before_destroy, both objects must exist at the same moment. A fixed, unique name makes that impossible.',
          },
        },
        {
          kind: 'paste',
          id: 'apply-cbd',
          label: 'Apply with create_before_destroy',
          command: 'terraform apply -auto-approve -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Conflict\\. The container name "/web-{{token}}" is already in use', describe: 'Docker’s error that the name `/web-{{token}}` is already in use', hint: 'Keep `create_before_destroy = true` and the hostname change, then apply. If the apply succeeded, create_before_destroy wasn’t set, so the old container was destroyed first.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-cbd',
          pasteId: 'apply-cbd',
          explain: 'Terraform created the replacement first, and Docker refused the duplicate name; the old container is untouched. For create_before_destroy, names must be unique per object, for example with a generated suffix or a `name_prefix` argument where the provider has one.',
        },
        {
          kind: 'instruction',
          body: 'Remove `create_before_destroy = true` and run `terraform apply` again. Now Terraform destroys the old container first, then creates the new one, and the apply succeeds.',
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder (remove `prevent_destroy` first if you put it back), then check `docker ps -a` shows no `web-{{token}}` or `probe-{{token}}` container.',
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
      docs: [DOCS.references, DOCS.dependsOn, DOCS.lifecycle, DOCS.googleBucket, DOCS.googleNetwork],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E4.4`), put your project ID in `terraform.tfvars` and read `main.tf`. The `web` bucket’s `network` label refers to `google_compute_network.app.name`, which is an implicit dependency. The `probe` bucket refers to nothing in `web`.\n\nDo **TODO 1**: make the probe wait for `google_storage_bucket.web` with the `depends_on` meta-argument. Then run `terraform init` and the apply below. Creating the network takes about half a minute.',
          docs: [DOCS.references, DOCS.dependsOn],
        },
        {
          kind: 'paste',
          id: 'apply',
          label: 'Apply output',
          command: 'terraform apply -auto-approve -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 3, change: 0, destroy: 0, hint: 'The first apply should create three things: the network and two buckets. If it shows fewer, the folder already has state: run `terraform destroy` and apply again.' },
            { kind: 'textMatches', regex: 'google_compute_network\\.app: Creation complete[\\s\\S]*google_storage_bucket\\.web: Creating\\.\\.\\.', describe: 'The network finished before the web bucket started', hint: 'Keep the label `network = google_compute_network.app.name` in the web bucket. That reference is what orders the two.' },
            { kind: 'textMatches', regex: 'google_storage_bucket\\.web: Creation complete[\\s\\S]*google_storage_bucket\\.probe: Creating\\.\\.\\.', describe: 'The web bucket finished before the probe started', hint: 'Add `depends_on = [google_storage_bucket.web]` inside the probe resource. Without it, Terraform creates the probe right away, at the same time as the network.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Terraform builds a dependency graph from references, and runs independent resources in parallel; without `depends_on`, the probe would have started together with the network. `depends_on` adds an edge Terraform can’t see from references. Use it sparingly: a reference is clearer.\n\nNow add a `lifecycle` block to `google_storage_bucket.web` with `prevent_destroy = true`. Then preview a destroy, which is safe: a plan never changes anything.',
          docs: [DOCS.lifecycle],
        },
        {
          kind: 'paste',
          id: 'prevent',
          label: 'Destroy plan with prevent_destroy',
          command: 'terraform plan -destroy -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Instance cannot be destroyed', describe: 'The error `Instance cannot be destroyed`', hint: 'If the plan shows “3 to destroy” and no error, the setting isn’t active. It goes inside `google_storage_bucket.web`, as `lifecycle { prevent_destroy = true }`.' },
            { kind: 'textMatches', regex: 'Resource google_storage_bucket\\.web has lifecycle\\.prevent_destroy set', describe: 'The explanation naming `google_storage_bucket.web`', hint: 'The error should name `google_storage_bucket.web`. Check you put the lifecycle block in the web bucket, not in the probe.' },
          ],
        },
        {
          kind: 'instruction',
          body: '`prevent_destroy` blocks any plan that would destroy the resource, including replacements. Remove it again: delete the `prevent_destroy = true` line.\n\nNext, change the `team` label from `"blue"` to `"green"` and add `ignore_changes = [labels]` to the lifecycle block.',
        },
        {
          kind: 'predict',
          id: 'predict-label',
          question: {
            kind: 'planCounts',
            prompt: 'The `team` label in main.tf now says "green", and `ignore_changes = [labels]` is set. What will `terraform plan` report?',
            expected: { add: 0, change: 0, destroy: 0 },
            explain: 'ignore_changes tells Terraform to ignore differences in those arguments after creation. Without it, the label change would be an in-place update: 1 to change.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-label',
          label: 'Plan with ignore_changes',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 0, change: 0, destroy: 0, hint: '“1 to change” means the label change isn’t ignored. Add `ignore_changes = [labels]` inside `lifecycle` in the web bucket; `labels` is not quoted.' },
            { kind: 'textMatches', regex: 'No changes\\. Your infrastructure matches the configuration\\.', describe: 'The line `No changes. Your infrastructure matches the configuration.`', hint: 'Make sure `prevent_destroy` is removed and the only change to main.tf is the label value.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-label',
          pasteId: 'plan-label',
          explain: 'The configuration says green, the bucket says blue, and Terraform doesn’t care. Use ignore_changes for attributes something else manages after creation, such as tags set by a policy tool. It hides real drift too, so keep the list short.',
        },
        {
          kind: 'instruction',
          body: 'Now change the web bucket’s `location` from `"US-CENTRAL1"` to `"US-EAST1"`, which forces a replacement, and add `create_before_destroy = true` to the lifecycle block.',
        },
        {
          kind: 'paste',
          id: 'plan-cbd',
          label: 'Plan with create_before_destroy',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 1, hint: 'The location change should replace the web bucket: 1 to add, 1 to destroy. Check main.tf says `location = "US-EAST1"`.' },
            { kind: 'textMatches', regex: '\\+/- create replacement and then destroy', describe: 'The symbol `+/- create replacement and then destroy`', hint: 'The default order is `-/+ destroy and then create replacement`. Add `create_before_destroy = true` to the web bucket’s lifecycle block.' },
          ],
        },
        {
          kind: 'predict',
          id: 'predict-cbd',
          question: {
            kind: 'single',
            prompt: 'The new bucket gets the same name, `web-{{token}}`, as the old one, which still exists. What happens when you apply?',
            options: [
              'It works: Terraform renames the old bucket first',
              'Google Cloud refuses to create the new bucket, because the name is already taken',
              'Terraform destroys the old one first anyway',
              'Both buckets exist under the same name',
            ],
            answer: 1,
            explain: 'With create_before_destroy, both objects must exist at the same moment. A fixed, unique name makes that impossible.',
          },
        },
        {
          kind: 'paste',
          id: 'apply-cbd',
          label: 'Apply with create_before_destroy',
          command: 'terraform apply -auto-approve -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error 409: The requested bucket name is not available', describe: 'Google Cloud’s error 409, `The requested bucket name is not available`', hint: 'Keep `create_before_destroy = true` and the location change, then apply. If the apply succeeded, create_before_destroy wasn’t set, so the old bucket was destroyed first.' },
            { kind: 'textMatches', regex: '^(?![\\s\\S]*google_storage_bucket\\.web: Destruction complete)', describe: 'The old bucket was not destroyed', hint: 'The output shows the old bucket destroyed, so it wasn’t replaced create-before-destroy. Check the lifecycle block has `create_before_destroy = true`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-cbd',
          pasteId: 'apply-cbd',
          explain: 'Terraform created the replacement first, and Google Cloud refused the duplicate name; the old bucket is untouched. For create_before_destroy, names must be unique per object, for example with a generated suffix or a `name_prefix` argument where the provider has one.',
        },
        {
          kind: 'instruction',
          body: 'Remove `create_before_destroy = true` and run `terraform apply` again. Now Terraform destroys the old bucket first, then creates the new one, and the apply succeeds.',
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder (remove `prevent_destroy` first if you put it back). Then check `gcloud storage ls` shows no `web-{{token}}` or `probe-{{token}}` bucket, and `gcloud compute networks list` shows no `vpc-{{token}}`. A bucket recreated seconds before the destroy can be briefly invisible, so Terraform may skip it: if `web-{{token}}` is still listed, delete it with `gcloud storage rm -r gs://web-{{token}}`.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'When should you use `depends_on`?',
      options: [
        'On every resource, to make the order explicit',
        'Only when a dependency exists that Terraform can’t infer from references',
        'Never: it was removed in Terraform 1.0',
        'Only on data sources',
      ],
      answer: 1,
      explain: 'Terraform infers most dependencies from references. `depends_on` is for hidden ones, such as software inside a VM needing a permission policy to exist first.',
    },
    {
      kind: 'truefalse',
      prompt: '`prevent_destroy = true` stops a resource from being deleted if you remove its block from the configuration.',
      answer: false,
      explain: 'The setting lives in the block. If you delete the block, the setting goes with it, and Terraform plans to destroy the resource.',
    },
    {
      kind: 'single',
      prompt: 'Which lifecycle argument makes Terraform replace a resource when another resource or value changes?',
      options: ['replace_triggered_by', 'ignore_changes', 'create_before_destroy', 'depends_on'],
      answer: 0,
      explain: '`replace_triggered_by` lists references; when any of them changes, the resource is replaced. `depends_on` only orders operations.',
    },
    {
      kind: 'single',
      prompt: 'What is the default order when a resource must be replaced?',
      options: ['Create the new one, then destroy the old one', 'Destroy the old one, then create the new one', 'Both at the same time', 'Terraform asks every time'],
      answer: 1,
      explain: 'The default is destroy and then create (`-/+`). `create_before_destroy = true` reverses it (`+/-`).',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
