import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E7.3/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E7.3/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E7.3/gcp/variables.tf?raw';
import gTfvars from '../../starter/E7.3/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E7.3/gcp/main.tf?raw';
import terraformTf from '../../starter/E7.3/docker/terraform.tf?raw';
import mainTf from '../../starter/E7.3/docker/main.tf?raw';

export const E7_3: Exercise = {
  id: 'E7.3',
  objective: 7,
  title: 'CLI workspaces',
  summary: 'Apply one configuration in dev and prod workspaces, each with its own state, and tell them apart with terraform.workspace.',
  minutes: 25,
  concepts: ['terraform workspace new', 'terraform workspace select', 'terraform workspace list', 'terraform.workspace', 'terraform.tfstate.d'],
  variants: {
    docker: {
      vm: { previewPorts: [8083, 8084] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)', 'Ports 8083 and 8084 free on this machine'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.workspaces, DOCS.cmdWorkspace, DOCS.workspaceName, DOCS.dockerContainer],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E7.3`), read `main.tf`: the container name and port depend on `terraform.workspace`, the name of the current workspace.\n\nRun `terraform init`, then create a `dev` workspace and apply in it:\n\n```\nterraform workspace new dev\nterraform apply\n```',
          docs: [DOCS.cmdWorkspace, DOCS.workspaceName],
        },
        {
          kind: 'instruction',
          body: 'Now create a second workspace. `workspace new` also switches to it:\n\n```\nterraform workspace new prod\n```',
        },
        {
          kind: 'predict',
          id: 'predict-prod',
          question: {
            kind: 'planCounts',
            prompt: 'dev already has the image and its container. What will `terraform plan` report in prod?',
            expected: { add: 2, change: 0, destroy: 0 },
            explain: 'Each workspace has its own state, and prod’s is empty. Terraform plans everything again: the image and a container named for prod.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-prod',
          label: 'Plan in the prod workspace',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 2, change: 0, destroy: 0, hint: '“No changes” means you’re still in dev: run `terraform workspace show`, then `terraform workspace select prod`.' },
            { kind: 'textMatches', regex: 'name\\s+= "web-prod-{{token}}"', describe: 'The container name `web-prod-{{token}}`', hint: 'The name should include the workspace name. Check the name in main.tf uses `${terraform.workspace}`, and that you are in prod.' },
            { kind: 'textMatches', regex: 'external = 8084', describe: 'The port `8084`', hint: 'Port 8084 is prod’s entry in `local.ports`. 8085 means the workspace isn’t called exactly `prod`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-prod',
          pasteId: 'plan-prod',
          explain: 'Workspaces share the configuration and the backend, but not the state. With the local backend, each one lives in `terraform.tfstate.d/<name>/terraform.tfstate`; `default` uses the usual `terraform.tfstate`.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` in prod. Then list the workspaces: the `*` marks the current one.',
        },
        {
          kind: 'paste',
          id: 'workspace-list',
          label: 'terraform workspace list',
          command: 'terraform workspace list',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^\\s*\\* prod$', flags: 'm', describe: 'The current workspace `* prod`', hint: 'Another workspace is selected. Run `terraform workspace select prod` and list again.' },
            { kind: 'textMatches', regex: '^\\s*dev$', flags: 'm', describe: 'The `dev` workspace', hint: 'There’s no dev workspace. Create it with `terraform workspace new dev`.' },
            { kind: 'textMatches', regex: '^\\s*default$', flags: 'm', describe: 'The `default` workspace', hint: 'Every working directory has a `default` workspace. Run the command in the exercise folder.' },
          ],
        },
        {
          kind: 'paste',
          id: 'show-prod',
          label: 'State as JSON, in prod',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'attrEquals', address: 'docker_container.web', path: 'name', value: 'web-prod-{{token}}', hint: 'This should be prod’s state. If the name says dev, run `terraform workspace select prod`. If there’s no container, apply in prod first.' },
            { kind: 'attrEquals', address: 'docker_container.web', path: 'ports[0].external', value: 8084, hint: 'prod’s container publishes port 8084. Check `local.ports` in main.tf.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Now ask Docker. If the command below prints nothing, there’s nothing to paste: no container from this attempt is running. Apply in both workspaces first.',
        },
        {
          kind: 'paste',
          id: 'docker-ps',
          label: 'Both containers in Docker',
          command: `docker ps --filter name={{token}} --format "{{.Names}}"`,
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^web-dev-{{token}}$', flags: 'm', describe: 'The container `web-dev-{{token}}`', hint: 'The dev container is missing. Select dev with `terraform workspace select dev`, apply, and switch back.' },
            { kind: 'textMatches', regex: '^web-prod-{{token}}$', flags: 'm', describe: 'The container `web-prod-{{token}}`', hint: 'The prod container is missing. Apply in the prod workspace.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Two workspaces, two states, two containers, one configuration. Try deleting a workspace that still has resources: `terraform workspace select dev`, then `terraform workspace delete prod`. Terraform refuses with “Workspace is not empty”, because deleting it would orphan the prod container. Destroy first, as the cleanup below does.',
        },
      ],
      cleanup: 'Destroy in each workspace, then delete them:\n\n```\nterraform workspace select dev\nterraform destroy\nterraform workspace select prod\nterraform destroy\nterraform workspace select default\nterraform workspace delete dev\nterraform workspace delete prod\n```\n\nThen check `docker ps -a` shows no `web-dev-{{token}}` or `web-prod-{{token}}` container.',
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
      docs: [DOCS.workspaces, DOCS.cmdWorkspace, DOCS.workspaceName, DOCS.googleBucket],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E7.3`), put your project ID in `terraform.tfvars` and read `main.tf`: the bucket name and location depend on `terraform.workspace`, the name of the current workspace.\n\nRun `terraform init`, then create a `dev` workspace and apply in it:\n\n```\nterraform workspace new dev\nterraform apply\n```',
          docs: [DOCS.cmdWorkspace, DOCS.workspaceName],
        },
        {
          kind: 'instruction',
          body: 'Now create a second workspace. `workspace new` also switches to it:\n\n```\nterraform workspace new prod\n```',
        },
        {
          kind: 'predict',
          id: 'predict-prod',
          question: {
            kind: 'planCounts',
            prompt: 'dev already has its bucket. What will `terraform plan` report in prod?',
            expected: { add: 1, change: 0, destroy: 0 },
            explain: 'Each workspace has its own state, and prod’s is empty. Terraform plans everything again: a bucket named for prod.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-prod',
          label: 'Plan in the prod workspace',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 0, hint: '“No changes” means you’re still in dev: run `terraform workspace show`, then `terraform workspace select prod`.' },
            { kind: 'textMatches', regex: 'name\\s+= "web-prod-{{token}}"', describe: 'The bucket name `web-prod-{{token}}`', hint: 'The name should include the workspace name. Check the name in main.tf uses `${terraform.workspace}`, and that you are in prod.' },
            { kind: 'textMatches', regex: 'location\\s+= "US-EAST1"', describe: 'The location `US-EAST1`', hint: '`US-EAST1` is prod’s entry in `local.locations`. `US-CENTRAL1` means the workspace isn’t called exactly `prod`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-prod',
          pasteId: 'plan-prod',
          explain: 'Workspaces share the configuration and the backend, but not the state. With the local backend, each one lives in `terraform.tfstate.d/<name>/terraform.tfstate`; `default` uses the usual `terraform.tfstate`.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` in prod. Then list the workspaces: the `*` marks the current one.',
        },
        {
          kind: 'paste',
          id: 'workspace-list',
          label: 'terraform workspace list',
          command: 'terraform workspace list',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^\\s*\\* prod$', flags: 'm', describe: 'The current workspace `* prod`', hint: 'Another workspace is selected. Run `terraform workspace select prod` and list again.' },
            { kind: 'textMatches', regex: '^\\s*dev$', flags: 'm', describe: 'The `dev` workspace', hint: 'There’s no dev workspace. Create it with `terraform workspace new dev`.' },
            { kind: 'textMatches', regex: '^\\s*default$', flags: 'm', describe: 'The `default` workspace', hint: 'Every working directory has a `default` workspace. Run the command in the exercise folder.' },
          ],
        },
        {
          kind: 'paste',
          id: 'show-prod',
          label: 'State as JSON, in prod',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'attrEquals', address: 'google_storage_bucket.web', path: 'name', value: 'web-prod-{{token}}', hint: 'This should be prod’s state. If the name says dev, run `terraform workspace select prod`. If there’s no bucket, apply in prod first.' },
            { kind: 'attrEquals', address: 'google_storage_bucket.web', path: 'location', value: 'US-EAST1', hint: 'prod’s bucket is in US-EAST1. Check `local.locations` in main.tf.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Now ask Google Cloud. If the command below prints nothing, there’s nothing to paste: no bucket from this attempt exists. Apply in both workspaces first.',
        },
        {
          kind: 'paste',
          id: 'buckets',
          label: 'Both buckets in Google Cloud',
          command: `gcloud storage buckets list --filter="name~{{token}}" --format="value(name)"`,
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^web-dev-{{token}}$', flags: 'm', describe: 'The bucket `web-dev-{{token}}`', hint: 'The dev bucket is missing. Select dev with `terraform workspace select dev`, apply, and switch back.' },
            { kind: 'textMatches', regex: '^web-prod-{{token}}$', flags: 'm', describe: 'The bucket `web-prod-{{token}}`', hint: 'The prod bucket is missing. Apply in the prod workspace.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Two workspaces, two states, two buckets, one configuration. Try deleting a workspace that still has resources: `terraform workspace select dev`, then `terraform workspace delete prod`. Terraform refuses with “Workspace is not empty”, because deleting it would orphan the prod bucket. Destroy first, as the cleanup below does.',
        },
      ],
      cleanup: 'Destroy in each workspace, then delete them:\n\n```\nterraform workspace select dev\nterraform destroy\nterraform workspace select prod\nterraform destroy\nterraform workspace select default\nterraform workspace delete dev\nterraform workspace delete prod\n```\n\nThen check `gcloud storage ls` shows no `web-dev-{{token}}` or `web-prod-{{token}}` bucket.',
    },
  },
  conceptQuestions: [
    {
      kind: 'truefalse',
      prompt: 'The `default` workspace can be deleted once another workspace exists.',
      answer: false,
      explain: 'The default workspace can never be deleted; Terraform answers “cannot delete default state”.',
    },
    {
      kind: 'single',
      prompt: 'With the local backend, where is the state of a workspace named `dev`?',
      options: ['terraform.tfstate', 'terraform.tfstate.d/dev/terraform.tfstate', '.terraform/dev.tfstate', 'dev/terraform.tfstate'],
      answer: 1,
      explain: 'Non-default workspaces live under `terraform.tfstate.d/<name>/`. Remote backends store them their own way, for example as one row per workspace in pg.',
    },
    {
      kind: 'single',
      prompt: 'Why does HashiCorp advise against CLI workspaces for separating environments such as dev and prod?',
      options: [
        'Workspaces are slower',
        'All workspaces share one backend and its credentials, so they can’t be isolated from each other',
        'Workspaces can’t use variables',
        'Workspaces are only available in HCP Terraform',
      ],
      answer: 1,
      explain: 'Environments usually need separate credentials and access controls. Separate configurations or backends (or HCP Terraform workspaces) give that; CLI workspaces don’t.',
    },
    {
      kind: 'single',
      prompt: 'Which value tells a configuration which CLI workspace it runs in?',
      options: ['var.workspace', 'terraform.workspace', 'local.workspace', 'path.workspace'],
      answer: 1,
      explain: '`terraform.workspace` holds the current workspace name, for example to vary names, sizes or counts.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
