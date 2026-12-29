import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E4.2/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E4.2/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E4.2/gcp/variables.tf?raw';
import gTfvars from '../../starter/E4.2/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E4.2/gcp/main.tf?raw';
import terraformTf from '../../starter/E4.2/docker/terraform.tf?raw';
import variablesTf from '../../starter/E4.2/docker/variables.tf?raw';
import mainTf from '../../starter/E4.2/docker/main.tf?raw';

export const E4_2: Exercise = {
  id: 'E4.2',
  objective: 4,
  title: 'Validation and custom conditions',
  summary: 'Reject bad input with validation, guard a resource with a precondition, and watch a check block warn.',
  minutes: 25,
  concepts: ['variable validation', 'precondition', 'check block', 'custom conditions', 'lifecycle'],
  variants: {
    docker: {
      vm: { previewPorts: [8080] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)', 'Port 8080 free on this machine'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'variables.tf', content: variablesTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.variableValidation, DOCS.customConditions, DOCS.checkBlock, DOCS.lifecycle, DOCS.httpData, DOCS.dockerContainer],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E4.2`), run `terraform init`. It installs two providers: kreuzwerker/docker and hashicorp/http.\n\nThen do **TODO 1** in `variables.tf`: add a `validation` block to `external_port` that allows only 8000 to 8999, with the exact error message given in the comment.',
          docs: [DOCS.variableValidation],
        },
        {
          kind: 'predict',
          id: 'predict-validation',
          question: {
            kind: 'single',
            prompt: 'You run `terraform plan -var external_port=80`. What happens?',
            options: [
              'The plan succeeds; validation only runs during apply',
              'Terraform reports your error message and the plan fails, so nothing can be applied',
              'Terraform silently uses the default, 8080',
              'Docker refuses port 80 during apply',
            ],
            answer: 1,
            explain: 'Validation rules check input values while Terraform plans. A failing rule is an error, so the run stops before anything changes.',
          },
        },
        {
          kind: 'paste',
          id: 'validation',
          label: 'Plan with port 80',
          command: 'terraform plan -var external_port=80 -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Invalid value for variable', describe: 'The error `Invalid value for variable`', hint: 'If the plan succeeded, the validation block is missing or its condition lets 80 through. It goes inside `variable "external_port"`, and the condition must be true only for 8000 to 8999.' },
            { kind: 'textMatches', regex: 'external_port must be between 8000 and 8999\\.', describe: 'Your error message `external_port must be between 8000 and 8999.`', hint: 'Use the exact `error_message` from the TODO comment, including the full stop at the end.' },
            { kind: 'textMatches', regex: 'var\\.external_port is 80', describe: 'The line showing `var.external_port is 80`', hint: 'Pass the value on the command line exactly as shown: `-var external_port=80`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-validation',
          pasteId: 'validation',
          explain: 'Terraform shows which variable failed, its value, your message and where the rule lives. Validation protects a module from bad input before any provider call.',
        },
        {
          kind: 'instruction',
          body: 'Do **TODO 2** in `main.tf`: inside `docker_container.web`, add a `lifecycle` block with a `precondition` that fails when `var.image` ends with `:latest`. Use the `endswith` function and the exact message from the comment.',
          docs: [DOCS.customConditions, DOCS.lifecycle],
        },
        {
          kind: 'paste',
          id: 'precondition',
          label: 'Plan with the latest tag',
          command: 'terraform plan -var image=nginx:latest -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Resource precondition failed', describe: 'The error `Resource precondition failed`', hint: 'If the plan succeeded, the precondition is missing or its condition is reversed. The condition must be true for good values: `!endswith(var.image, ":latest")`.' },
            { kind: 'textMatches', regex: 'Pin the image to a version tag, not latest\\.', describe: 'Your error message `Pin the image to a version tag, not latest.`', hint: 'Use the exact `error_message` from the TODO comment.' },
            { kind: 'textMatches', regex: 'var\\.image is "nginx:latest"', describe: 'The line showing `var.image is "nginx:latest"`', hint: 'Pass the value exactly as shown: `-var image=nginx:latest`.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'With the defaults, everything is valid. Run `terraform apply` and answer `yes`. Then open http://localhost:8080 to see nginx.',
        },
        {
          kind: 'paste',
          id: 'apply',
          label: 'Apply output',
          command: 'terraform apply -auto-approve -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 2, change: 0, destroy: 0, hint: 'The apply should create the image and the container and end with “Apply complete! Resources: 2 added”. If it already ran once, the paste says 0 added: run `terraform destroy`, then this command again.' },
            { kind: 'tokenPresent' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Do **TODO 3** in `main.tf`: add the `check "web_responds"` block, with a scoped `data "http" "web"` that requests `/health` and an `assert` that the status code is 200.',
          docs: [DOCS.checkBlock, DOCS.httpData],
        },
        {
          kind: 'predict',
          id: 'predict-check',
          question: {
            kind: 'single',
            prompt: 'nginx has no `/health` page, so it answers 404. What does `terraform plan` do when the check’s assertion fails?',
            options: [
              'Stops with an error, like validation',
              'Reports a warning and finishes the plan',
              'Plans to replace the container',
              'Nothing: checks only run in HCP Terraform',
            ],
            answer: 1,
            explain: 'Check blocks report problems as warnings and never block a plan or apply. They watch the infrastructure; they don’t guard changes.',
          },
        },
        {
          kind: 'paste',
          id: 'check-failing',
          label: 'Plan with the /health check',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Warning: Check block assertion failed', describe: 'The warning `Check block assertion failed`', hint: 'Check that the block is named `check "web_responds"`, its data source requests `/health` and the assert compares `data.http.web.status_code` with 200. “Error making request” instead means nginx isn’t reachable: is the container running?' },
            { kind: 'textMatches', regex: 'data\\.http\\.web\\.status_code is 404', describe: 'The line `data.http.web.status_code is 404`', hint: 'The URL must point at the container, `http://localhost:${var.external_port}/health`. A different status means a different page was requested.' },
            { kind: 'planSummary', add: 0, change: 0, destroy: 0, hint: 'Nothing should change, only the warning appears. If the plan wants to create the container, it was stopped or removed: run `terraform apply` first.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-check',
          pasteId: 'check-failing',
          explain: 'The assertion failed, Terraform printed your message as a warning, and the plan finished with nothing to change. A check reads its data source on every plan and apply, so it keeps reporting until the problem is fixed.',
        },
        {
          kind: 'instruction',
          body: 'Change the check’s URL from `/health` to `/`, which nginx serves, and run the plan again.',
        },
        {
          kind: 'paste',
          id: 'check-passing',
          label: 'Plan with the fixed check',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'data\\.http\\.web: Read complete after \\S+ \\[id=http://localhost:8080/\\]', describe: 'A line saying `data.http.web` read `http://localhost:8080/`', hint: 'The URL should now end in `/` instead of `/health`. The id in this line is the URL that was requested.' },
            { kind: 'textMatches', regex: '^(?![\\s\\S]*Check block assertion failed)', describe: 'No `Check block assertion failed` warning', hint: 'The check still fails. Make sure you saved main.tf with the URL ending in `/`.' },
            { kind: 'textMatches', regex: '^(?![\\s\\S]*Error making request)', describe: 'No `Error making request` warning', hint: 'Terraform couldn’t reach nginx. Check that the container is running with `docker ps`; if not, run `terraform apply`.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Last, stop the container outside Terraform:\n\n```\ndocker stop web-{{token}}\n```',
        },
        {
          kind: 'predict',
          id: 'predict-stopped',
          question: {
            kind: 'planCounts',
            prompt: 'The container still exists but is stopped. What will `terraform plan` report?',
            expected: { add: 1, change: 0, destroy: 0 },
            explain: 'The docker provider’s `must_run` defaults to true. A stopped container no longer matches, so the refreshed state drops it and the plan creates it again. The check warns as well, because nothing answers on port 8080.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-stopped',
          label: 'Plan with the container stopped',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 0, hint: 'Did you stop the container with `docker stop web-{{token}}` first? If `docker ps` still lists it as running, the plan has nothing to do.' },
            { kind: 'textMatches', regex: 'Warning: Error making request', describe: 'The check’s warning `Error making request`', hint: 'With the container stopped, the check can’t connect. If the warning is missing, the container is still running.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-stopped',
          pasteId: 'plan-stopped',
          explain: 'Two different signals: the plan wants to recreate the container to match the configuration, and the check warns that the site is down. Only the plan would change anything; the check just tells you.',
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
      docs: [DOCS.variableValidation, DOCS.customConditions, DOCS.lifecycle, DOCS.checkBlock, DOCS.googleBucket, DOCS.googleObjectContentData],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E4.2`), put your project ID in `terraform.tfvars` and run `terraform init`.\n\nThen do **TODO 1** in `variables.tf`: add a `validation` block to `retention_days` that allows only 1 to 30, with the exact error message given in the comment.',
          docs: [DOCS.variableValidation],
        },
        {
          kind: 'predict',
          id: 'predict-validation',
          question: {
            kind: 'single',
            prompt: 'You run `terraform plan -var retention_days=90`. What happens?',
            options: [
              'The plan succeeds; validation only runs during apply',
              'Terraform reports your error message and the plan fails, so nothing can be applied',
              'Terraform silently uses the default, 7',
              'Google Cloud refuses the value during apply',
            ],
            answer: 1,
            explain: 'Validation rules check input values while Terraform plans. A failing rule is an error, so the run stops before anything changes.',
          },
        },
        {
          kind: 'paste',
          id: 'validation',
          label: 'Plan with 90 days',
          command: 'terraform plan -var retention_days=90 -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Invalid value for variable', describe: 'The error `Invalid value for variable`', hint: 'If the plan succeeded, the validation block is missing or its condition lets 90 through. It goes inside `variable "retention_days"`, and the condition must be true only for 1 to 30.' },
            { kind: 'textMatches', regex: 'retention_days must be between 1 and 30\\.', describe: 'Your error message `retention_days must be between 1 and 30.`', hint: 'Use the exact `error_message` from the TODO comment, including the full stop at the end.' },
            { kind: 'textMatches', regex: 'var\\.retention_days is 90', describe: 'The line showing `var.retention_days is 90`', hint: 'Pass the value on the command line exactly as shown: `-var retention_days=90`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-validation',
          pasteId: 'validation',
          explain: 'Terraform shows which variable failed, its value, your message and where the rule lives. Validation protects a module from bad input before any provider call.',
        },
        {
          kind: 'instruction',
          body: 'Do **TODO 2** in `main.tf`: inside `google_storage_bucket.web`, add a `lifecycle` block with a `precondition` that fails when `var.environment` is `"prod"` and `var.force_destroy` is true. Use the exact message from the comment.',
          docs: [DOCS.customConditions, DOCS.lifecycle],
        },
        {
          kind: 'paste',
          id: 'precondition',
          label: 'Plan for prod',
          command: 'terraform plan -var environment=prod -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Resource precondition failed', describe: 'The error `Resource precondition failed`', hint: 'If the plan succeeded, the precondition is missing or its condition is reversed. The condition must be true for good values: `!(var.environment == "prod" && var.force_destroy)`.' },
            { kind: 'textMatches', regex: 'Never set force_destroy on a prod bucket\\.', describe: 'Your error message `Never set force_destroy on a prod bucket.`', hint: 'Use the exact `error_message` from the TODO comment.' },
            { kind: 'textMatches', regex: 'var\\.environment is "prod"', describe: 'The line showing `var.environment is "prod"`', hint: 'Pass the value exactly as shown: `-var environment=prod`.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'With the defaults, everything is valid. Run `terraform apply` and answer `yes`. It creates the bucket and an object `index.html` whose content is `ok`.',
        },
        {
          kind: 'paste',
          id: 'apply',
          label: 'Apply output',
          command: 'terraform apply -auto-approve -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 2, change: 0, destroy: 0, hint: 'The apply should create the bucket and the object and end with “Apply complete! Resources: 2 added”. If it already ran once, the paste says 0 added: run `terraform destroy`, then this command again.' },
            { kind: 'tokenPresent' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Do **TODO 3** in `main.tf`: add the `check "site_ok"` block, with a scoped `data "google_storage_bucket_object_content" "page"` that reads `health.html` and an `assert` that its content is `"ok"`.',
          docs: [DOCS.checkBlock, DOCS.googleObjectContentData],
        },
        {
          kind: 'predict',
          id: 'predict-check',
          question: {
            kind: 'single',
            prompt: 'There is no `health.html` in the bucket, so the check’s data source gets a 404. What does `terraform plan` do?',
            options: [
              'Stops with an error, because a data source failed',
              'Reports a warning and finishes the plan',
              'Plans to create `health.html`',
              'Nothing: checks only run in HCP Terraform',
            ],
            answer: 1,
            explain: 'Everything inside a check block reports as a warning, including errors from its scoped data source. Checks watch the infrastructure; they never block a plan or apply.',
          },
        },
        {
          kind: 'paste',
          id: 'check-failing',
          label: 'Plan with the health.html check',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Warning: Error downloading storage bucket object', describe: 'The warning `Error downloading storage bucket object`', hint: 'Check that the block is named `check "site_ok"` and its data source reads `health.html` from `google_storage_bucket.web.name`. If the plan stopped with “Error:”, the data source is outside the check block.' },
            { kind: 'textMatches', regex: 'No such object: web-{{token}}/health\\.html', describe: 'The 404 for `web-{{token}}/health.html`', hint: 'The data source must read the object `health.html` from this attempt’s bucket, `web-{{token}}`.' },
            { kind: 'textMatches', regex: 'in check "site_ok"', describe: 'The warning located `in check "site_ok"`', hint: 'Name the block `check "site_ok"` and put the data source inside it.' },
            { kind: 'planSummary', add: 0, change: 0, destroy: 0, hint: 'Nothing should change, only the warning appears. If the plan wants to create something, the bucket or object is missing: run `terraform apply` first.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-check',
          pasteId: 'check-failing',
          explain: 'The read failed, Terraform printed it as a warning located in your check, and the plan finished with nothing to change. The assertion couldn’t even run. A check runs on every plan and apply, so it keeps warning until the problem is fixed.',
        },
        {
          kind: 'instruction',
          body: 'Change the data source’s `name` from `health.html` to `index.html`, which exists and says `ok`, and run the plan again.',
        },
        {
          kind: 'paste',
          id: 'check-passing',
          label: 'Plan with the fixed check',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'data\\.google_storage_bucket_object_content\\.page: Read complete after \\S+ \\[id=web-{{token}}-index\\.html\\]', describe: 'A line saying the data source read `index.html`', hint: 'The name should now be `index.html` instead of `health.html`. The id in this line names the object that was read.' },
            { kind: 'textMatches', regex: '^(?![\\s\\S]*Check block assertion failed)', describe: 'No `Check block assertion failed` warning', hint: 'The object was read but the assertion failed. The condition must compare the content with `"ok"`, exactly.' },
            { kind: 'textMatches', regex: '^(?![\\s\\S]*Error downloading storage bucket object)', describe: 'No `Error downloading storage bucket object` warning', hint: 'The object still can’t be found. Make sure you saved main.tf with the name `index.html`.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Last, delete the object outside Terraform:\n\n```\ngcloud storage rm gs://web-{{token}}/index.html\n```',
        },
        {
          kind: 'predict',
          id: 'predict-deleted',
          question: {
            kind: 'planCounts',
            prompt: 'The object is gone, but it’s still in the state. What will `terraform plan` report?',
            expected: { add: 1, change: 0, destroy: 0 },
            explain: 'The refresh finds the object missing and drops it from the state, so the plan creates it again. The check warns as well, because it can’t read `index.html`.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-deleted',
          label: 'Plan with the object deleted',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 0, hint: 'Did you delete the object with `gcloud storage rm` first? If `gcloud storage ls gs://web-{{token}}` still lists `index.html`, the plan has nothing to do.' },
            { kind: 'textMatches', regex: '# google_storage_bucket_object\\.index will be created', describe: 'A line saying `google_storage_bucket_object.index` will be created', hint: 'The plan should recreate the object you deleted. If it creates the bucket too, the bucket was deleted as well.' },
            { kind: 'textMatches', regex: 'No such object: web-{{token}}/index\\.html', describe: 'The check’s warning that `index.html` is missing', hint: 'With the object deleted, the check can’t read it. If the warning is missing, the object is still there.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-deleted',
          pasteId: 'plan-deleted',
          explain: 'Two different signals: the plan wants to recreate the object to match the configuration, and the check warns that the page is missing. Only the plan would change anything; the check just tells you.',
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `gcloud storage ls` shows no `web-{{token}}` bucket.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'Which custom condition blocks a run, and which only warns?',
      options: [
        'Validation and preconditions stop the run with an error; check blocks only warn',
        'All three stop the run with an error',
        'All three only warn',
        'Check blocks stop the run; validation only warns',
      ],
      answer: 0,
      explain: 'Validation, preconditions and postconditions are errors. Check blocks are designed to report without blocking, so they can watch things Terraform doesn’t manage.',
    },
    {
      kind: 'single',
      prompt: 'In Terraform 1.12, what may a variable’s validation condition refer to?',
      options: [
        'Only the variable itself',
        'The variable, and other variables, locals and data sources too',
        'Only resource attributes',
        'Nothing; the condition must be a literal',
      ],
      answer: 1,
      explain: 'Since Terraform 1.9, a validation condition may also refer to other variables, locals and data sources. Before 1.9 it could refer only to the variable being validated.',
    },
    {
      kind: 'truefalse',
      prompt: 'A data source declared inside a check block makes the whole plan fail if it can’t be read.',
      answer: false,
      explain: 'A scoped data source in a check block reports its errors as warnings, as you saw when it couldn’t reach or find what it was reading. The plan still finished.',
    },
    {
      kind: 'single',
      prompt: 'Where can a `precondition` block appear?',
      options: ['In a resource’s or data source’s `lifecycle` block, or in an output block', 'Only in variable blocks', 'Only in check blocks', 'In the terraform block'],
      answer: 0,
      explain: 'Preconditions go in the `lifecycle` block of resources and data sources, and directly in output blocks. Postconditions go in `lifecycle` blocks only.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
