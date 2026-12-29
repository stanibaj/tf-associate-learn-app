import type { Exercise } from './types';
import { DOCS } from './docs';
import terraformTf from '../../starter/E4.1/docker/terraform.tf?raw';
import mainTf from '../../starter/E4.1/docker/main.tf?raw';
import variablesTf from '../../starter/E4.1/docker/variables.tf?raw';
import outputsTf from '../../starter/E4.1/docker/outputs.tf?raw';
import tfvars from '../../starter/E4.1/docker/terraform.tfvars?raw';
import autoTfvars from '../../starter/E4.1/docker/greeting.auto.tfvars?raw';
import gTerraformTf from '../../starter/E4.1/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E4.1/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E4.1/gcp/variables.tf?raw';
import gMainTf from '../../starter/E4.1/gcp/main.tf?raw';
import gTfvars from '../../starter/E4.1/gcp/terraform.tfvars?raw';
import gOutputsTf from '../../starter/E4.1/gcp/outputs.tf?raw';
import gAutoTfvars from '../../starter/E4.1/gcp/greeting.auto.tfvars?raw';
import { GCP_PREREQS } from './gcp';

export const E4_1: Exercise = {
  id: 'E4.1',
  objective: 4,
  title: 'Variables, tfvars and precedence',
  summary: 'Set one variable five ways and find out which one wins.',
  minutes: 25,
  concepts: ['input variables', 'terraform.tfvars', '*.auto.tfvars', 'TF_VAR_ environment variables', '-var', 'variable precedence', 'outputs'],
  variants: {
    docker: {
      vm: { previewPorts: [] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)', 'A POSIX shell (bash or zsh) for `export`'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'variables.tf', content: variablesTf },
        { path: 'main.tf', content: mainTf },
        { path: 'outputs.tf', content: outputsTf },
        { path: 'terraform.tfvars', content: tfvars },
        { path: 'greeting.auto.tfvars', content: autoTfvars },
      ],
      docs: [DOCS.variablePrecedence, DOCS.variableBlock, DOCS.outputBlock, DOCS.cmdOutput, DOCS.dockerContainer],
      steps: [
        {
          kind: 'instruction',
          body: `In the exercise folder you made in Set up (\`tf-practice/E4.1\`), with all six starter files in it, run \`terraform init\`.

The variable \`greeting\` is now set in three places at once:

- its \`default\` in \`variables.tf\` is \`from-default\`,
- \`terraform.tfvars\` sets \`from-tfvars\`,
- \`greeting.auto.tfvars\` sets \`from-auto-tfvars\`.

The container gets the winning value as a label, and the \`greeting\` output shows it.`,
          docs: [DOCS.variablePrecedence],
        },
        {
          kind: 'predict',
          id: 'predict-files',
          question: {
            kind: 'single',
            prompt: 'You run `terraform apply` with no other flags. Which value does `greeting` get?',
            options: ['from-default', 'from-tfvars', 'from-auto-tfvars', 'Terraform stops with an error because the variable is set twice'],
            answer: 2,
            explain: 'Both tfvars files are loaded automatically. `*.auto.tfvars` files are loaded after `terraform.tfvars`, and a later source overrides an earlier one.',
          },
        },
        { kind: 'instruction', body: 'Run `terraform apply -auto-approve`. When it finishes, print the outputs as JSON.' },
        {
          kind: 'paste',
          id: 'output-files',
          label: 'Outputs after the first apply',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'owner', value: '{{token}}', hint: 'The owner value comes from `terraform.tfvars` in the starter files. Use the starter downloaded for this attempt, so it carries your current token, then apply again.' },
            { kind: 'outputEquals', name: 'greeting', value: 'from-auto-tfvars', hint: 'Both tfvars files must be in the folder: `ls` should show `terraform.tfvars` and `greeting.auto.tfvars`. Outputs change only on apply, so run `terraform apply -auto-approve` before `terraform output -json`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-files',
          pasteId: 'output-files',
          explain: 'Precedence, lowest to highest: the default, `TF_VAR_` environment variables, `terraform.tfvars`, `terraform.tfvars.json`, `*.auto.tfvars` (in lexical order), and finally `-var` / `-var-file` on the command line.',
        },
        {
          kind: 'instruction',
          body: 'Now set the variable in your shell as well: `export TF_VAR_greeting=from-env`. Leave both tfvars files where they are.',
        },
        {
          kind: 'predict',
          id: 'predict-env',
          question: {
            kind: 'single',
            prompt: 'With `TF_VAR_greeting=from-env` exported, you run `terraform apply` again. What happens?',
            options: [
              'greeting becomes from-env: environment variables override files',
              'greeting stays from-auto-tfvars and the plan shows no changes',
              'greeting becomes from-tfvars',
              'Terraform asks which value to use',
            ],
            answer: 1,
            explain: 'Environment variables rank just above the default, below every tfvars file. The auto.tfvars value still wins, nothing changes, and the apply reports "No changes".',
          },
        },
        { kind: 'instruction', body: 'In the same shell, run `terraform apply -auto-approve` again and read its summary line before you print the outputs.' },
        {
          kind: 'paste',
          id: 'output-env',
          label: 'Outputs with TF_VAR_greeting set',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'owner', value: '{{token}}', hint: 'The owner value comes from `terraform.tfvars` in the starter files. Use the starter downloaded for this attempt, so it carries your current token, then apply again.' },
            { kind: 'outputEquals', name: 'greeting', value: 'from-auto-tfvars', hint: 'Keep both tfvars files in the folder and run `terraform apply -auto-approve` again with TF_VAR_greeting exported. If the value changed, one of the tfvars files is missing or was edited.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-env',
          pasteId: 'output-env',
          explain: 'This catches many people out: `TF_VAR_` is the weakest way to set a variable, apart from its default. It is still useful in CI, where no tfvars file sets the same variable.',
        },
        {
          kind: 'predict',
          id: 'predict-cli',
          question: {
            kind: 'single',
            prompt: 'Keeping the env var and both files, you run `terraform apply -var greeting=from-cli`. Which value wins?',
            options: ['from-cli', 'from-auto-tfvars', 'from-env', 'from-tfvars'],
            answer: 0,
            explain: '`-var` and `-var-file` on the command line have the highest precedence. If you pass several, the last one wins.',
          },
        },
        { kind: 'instruction', body: 'Run `terraform apply -auto-approve -var greeting=from-cli`, then print the outputs.' },
        {
          kind: 'paste',
          id: 'output-cli',
          label: 'Outputs after -var',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'owner', value: '{{token}}', hint: 'The owner value comes from `terraform.tfvars` in the starter files. Use the starter downloaded for this attempt, so it carries your current token, then apply again.' },
            { kind: 'outputEquals', name: 'greeting', value: 'from-cli', hint: 'Pass the value on the command line: `terraform apply -auto-approve -var greeting=from-cli`, then print the outputs. Check the spelling of the variable name in `-var`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-cli',
          pasteId: 'output-cli',
          explain: 'The command-line value won. Look at the apply output above the JSON: the container "must be replaced", because the Docker provider can’t change labels on a running container. A new value for one variable can mean a new resource.',
        },
      ],
      cleanup: 'Run `unset TF_VAR_greeting`, then `terraform destroy` in the exercise folder, and check `docker ps -a` shows no `web-{{token}}` container.',
    },
    gcp: {
      prerequisites: [...GCP_PREREQS, 'A POSIX shell (bash or zsh) for `export`'],
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'providers.tf', content: gProvidersTf },
        { path: 'variables.tf', content: gVariablesTf },
        { path: 'main.tf', content: gMainTf },
        { path: 'outputs.tf', content: gOutputsTf },
        { path: 'terraform.tfvars', content: gTfvars },
        { path: 'greeting.auto.tfvars', content: gAutoTfvars },
      ],
      docs: [DOCS.variablePrecedence, DOCS.variableBlock, DOCS.outputBlock, DOCS.cmdOutput, DOCS.googleBucket],
      steps: [
        {
          kind: 'instruction',
          body: `In the exercise folder you made in Set up (\`tf-practice/E4.1\`), with all seven starter files in it, put your project ID in \`terraform.tfvars\` and run \`terraform init\`.

The variable \`greeting\` is now set in three places at once:

- its \`default\` in \`variables.tf\` is \`from-default\`,
- \`terraform.tfvars\` sets \`from-tfvars\`,
- \`greeting.auto.tfvars\` sets \`from-auto-tfvars\`.

The bucket gets the winning value as a label, and the \`greeting\` output shows it.`,
          docs: [DOCS.variablePrecedence],
        },
        {
          kind: 'predict',
          id: 'predict-files',
          question: {
            kind: 'single',
            prompt: 'You run `terraform apply` with no other flags. Which value does `greeting` get?',
            options: ['from-default', 'from-tfvars', 'from-auto-tfvars', 'Terraform stops with an error because the variable is set twice'],
            answer: 2,
            explain: 'Both tfvars files are loaded automatically. `*.auto.tfvars` files are loaded after `terraform.tfvars`, and a later source overrides an earlier one.',
          },
        },
        { kind: 'instruction', body: 'Run `terraform apply -auto-approve`. When it finishes, print the outputs as JSON.' },
        {
          kind: 'paste',
          id: 'output-files',
          label: 'Outputs after the first apply',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'owner', value: '{{token}}', hint: 'The owner value comes from `terraform.tfvars` in the starter files. Use the starter downloaded for this attempt, so it carries your current token, then apply again.' },
            { kind: 'outputEquals', name: 'greeting', value: 'from-auto-tfvars', hint: 'Both tfvars files must be in the folder: `ls` should show `terraform.tfvars` and `greeting.auto.tfvars`. Outputs change only on apply, so run `terraform apply -auto-approve` before `terraform output -json`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-files',
          pasteId: 'output-files',
          explain: 'Precedence, lowest to highest: the default, `TF_VAR_` environment variables, `terraform.tfvars`, `terraform.tfvars.json`, `*.auto.tfvars` (in lexical order), and finally `-var` / `-var-file` on the command line.',
        },
        {
          kind: 'instruction',
          body: 'Now set the variable in your shell as well: `export TF_VAR_greeting=from-env`. Leave both tfvars files where they are.',
        },
        {
          kind: 'predict',
          id: 'predict-env',
          question: {
            kind: 'single',
            prompt: 'With `TF_VAR_greeting=from-env` exported, you run `terraform apply` again. What happens?',
            options: [
              'greeting becomes from-env: environment variables override files',
              'greeting stays from-auto-tfvars and the plan shows no changes',
              'greeting becomes from-tfvars',
              'Terraform asks which value to use',
            ],
            answer: 1,
            explain: 'Environment variables rank just above the default, below every tfvars file. The auto.tfvars value still wins, nothing changes, and the apply reports "No changes".',
          },
        },
        { kind: 'instruction', body: 'In the same shell, run `terraform apply -auto-approve` again and read its summary line before you print the outputs.' },
        {
          kind: 'paste',
          id: 'output-env',
          label: 'Outputs with TF_VAR_greeting set',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'owner', value: '{{token}}', hint: 'The owner value comes from `terraform.tfvars` in the starter files. Use the starter downloaded for this attempt, so it carries your current token, then apply again.' },
            { kind: 'outputEquals', name: 'greeting', value: 'from-auto-tfvars', hint: 'Keep both tfvars files in the folder and run `terraform apply -auto-approve` again with TF_VAR_greeting exported. If the value changed, one of the tfvars files is missing or was edited.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-env',
          pasteId: 'output-env',
          explain: 'This catches many people out: `TF_VAR_` is the weakest way to set a variable, apart from its default. It is still useful in CI, where no tfvars file sets the same variable.',
        },
        {
          kind: 'predict',
          id: 'predict-cli',
          question: {
            kind: 'single',
            prompt: 'Keeping the env var and both files, you run `terraform apply -var greeting=from-cli`. Which value wins?',
            options: ['from-cli', 'from-auto-tfvars', 'from-env', 'from-tfvars'],
            answer: 0,
            explain: '`-var` and `-var-file` on the command line have the highest precedence. If you pass several, the last one wins.',
          },
        },
        { kind: 'instruction', body: 'Run `terraform apply -auto-approve -var greeting=from-cli`, then print the outputs.' },
        {
          kind: 'paste',
          id: 'output-cli',
          label: 'Outputs after -var',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'owner', value: '{{token}}', hint: 'The owner value comes from `terraform.tfvars` in the starter files. Use the starter downloaded for this attempt, so it carries your current token, then apply again.' },
            { kind: 'outputEquals', name: 'greeting', value: 'from-cli', hint: 'Pass the value on the command line: `terraform apply -auto-approve -var greeting=from-cli`, then print the outputs. Check the spelling of the variable name in `-var`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-cli',
          pasteId: 'output-cli',
          explain: 'The command-line value won. Look at the apply output above the JSON: the bucket is “updated in-place”, because bucket labels can change on the existing bucket. On other resources, a new value for one variable can force a replacement instead.',
        },
      ],
      cleanup: 'Run `unset TF_VAR_greeting`, then `terraform destroy` in the exercise folder, and check `gcloud storage ls` shows no `web-{{token}}` bucket.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'A variable has no default and is set nowhere. What does `terraform plan` do when you run it in a terminal?',
      options: ['Uses an empty string', 'Prompts you to enter a value', 'Skips resources that use it', 'Uses null and continues'],
      answer: 1,
      explain: 'A variable without a default is required. Run interactively, Terraform prompts for it; with `-input=false`, as in CI, it fails instead.',
    },
    {
      kind: 'single',
      prompt: 'You keep a `prod.tfvars` file. How do you use it?',
      options: [
        'Terraform loads it automatically because it ends in .tfvars',
        'Rename it to prod.auto.tfvars, or pass -var-file=prod.tfvars',
        'Set TF_VAR_FILE=prod.tfvars',
        'Reference it in a variable block',
      ],
      answer: 1,
      explain: 'Only `terraform.tfvars`, `terraform.tfvars.json` and `*.auto.tfvars(.json)` load automatically. Any other file needs `-var-file`.',
    },
    {
      kind: 'truefalse',
      prompt: '`terraform.tfvars` sets `region = "us"`. In your terminal, you set an environment variable with `export TF_VAR_region=eu`, then run `terraform apply` in the same terminal. Terraform uses `eu` for this run.',
      answer: false,
      explain: 'Terraform uses `us`. An environment variable set in the terminal ranks below `terraform.tfvars`, so the file wins. To override the file for a single run, pass the value on the command line: `terraform apply -var region=eu`.',
    },
    {
      kind: 'multi',
      prompt: 'Which of these does an output block do? Pick all that apply.',
      options: [
        'Shows a value after apply',
        'Exposes a value from a child module to its caller',
        'Sets an input variable for the next run',
        'Makes a value readable with `terraform output`',
      ],
      answers: [0, 1, 3],
      explain: 'Outputs are a configuration’s return values: printed after apply, readable with `terraform output`, and the way a module hands values to its caller. They never feed back into inputs.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
