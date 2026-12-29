import type { Exercise, Variant } from './types';
import { DOCS } from './docs';
import terraformTf from '../../starter/E8.1/docker/terraform.tf?raw';
import mainTf from '../../starter/E8.1/docker/main.tf?raw';

/** The same configuration serves both providers: remote runs can't reach local Docker or use a local gcloud login. */
const variant: Variant = {
  prerequisites: [
    'A free HCP Terraform account with an organization you own (sign up at app.terraform.io)',
    '`terraform login` run once on this machine, so the CLI has an API token',
    'Terraform 1.12 (`terraform version`)',
  ],
  starterFiles: [
    { path: 'terraform.tf', content: terraformTf },
    { path: 'main.tf', content: mainTf },
  ],
  docs: [DOCS.cloudBlock, DOCS.cliDriven, DOCS.cmdLogin, DOCS.terraformData, DOCS.hcpWorkspaces],
  steps: [
    {
      kind: 'instruction',
      body: `This exercise uses HCP Terraform instead of Docker or Google Cloud: the config is the same for both variants. \`terraform_data\` is built into Terraform, so it needs no provider and no cloud credentials. That matters, because the plan and apply run on HCP Terraform’s servers, which can’t reach Docker on your machine.

In the exercise folder you made in Set up (\`tf-practice/E8.1\`), complete the TODO in \`terraform.tf\`: a \`cloud\` block with your organization’s name, and a \`workspaces\` block with \`name = "{{token}}"\`. Then run \`terraform init\`. If you haven’t logged in yet, run \`terraform login\` first.`,
      docs: [DOCS.cloudBlock, DOCS.cmdLogin],
    },
    {
      kind: 'predict',
      id: 'predict-init',
      question: {
        kind: 'single',
        prompt: 'No workspace named `{{token}}` exists in your organization yet. What does `terraform init` do?',
        options: [
          'Fails: create the workspace in the HCP Terraform UI first',
          'Connects to HCP Terraform and uses the workspace, creating it if it doesn’t exist',
          'Creates a local workspace with `terraform workspace new`',
          'Uploads the local state file',
        ],
        answer: 1,
        explain: 'With `workspaces { name = … }`, init creates a missing workspace for you, with the default settings: remote execution, in the organization’s default project.',
      },
    },
    {
      kind: 'paste',
      id: 'init',
      label: 'Init output',
      command: 'terraform init -no-color',
      format: 'text',
      checks: [
        { kind: 'textMatches', regex: '^Initializing HCP Terraform\\.\\.\\.$', flags: 'm', describe: 'The line `Initializing HCP Terraform...`', hint: '“Initializing the backend…” means there’s no cloud block: init used local state. Add the `cloud` block inside the `terraform` block and run init again.' },
        { kind: 'textMatches', regex: 'HCP Terraform has been successfully initialized!', describe: 'The line `HCP Terraform has been successfully initialized!`', hint: '“Failed to read organization” means the organization name is wrong or you aren’t logged in: check the name in app.terraform.io and run `terraform login`.' },
      ],
    },
    {
      kind: 'compare',
      predictId: 'predict-init',
      pasteId: 'init',
      explain: 'Init found or created the workspace. Open app.terraform.io: `{{token}}` is listed under your organization, with no runs yet.',
    },
    {
      kind: 'predict',
      id: 'predict-plan',
      question: {
        kind: 'single',
        prompt: 'You run `terraform plan` in this folder. Where does the plan run?',
        options: [
          'On your machine, and the result is uploaded',
          'On HCP Terraform’s servers: the CLI uploads the configuration and streams the output back',
          'In the HCP Terraform UI only; the CLI just opens a browser',
          'Nowhere: plans are disabled for CLI-driven workspaces',
        ],
        answer: 1,
        explain: 'In the CLI-driven workflow, you work locally but runs execute remotely, in the workspace, with its variables and its state. The CLI shows a link to the run.',
      },
    },
    {
      kind: 'paste',
      id: 'plan',
      label: 'Plan output',
      command: 'terraform plan -no-color',
      format: 'text',
      checks: [
        { kind: 'textMatches', regex: 'Running plan in HCP Terraform', describe: 'The line `Running plan in HCP Terraform`', hint: 'If the plan ran locally, init didn’t configure the cloud block. Run `terraform init` again and check its output says “HCP Terraform”.' },
        { kind: 'textMatches', regex: 'https://app\\.terraform\\.io/app/[^/\\s]+/{{token}}/runs/run-[A-Za-z0-9]+', describe: 'A run URL for the workspace `{{token}}`', hint: 'The URL names the workspace. Check `name = "{{token}}"` in the workspaces block, with this attempt’s token.' },
        { kind: 'planSummary', add: 1, change: 0, destroy: 0, hint: '“No changes” means this workspace already applied the configuration. Start a new attempt for a fresh token and workspace.' },
        { kind: 'textMatches', regex: 'input\\s+= "hello from {{token}}"', describe: 'The input `hello from {{token}}` in the plan', hint: 'Keep main.tf as given in the starter for this attempt.' },
      ],
    },
    {
      kind: 'compare',
      predictId: 'predict-plan',
      pasteId: 'plan',
      explain: 'The output starts with “Preparing the remote plan” and a link. Open it: the same plan is in the run’s page, with who started it and when. Pressing Ctrl-C would stop streaming, not the run.',
    },
    {
      kind: 'instruction',
      body: 'Run `terraform apply` and answer `yes` in the terminal. You can also watch the run, and confirm it, on its page in the browser.',
    },
    {
      kind: 'paste',
      id: 'output-json',
      label: 'Outputs as JSON',
      command: 'terraform output -json',
      format: 'json',
      checks: [
        { kind: 'jsonValid' },
        { kind: 'outputEquals', name: 'greeting', value: 'hello from {{token}}', hint: 'Apply first and wait for “Apply complete!”. The CLI reads outputs from the workspace’s state in HCP Terraform.' },
      ],
    },
    {
      kind: 'predict',
      id: 'predict-state',
      question: {
        kind: 'single',
        prompt: 'Where is the state for this run?',
        options: [
          'In `terraform.tfstate` in your folder',
          'In the HCP Terraform workspace; your folder has no state file',
          'In both places, kept in sync',
          'Nowhere: terraform_data isn’t stored',
        ],
        answer: 1,
        explain: 'The workspace stores the state, keeps every version, and locks it during runs. Commands like `terraform state list` read it from there.',
      },
    },
    {
      kind: 'paste',
      id: 'state-list',
      label: 'Resources in the state',
      command: 'terraform state list',
      format: 'text',
      checks: [
        { kind: 'textMatches', regex: '^terraform_data\\.greeting$', flags: 'm', describe: 'The line `terraform_data.greeting`', hint: 'Run `terraform apply` first. “No state file was found” means the cloud block isn’t active: run `terraform init`.' },
      ],
    },
    {
      kind: 'compare',
      predictId: 'predict-state',
      pasteId: 'state-list',
      explain: '`ls` in the folder shows no `terraform.tfstate`. In the workspace’s States tab you can see this version, and roll back to an earlier one if you need to.',
    },
  ],
  cleanup: 'Run `terraform destroy` in the exercise folder; it runs remotely too. Then delete the workspace: in app.terraform.io open the `{{token}}` workspace, then Settings → Destruction and Deletion → Delete from HCP Terraform.',
};

export const E8_1: Exercise = {
  id: 'E8.1',
  objective: 8,
  title: 'HCP Terraform: CLI-driven run',
  summary: 'Connect a folder to an HCP Terraform workspace with a cloud block, and run plan and apply remotely.',
  minutes: 20,
  concepts: ['HCP Terraform', 'cloud block', 'terraform login', 'CLI-driven run workflow', 'remote execution', 'remote state'],
  variants: { docker: { ...variant, noVm: 'it needs the internet (HCP Terraform), and the browser VM has no network.' }, gcp: variant },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'What does `terraform login` do?',
      options: [
        'Logs in to the Terraform Registry to publish modules',
        'Gets an API token for HCP Terraform and saves it in the CLI credentials file',
        'Stores your cloud provider credentials in HCP Terraform',
        'Creates an organization',
      ],
      answer: 1,
      explain: 'It opens the browser to create a user API token and saves it in `credentials.tfrc.json`. Cloud provider credentials for remote runs belong in workspace variables or variable sets, not on your laptop.',
    },
    {
      kind: 'truefalse',
      prompt: 'In a workspace with remote execution, `terraform plan` on your laptop can use the files and credentials on your laptop, such as a local Docker daemon.',
      answer: false,
      explain: 'Remote runs execute on HCP Terraform’s workers, which only see the uploaded configuration and the workspace’s variables. That is why this exercise uses `terraform_data`. Set the workspace to local execution to run on your machine and keep only the state in HCP Terraform.',
    },
    {
      kind: 'multi',
      prompt: 'Which run workflows does HCP Terraform offer? Pick all that apply.',
      options: ['CLI-driven', 'VCS-driven, from commits to a connected repository', 'API-driven', 'SSH-driven'],
      answers: [0, 1, 2],
      explain: 'The three workflows are UI/VCS-driven, CLI-driven and API-driven. They all run in a workspace, with its state and variables.',
    },
    {
      kind: 'single',
      prompt: 'Which block connects a configuration to HCP Terraform?',
      options: ['`backend "hcp" {}`', '`cloud {}` inside the `terraform` block', '`provider "tfe" {}`', '`workspace {}`'],
      answer: 1,
      explain: 'The `cloud` block, available since Terraform 1.1, configures the organization and workspaces. The older `backend "remote"` still works but is legacy; the `tfe` provider manages HCP Terraform objects as resources.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
