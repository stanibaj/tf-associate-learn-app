import type { Exercise } from './types';
import { DOCS } from './docs';
import gTerraformTf from '../../starter/E7.2/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E7.2/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E7.2/gcp/variables.tf?raw';
import gTfvars from '../../starter/E7.2/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E7.2/gcp/main.tf?raw';
import terraformTf from '../../starter/E7.2/docker/terraform.tf?raw';
import mainTf from '../../starter/E7.2/docker/main.tf?raw';

export const E7_2: Exercise = {
  id: 'E7.2',
  objective: 7,
  title: 'Troubleshooting',
  summary: 'Fix a broken starter with terraform fmt, validate and TF_LOG, one error at a time.',
  minutes: 20,
  concepts: ['terraform fmt', 'terraform fmt -check', 'terraform validate', 'TF_LOG', 'reading error messages'],
  variants: {
    docker: {
      vm: { previewPorts: [] },
      prerequisites: ['Terraform 1.12 (`terraform version`)', 'Internet access to registry.terraform.io (init downloads the provider)'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.cmdFmt, DOCS.cmdValidate, DOCS.debugging, DOCS.dockerContainer],
      steps: [
        {
          kind: 'instruction',
          body: 'The starter `main.tf` is broken on purpose: badly formatted, and with two mistakes. Don’t fix anything by hand yet. In the exercise folder you made in Set up (`tf-practice/E7.2`), first ask Terraform whether the files are formatted.',
          docs: [DOCS.cmdFmt],
        },
        {
          kind: 'paste',
          id: 'fmt-check',
          label: 'terraform fmt -check',
          command: 'terraform fmt -check',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^main\\.tf$', flags: 'm', describe: 'The file name `main.tf`, listed as not formatted', hint: 'An empty result means every file is already formatted: you probably ran `terraform fmt` first. Download the starter again to get the messy version.' },
          ],
        },
        {
          kind: 'instruction',
          body: '`fmt -check` changes nothing; it lists unformatted files and exits with a non-zero code, which makes it a good CI check. Now run `terraform fmt` to rewrite the file, and look at `main.tf` again: the indentation and the `=` signs are aligned.\n\n`fmt` only fixes style; the two mistakes are still there. Run `terraform init`; `validate` needs the provider’s schema to check resource arguments.',
          docs: [DOCS.cmdFmt, DOCS.cmdInit],
        },
        {
          kind: 'predict',
          id: 'predict-validate',
          question: {
            kind: 'single',
            prompt: 'main.tf has a misspelled reference (`docker_image.ngnix`) and a wrong block name (`port` instead of `ports`). What does `terraform validate` report?',
            options: [
              'Both errors at once',
              'Only the undeclared reference; the block error shows up after you fix it',
              'Only the wrong block name',
              'Success: fmt fixed both',
            ],
            answer: 1,
            explain: 'Validate stops checking a resource body when a reference in it can’t be resolved. Fixing one error can reveal the next, so validate again after every fix.',
          },
        },
        {
          kind: 'paste',
          id: 'validate-reference',
          label: 'First validate',
          command: 'terraform validate -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Reference to undeclared resource', describe: 'The error `Reference to undeclared resource`', hint: '“Missing required provider” means init hasn’t run: run `terraform init` first. If you see a different error, you may already have fixed the typo.' },
            { kind: 'textMatches', regex: 'A managed resource "docker_image" "ngnix" has not been declared', describe: 'The message that `docker_image "ngnix"` isn’t declared', hint: 'The error should name the misspelled `ngnix`. Start from a fresh starter if you changed main.tf.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-validate',
          pasteId: 'validate-reference',
          explain: 'Read error messages from the top: the file, the line, the offending expression, then the explanation. Here it points straight at line 10 and the misspelled name.',
        },
        {
          kind: 'instruction',
          body: 'Fix the typo: `docker_image.ngnix` should be `docker_image.nginx`. Then validate again.',
        },
        {
          kind: 'paste',
          id: 'validate-block',
          label: 'Second validate',
          command: 'terraform validate -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Unsupported block type', describe: 'The error `Unsupported block type`', hint: 'If you still see “Reference to undeclared resource”, the typo isn’t fixed: the reference must be `docker_image.nginx.image_id`.' },
            { kind: 'textMatches', regex: 'Blocks of type "port" are not expected here', describe: 'The message that blocks of type `port` are not expected', hint: 'Keep the `port` block as it is for this step; fix it next.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Terraform suggests a block name, but its guess, `host`, is wrong here. Check the docker_container docs (below) for the block that publishes ports, fix it, and validate a third time.',
          docs: [DOCS.dockerContainer],
        },
        {
          kind: 'paste',
          id: 'validate',
          label: 'Third validate',
          command: 'terraform validate -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Success! The configuration is valid\\.', describe: 'The line `Success! The configuration is valid.`', hint: 'Fix the error that validate still shows. The block that publishes container ports is called `ports`.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'When an error message isn’t enough, turn on Terraform’s own logs with the `TF_LOG` environment variable. Levels go from `TRACE` (most detail) through `DEBUG`, `INFO` and `WARN` to `ERROR`. Set it to `INFO` for this terminal:\n\n- Linux or macOS: `export TF_LOG=INFO`\n- Windows PowerShell: `$env:TF_LOG = "INFO"`\n\nThen run the command below. Add `TF_LOG_PATH=terraform.log` to write the logs to a file instead of the terminal.',
          docs: [DOCS.debugging],
        },
        {
          kind: 'paste',
          id: 'tf-log',
          label: 'terraform version with TF_LOG=INFO',
          command: 'terraform version',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '\\[INFO\\]\\s+Terraform version: 1\\.\\d+\\.\\d+', describe: 'A log line `[INFO]  Terraform version: …`', hint: 'No log lines means TF_LOG isn’t set in this terminal. Set it in the same window you run the command in; a new window starts without it.' },
            { kind: 'terraformVersion', min: '1.12.0' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Turn the logs off again: `unset TF_LOG` on Linux or macOS, or `Remove-Item Env:TF_LOG` in PowerShell. Logs at `DEBUG` or `TRACE` can contain secrets, so don’t attach them to a public bug report without reading them first.',
        },
      ],
      cleanup: 'Nothing was applied, so there’s nothing to destroy. If you ran `terraform apply` anyway, run `terraform destroy` in the exercise folder.',
    },
    gcp: {
      prerequisites: ['Terraform 1.12 (`terraform version`)', 'Internet access to registry.terraform.io (init downloads the provider). Nothing is applied, so the project ID is only a placeholder here'],
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'providers.tf', content: gProvidersTf },
        { path: 'variables.tf', content: gVariablesTf },
        { path: 'terraform.tfvars', content: gTfvars },
        { path: 'main.tf', content: gMainTf },
      ],
      docs: [DOCS.cmdFmt, DOCS.cmdValidate, DOCS.debugging, DOCS.googleBucket],
      steps: [
        {
          kind: 'instruction',
          body: 'The starter `main.tf` is broken on purpose: badly formatted, and with two mistakes. Don’t fix anything by hand yet. In the exercise folder you made in Set up (`tf-practice/E7.2`), first ask Terraform whether the files are formatted.',
          docs: [DOCS.cmdFmt],
        },
        {
          kind: 'paste',
          id: 'fmt-check',
          label: 'terraform fmt -check',
          command: 'terraform fmt -check',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^main\\.tf$', flags: 'm', describe: 'The file name `main.tf`, listed as not formatted', hint: 'An empty result means every file is already formatted: you probably ran `terraform fmt` first. Download the starter again to get the messy version.' },
          ],
        },
        {
          kind: 'instruction',
          body: '`fmt -check` changes nothing; it lists unformatted files and exits with a non-zero code, which makes it a good CI check. Now run `terraform fmt` to rewrite the file, and look at `main.tf` again: the indentation and the `=` signs are aligned.\n\n`fmt` only fixes style; the two mistakes are still there. Run `terraform init`; `validate` needs the provider’s schema to check resource arguments.',
          docs: [DOCS.cmdFmt, DOCS.cmdInit],
        },
        {
          kind: 'predict',
          id: 'predict-validate',
          question: {
            kind: 'single',
            prompt: 'main.tf has a wrong block name in the bucket (`lifecycle_rules`) and a misspelled reference in the object (`google_storage_bucket.wbe`). What does `terraform validate` report?',
            options: [
              'Both errors at once, because they are in different resources',
              'Only the first error; the second shows up after you fix it',
              'Only the misspelled reference',
              'Success: fmt fixed both',
            ],
            answer: 0,
            explain: 'Validate checks every resource and reports every error it finds. It stops early only inside one resource, when a reference there can’t be resolved; then fixing one error can reveal the next. Validate again after every fix either way.',
          },
        },
        {
          kind: 'paste',
          id: 'validate-reference',
          label: 'First validate',
          command: 'terraform validate -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Reference to undeclared resource', describe: 'The error `Reference to undeclared resource`', hint: '“Missing required provider” means init hasn’t run: run `terraform init` first. If this error is missing, you may already have fixed the typo.' },
            { kind: 'textMatches', regex: 'A managed resource "google_storage_bucket" "wbe" has not been declared', describe: 'The message that `google_storage_bucket "wbe"` isn’t declared', hint: 'The error should name the misspelled `wbe`. Start from a fresh starter if you changed main.tf.' },
            { kind: 'textMatches', regex: 'Error: Unsupported block type', describe: 'The error `Unsupported block type`', hint: 'Both errors should appear in this first validate. If this one is missing, the block name was already fixed: start from a fresh starter.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-validate',
          pasteId: 'validate-reference',
          explain: 'Read error messages from the top: the file, the line, the offending expression, then the explanation. Each one points at a line and a name.',
        },
        {
          kind: 'instruction',
          body: 'Fix the typo: `google_storage_bucket.wbe` should be `google_storage_bucket.web`. Then validate again.',
        },
        {
          kind: 'paste',
          id: 'validate-block',
          label: 'Second validate',
          command: 'terraform validate -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Unsupported block type', describe: 'The error `Unsupported block type`', hint: '“Success!” means the block name is already fixed: put `lifecycle_rules` back for this step to see the error. If you still see “Reference to undeclared resource”, the reference must be `google_storage_bucket.web.name`.' },
            { kind: 'textMatches', regex: 'Blocks of type "lifecycle_rules" are not expected here', describe: 'The message that blocks of type `lifecycle_rules` are not expected', hint: 'Keep the `lifecycle_rules` block as it is for this step; fix it next.' },
            { kind: 'textMatches', regex: '^(?![\\s\\S]*Reference to undeclared resource)', describe: 'No `Reference to undeclared resource` error', hint: 'The typo is still there: the object’s `bucket` must be `google_storage_bucket.web.name`.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Terraform suggests a block name. Its guess is right this time, but don’t take it on trust: check the google_storage_bucket docs (below) for the block that sets lifecycle rules, fix it, and validate a third time.',
          docs: [DOCS.googleBucket],
        },
        {
          kind: 'paste',
          id: 'validate',
          label: 'Third validate',
          command: 'terraform validate -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Success! The configuration is valid\\.', describe: 'The line `Success! The configuration is valid.`', hint: 'Fix the error that validate still shows. The block is called `lifecycle_rule`, singular; repeat the block for more rules.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'When an error message isn’t enough, turn on Terraform’s own logs with the `TF_LOG` environment variable. Levels go from `TRACE` (most detail) through `DEBUG`, `INFO` and `WARN` to `ERROR`. Set it to `INFO` for this terminal:\n\n- Linux or macOS: `export TF_LOG=INFO`\n- Windows PowerShell: `$env:TF_LOG = "INFO"`\n\nThen run the command below. Add `TF_LOG_PATH=terraform.log` to write the logs to a file instead of the terminal.',
          docs: [DOCS.debugging],
        },
        {
          kind: 'paste',
          id: 'tf-log',
          label: 'terraform version with TF_LOG=INFO',
          command: 'terraform version',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '\\[INFO\\]\\s+Terraform version: 1\\.\\d+\\.\\d+', describe: 'A log line `[INFO]  Terraform version: …`', hint: 'No log lines means TF_LOG isn’t set in this terminal. Set it in the same window you run the command in; a new window starts without it.' },
            { kind: 'terraformVersion', min: '1.12.0' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Turn the logs off again: `unset TF_LOG` on Linux or macOS, or `Remove-Item Env:TF_LOG` in PowerShell. Logs at `DEBUG` or `TRACE` can contain secrets, so don’t attach them to a public bug report without reading them first.',
        },
      ],
      cleanup: 'Nothing was applied, so there’s nothing to destroy. If you ran `terraform apply` anyway, run `terraform destroy` in the exercise folder.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'Which command is the best fit for a CI step that fails when files aren’t formatted?',
      options: ['terraform fmt', 'terraform fmt -check', 'terraform validate', 'terraform plan -check'],
      answer: 1,
      explain: '`fmt -check` changes nothing and exits non-zero if any file needs formatting. Plain `fmt` rewrites the files.',
    },
    {
      kind: 'truefalse',
      prompt: '`terraform validate` checks that the resources can actually be created, for example that a port is free.',
      answer: false,
      explain: 'Validate checks syntax, references and argument types locally. It never calls the provider’s API; a plan or apply finds problems like a busy port.',
    },
    {
      kind: 'single',
      prompt: 'Which environment variable writes Terraform’s logs to a file?',
      options: ['TF_LOG_FILE', 'TF_LOG_PATH', 'TF_DEBUG', 'TF_LOG_OUTPUT'],
      answer: 1,
      explain: '`TF_LOG` sets the level and `TF_LOG_PATH` the file. `TF_LOG_CORE` and `TF_LOG_PROVIDER` set levels for Terraform and providers separately.',
    },
    {
      kind: 'single',
      prompt: 'Which TF_LOG level gives the most detail?',
      options: ['DEBUG', 'INFO', 'TRACE', 'ERROR'],
      answer: 2,
      explain: 'From most to least detail: TRACE, DEBUG, INFO, WARN, ERROR.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
