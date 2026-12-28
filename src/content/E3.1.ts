import type { Exercise } from './types';
import { DOCS } from './docs';
import terraformTf from '../../starter/E3.1/docker/terraform.tf?raw';
import mainTf from '../../starter/E3.1/docker/main.tf?raw';
import gTerraformTf from '../../starter/E3.1/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E3.1/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E3.1/gcp/variables.tf?raw';
import gTfvars from '../../starter/E3.1/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E3.1/gcp/main.tf?raw';
import { GCP_PREREQS } from './gcp';

export const E3_1: Exercise = {
  id: 'E3.1',
  objective: 3,
  title: 'First resource: init, plan, apply, destroy',
  summary: 'Run the whole core workflow once on a real nginx container or Cloud Storage bucket.',
  minutes: 20,
  concepts: ['terraform init', 'terraform plan', 'terraform apply', 'terraform destroy', 'resource addresses', 'implicit dependencies'],
  variants: {
    docker: {
      vm: { previewPorts: [8080] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)', 'Port 8080 free on this machine'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.dockerContainer, DOCS.dockerImage, DOCS.resourceBlock, DOCS.references, DOCS.cmdInit, DOCS.cmdPlan, DOCS.cmdApply, DOCS.cmdDestroy, DOCS.cmdShow],
      steps: [
        {
          kind: 'instruction',
          body: `In the exercise folder you made in Set up (\`tf-practice/E3.1\`), with the starter files in it, run \`terraform init\`. Init downloads the \`kreuzwerker/docker\` provider and writes \`.terraform.lock.hcl\`.

Then complete the TODO in \`main.tf\`: add a \`docker_container\` resource with the local name \`web\` that

- is named \`web-{{token}}\`,
- runs the image from \`docker_image.nginx\` (use its \`image_id\` attribute rather than typing the image name again),
- publishes container port 80 on host port 8080 with a \`ports\` block.

Run \`terraform validate\` until it says the configuration is valid.`,
          docs: [DOCS.dockerContainer, DOCS.references],
        },
        {
          kind: 'predict',
          id: 'predict-plan',
          question: {
            kind: 'planCounts',
            prompt: 'Nothing exists yet. What will `terraform plan` report?',
            expected: { add: 2, change: 0, destroy: 0 },
            explain: 'Both the image and the container are in the configuration but not in the (empty) state, so both are planned for creation.',
          },
        },
        {
          kind: 'paste',
          id: 'plan',
          label: 'Plan output',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 2, change: 0, destroy: 0, hint: 'Nothing exists yet, so the plan should create exactly the image and the container. Other numbers usually mean main.tf has a missing or extra resource, or the folder already has state from an earlier run: use a fresh folder for this exercise.' },
            { kind: 'textMatches', regex: '# docker_container\\.web will be created', describe: 'A line saying `docker_container.web` will be created', hint: 'Plans name each resource by its address, `type.name`. Check that your block starts with `resource "docker_container" "web"`: the second label, the local name, must be `web`.' },
            { kind: 'textMatches', regex: 'name += "web-{{token}}"', describe: 'The container name `web-{{token}}` in the plan', hint: 'Look at the `name` argument inside the container resource. It must be `web-{{token}}` with this attempt’s token; after “New attempt” the token changes.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-plan',
          pasteId: 'plan',
          explain: 'A plan compares the configuration with the state. The state is empty, so every resource is "to add". Terraform also worked out the order: the container references `docker_image.nginx.image_id`, an implicit dependency, so the image is created first.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` and answer `yes`. When it finishes, open http://localhost:8080: you should see the nginx welcome page.',
        },
        {
          kind: 'paste',
          id: 'show',
          label: 'State as JSON',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'resourceExists', address: 'docker_container.web', hint: '`terraform show -json` lists only what is in the state. Did `terraform apply` finish with “Apply complete!”? And is the resource’s local name `web`?' },
            { kind: 'attrEquals', address: 'docker_container.web', path: 'name', value: 'web-{{token}}', hint: 'Look at the `name` argument of the container resource. It must be `web-{{token}}` with this attempt’s token; after “New attempt” the token changes. Fix main.tf, run `terraform apply`, then paste again.' },
            { kind: 'attrEquals', address: 'docker_container.web', path: 'ports[0].internal', value: 80, hint: 'In the `ports` block, `internal` is the port inside the container, where nginx listens. The docker_container docs under Reference docs describe the block.' },
            { kind: 'attrEquals', address: 'docker_container.web', path: 'ports[0].external', value: 8080, hint: 'In the `ports` block, `external` is the port on your machine, the one you open in the browser. After changing it, run `terraform apply` before `terraform show -json`.' },
            { kind: 'terraformVersion', min: '1.12.0' },
          ],
        },
        {
          kind: 'predict',
          id: 'predict-destroy',
          question: {
            kind: 'single',
            prompt: 'What will `terraform destroy` remove?',
            options: [
              'Only the container: images are shared, so Terraform never deletes them',
              'The container and the local nginx image, because both are in the state',
              'Nothing until you delete the resources from main.tf',
              'The container, the local image and the nginx image on Docker Hub',
            ],
            answer: 1,
            explain: 'Destroy removes every resource in the state. The `docker_image` resource deletes the local image on destroy unless you set `keep_locally = true`. Terraform can only touch what the provider manages, never the registry.',
          },
        },
        {
          kind: 'paste',
          id: 'destroy',
          label: 'Destroy output',
          command: 'terraform destroy -auto-approve -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^Destroy complete! Resources: 2 destroyed\\.$', describe: 'The line `Destroy complete! Resources: 2 destroyed.`', hint: 'Run the exact command shown, with `-auto-approve`, in the exercise folder, and paste all of its output. “Destroy cancelled” means it was stopped at the prompt; another number than 2 means the state held other resources (`terraform state list` shows them).' },
            { kind: 'textMatches', regex: 'docker_container\\.web: Destruction complete', describe: 'A line saying `docker_container.web` was destroyed', hint: 'The output should list `docker_container.web` being destroyed. If it doesn’t, this folder’s state doesn’t hold the container: check you are in the exercise folder.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-destroy',
          pasteId: 'destroy',
          explain: 'Two resources were destroyed: the container first, then the image it depended on. Destroy runs in reverse dependency order. A destroy you cancel at the prompt still prints its plan, but never "Destroy complete!".',
        },
      ],
      cleanup: 'Everything was destroyed in the last step. If you stopped early, run `terraform destroy` in the exercise folder, then check `docker ps -a` shows no `web-{{token}}` container.',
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
      docs: [DOCS.googleBucket, DOCS.googleBucketObject, DOCS.googleProvider, DOCS.gcloudAdc, DOCS.resourceBlock, DOCS.references, DOCS.cmdInit, DOCS.cmdPlan, DOCS.cmdApply, DOCS.cmdDestroy, DOCS.cmdShow],
      steps: [
        {
          kind: 'instruction',
          body: `In the exercise folder you made in Set up (\`tf-practice/E3.1\`), with the starter files in it, put your project ID in \`terraform.tfvars\`. Run \`terraform init\`: it downloads the \`hashicorp/google\` provider and writes \`.terraform.lock.hcl\`.

Then complete the TODO in \`main.tf\`: add a \`google_storage_bucket\` resource with the local name \`web\` that

- is named \`web-{{token}}\` (bucket names are global, so the token keeps yours unique),
- is in location \`US-CENTRAL1\`,
- has \`uniform_bucket_level_access = true\`,
- has a label \`owner = "{{token}}"\`.

The object below it already refers to \`google_storage_bucket.web.name\`. Run \`terraform validate\` until it says the configuration is valid.`,
          docs: [DOCS.googleBucket, DOCS.references],
        },
        {
          kind: 'predict',
          id: 'predict-plan',
          question: {
            kind: 'planCounts',
            prompt: 'Nothing exists yet. What will `terraform plan` report?',
            expected: { add: 2, change: 0, destroy: 0 },
            explain: 'The bucket and the object are in the configuration but not in the (empty) state, so both are planned for creation.',
          },
        },
        {
          kind: 'paste',
          id: 'plan',
          label: 'Plan output',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 2, change: 0, destroy: 0, hint: 'Nothing exists yet, so the plan should create the bucket and the object. “Set project_id in terraform.tfvars” means the placeholder is still there. Other numbers usually mean main.tf has a missing or extra resource, or the folder has state from an earlier run.' },
            { kind: 'textMatches', regex: '# google_storage_bucket\\.web will be created', describe: 'A line saying `google_storage_bucket.web` will be created', hint: 'Plans name each resource by its address, `type.name`. Check that your block starts with `resource "google_storage_bucket" "web"`.' },
            { kind: 'textMatches', regex: '"owner" = "{{token}}"', describe: 'The label `owner = "{{token}}"` in the plan', hint: 'Add `labels = { owner = "{{token}}" }` to the bucket, with this attempt’s token; after “New attempt” the token changes.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-plan',
          pasteId: 'plan',
          explain: 'A plan compares the configuration with the state. The state is empty, so every resource is "to add". Terraform also worked out the order: the object refers to `google_storage_bucket.web.name`, an implicit dependency, so the bucket is created first.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` and answer `yes`. The bucket is created first, then the object. You can see both in the Cloud Console under Cloud Storage, or with `gcloud storage ls gs://web-{{token}}`.',
        },
        {
          kind: 'paste',
          id: 'show',
          label: 'State as JSON',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'resourceExists', address: 'google_storage_bucket.web', hint: '`terraform show -json` lists only what is in the state. Did `terraform apply` finish with “Apply complete!”? And is the resource’s local name `web`?' },
            { kind: 'attrEquals', address: 'google_storage_bucket.web', path: 'name', value: 'web-{{token}}', hint: 'The bucket must be named `web-{{token}}` with this attempt’s token. Fix main.tf, run `terraform apply` (the bucket will be replaced), then paste again.' },
            { kind: 'attrEquals', address: 'google_storage_bucket.web', path: 'location', value: 'US-CENTRAL1', hint: 'Set `location = "US-CENTRAL1"`. A different location forces a new bucket on the next apply.' },
            { kind: 'attrEquals', address: 'google_storage_bucket.web', path: 'labels.owner', value: '{{token}}', hint: 'The `owner` label must be this attempt’s token. Labels change in place: fix main.tf and apply again.' },
            { kind: 'resourceExists', address: 'google_storage_bucket_object.index', hint: 'The object from the starter should be in the state too. Keep its block in main.tf and apply.' },
            { kind: 'terraformVersion', min: '1.12.0' },
          ],
        },
        {
          kind: 'predict',
          id: 'predict-destroy',
          question: {
            kind: 'single',
            prompt: 'What will `terraform destroy` remove?',
            options: [
              'Only the object: buckets are kept so data isn’t lost',
              'The object and the bucket, because both are in the state',
              'Nothing until you delete the resources from main.tf',
              'Every bucket in the project',
            ],
            answer: 1,
            explain: 'Destroy removes every resource in the state, and only those. Other buckets in the project are untouched because Terraform doesn’t manage them.',
          },
        },
        {
          kind: 'paste',
          id: 'destroy',
          label: 'Destroy output',
          command: 'terraform destroy -auto-approve -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^Destroy complete! Resources: 2 destroyed\\.$', describe: 'The line `Destroy complete! Resources: 2 destroyed.`', hint: 'Run the exact command shown, with `-auto-approve`, in the exercise folder, and paste all of its output. “Destroy cancelled” means it was stopped at the prompt.' },
            { kind: 'textMatches', regex: 'google_storage_bucket_object\\.index: Destruction complete[\\s\\S]*google_storage_bucket\\.web: Destroying', describe: 'The object destroyed before the bucket', hint: 'The output should show the object destroyed first, then the bucket. If the bucket isn’t listed, this folder’s state doesn’t hold it.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-destroy',
          pasteId: 'destroy',
          explain: 'Two resources were destroyed in reverse dependency order: the object first, then the bucket that held it. A destroy you cancel at the prompt still prints its plan, but never "Destroy complete!".',
        },
      ],
      cleanup: 'Everything was destroyed in the last step. If you stopped early, run `terraform destroy` in the exercise folder, then check `gcloud storage ls` shows no `web-{{token}}` bucket.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'You clone a colleague’s Terraform configuration and run `terraform plan` straight away. It fails. What did you skip?',
      options: ['terraform validate', 'terraform init', 'terraform fmt', 'terraform refresh'],
      answer: 1,
      explain: '`init` prepares the working directory: it installs the providers and modules, and configures the backend. Every other command needs it first.',
    },
    {
      kind: 'truefalse',
      prompt: 'Running `terraform apply` twice in a row with no config changes creates a second copy of each resource.',
      answer: false,
      explain: 'Terraform is declarative and idempotent: the second run compares config with state, finds nothing to do and reports no changes.',
    },
    {
      kind: 'single',
      prompt: 'Resource B has an argument that refers to an attribute of resource A, such as `a.name` or `a.image_id`. Nothing else says how they relate. Which is created first?',
      options: [
        'Whichever comes first in the file',
        'They are created at the same time',
        'A, because the reference creates an implicit dependency of B on A',
        'B, because it is the one with the reference',
      ],
      answer: 2,
      explain: 'References between resources form the dependency graph. You only need `depends_on` when there is a dependency Terraform can’t see from references.',
    },
    {
      kind: 'multi',
      prompt: 'Which files should you commit to version control for this configuration? Pick all that apply.',
      options: ['main.tf', '.terraform.lock.hcl', 'terraform.tfstate', 'the .terraform/ directory'],
      answers: [0, 1],
      explain: 'Commit the configuration and the lock file so everyone uses the same provider versions. State can hold secrets and belongs in a backend; `.terraform/` is a local cache that `init` recreates.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
