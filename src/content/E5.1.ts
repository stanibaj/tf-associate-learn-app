import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E5.1/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E5.1/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E5.1/gcp/variables.tf?raw';
import gTfvars from '../../starter/E5.1/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E5.1/gcp/main.tf?raw';
import gOutputsTf from '../../starter/E5.1/gcp/outputs.tf?raw';
import gModTerraformTf from '../../starter/E5.1/gcp/modules/site/terraform.tf?raw';
import gModVariablesTf from '../../starter/E5.1/gcp/modules/site/variables.tf?raw';
import gModMainTf from '../../starter/E5.1/gcp/modules/site/main.tf?raw';
import gModOutputsTf from '../../starter/E5.1/gcp/modules/site/outputs.tf?raw';
import terraformTf from '../../starter/E5.1/docker/terraform.tf?raw';
import mainTf from '../../starter/E5.1/docker/main.tf?raw';
import outputsTf from '../../starter/E5.1/docker/outputs.tf?raw';
import modTerraformTf from '../../starter/E5.1/docker/modules/web/terraform.tf?raw';
import modVariablesTf from '../../starter/E5.1/docker/modules/web/variables.tf?raw';
import modMainTf from '../../starter/E5.1/docker/modules/web/main.tf?raw';
import modOutputsTf from '../../starter/E5.1/docker/modules/web/outputs.tf?raw';

export const E5_1: Exercise = {
  id: 'E5.1',
  objective: 5,
  title: 'Write and call a local module',
  summary: 'Call one local module twice with different inputs and find both instances in the state.',
  minutes: 20,
  concepts: ['module block', 'local module source', 'module inputs and outputs', 'module.<name>.<output>', 'terraform init installs modules'],
  variants: {
    docker: {
      vm: { previewPorts: [8081, 8082] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)', 'Ports 8081 and 8082 free on this machine'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
        { path: 'outputs.tf', content: outputsTf },
        { path: 'modules/web/terraform.tf', content: modTerraformTf },
        { path: 'modules/web/variables.tf', content: modVariablesTf },
        { path: 'modules/web/main.tf', content: modMainTf },
        { path: 'modules/web/outputs.tf', content: modOutputsTf },
      ],
      docs: [DOCS.moduleBlock, DOCS.modulesDevelop, DOCS.moduleProviders, DOCS.dockerContainer],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E5.1`), look at `modules/web`: a module with three input variables, one container and one output. The root `main.tf` calls it once as `module "blue"`.\n\nRun `terraform init` now, before changing anything. Then complete the TODO in `main.tf`: a second call, `module "green"`, with its own name and port 8082.',
          docs: [DOCS.moduleBlock],
        },
        {
          kind: 'predict',
          id: 'predict-not-installed',
          question: {
            kind: 'single',
            prompt: 'You added `module "green"` after running init. What does `terraform plan` do?',
            options: [
              'Plans both modules; init already read ./modules/web',
              'Fails: each module call must be installed by terraform init, and green is new',
              'Plans only blue and warns about green',
              'Copies blue’s settings to green',
            ],
            answer: 1,
            explain: 'Init installs every module call into `.terraform/modules`, by call name. A new call, even to a local path, needs init again.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-not-installed',
          label: 'Plan right after adding the module call',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Module not installed', describe: 'The error `Module not installed`', hint: 'Plan right after adding the green call, without running init in between. If you already ran init, this error is gone; skip ahead by running the next plan. “Reference to undeclared module” means the green call is missing or named differently.' },
            { kind: 'textMatches', regex: 'module "green"', describe: 'The error points at `module "green"`', hint: 'The error should name the green module. Check the call is written `module "green"`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-not-installed',
          pasteId: 'plan-not-installed',
          explain: 'Run `terraform init` after adding or changing any module call or `source`. For a local path, init only records the module; for a registry module it downloads it.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform init`. Its output now lists `- green in modules/web`.',
          docs: [DOCS.cmdInit],
        },
        {
          kind: 'predict',
          id: 'predict-plan',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan` report?',
            expected: { add: 3, change: 0, destroy: 0 },
            explain: 'The image lives in the root module and is shared. Each module call creates its own container: 1 + 2 = 3 to add.',
          },
        },
        {
          kind: 'paste',
          id: 'plan',
          label: 'Plan with both modules',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 3, change: 0, destroy: 0, hint: 'Expect the image plus one container per module call. Check there are exactly two module blocks, and that the folder has no state from an earlier run.' },
            { kind: 'textMatches', regex: '# module\\.green\\.docker_container\\.this will be created', describe: 'A line saying `module.green.docker_container.this` will be created', hint: 'Resources inside a module get the prefix `module.<call name>.`. Check the call is named `green`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-plan',
          pasteId: 'plan',
          explain: 'The same resource block, `docker_container.this`, exists twice, once under each module call. Addresses keep them apart: `module.blue.docker_container.this` and `module.green.docker_container.this`.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply`. Then open http://localhost:8081 and http://localhost:8082: both serve nginx.',
        },
        {
          kind: 'paste',
          id: 'show',
          label: 'State as JSON',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'resourceExists', address: 'module.blue.docker_container.this', hint: 'Apply first. In the JSON, module resources sit under `child_modules`.' },
            { kind: 'resourceExists', address: 'module.green.docker_container.this', hint: 'There’s no green container in the state. Check the module call and run `terraform apply` again.' },
            { kind: 'attrEquals', address: 'module.green.docker_container.this', path: 'name', value: 'green-{{token}}', hint: 'Pass `name = "green-{{token}}"` to the green module call, with this attempt’s token.' },
            { kind: 'attrEquals', address: 'module.green.docker_container.this', path: 'ports[0].external', value: 8082, hint: 'Pass `external_port = 8082` to the green module call.' },
          ],
        },
        {
          kind: 'paste',
          id: 'output-json',
          label: 'Outputs as JSON',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'urls', value: ['http://localhost:8081', 'http://localhost:8082'], hint: 'The root output reads each module’s `url` output as `module.<name>.url`. Check both calls have the right ports and apply again.' },
          ],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `docker ps -a` shows no `blue-{{token}}` or `green-{{token}}` container.',
    },
    gcp: {
      prerequisites: GCP_PREREQS,
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'providers.tf', content: gProvidersTf },
        { path: 'variables.tf', content: gVariablesTf },
        { path: 'terraform.tfvars', content: gTfvars },
        { path: 'main.tf', content: gMainTf },
        { path: 'outputs.tf', content: gOutputsTf },
        { path: 'modules/site/terraform.tf', content: gModTerraformTf },
        { path: 'modules/site/variables.tf', content: gModVariablesTf },
        { path: 'modules/site/main.tf', content: gModMainTf },
        { path: 'modules/site/outputs.tf', content: gModOutputsTf },
      ],
      docs: [DOCS.moduleBlock, DOCS.modulesDevelop, DOCS.moduleProviders, DOCS.googleBucket],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E5.1`), put your project ID in `terraform.tfvars` and look at `modules/site`: a module with two input variables, a bucket with an `index.html` object, and one output. The root `main.tf` calls it once as `module "blue"`.\n\nRun `terraform init` now, before changing anything. Then complete the TODO in `main.tf`: a second call, `module "green"`, with its own name and location `US-EAST1`.',
          docs: [DOCS.moduleBlock],
        },
        {
          kind: 'predict',
          id: 'predict-not-installed',
          question: {
            kind: 'single',
            prompt: 'You added `module "green"` after running init. What does `terraform plan` do?',
            options: [
              'Plans both modules; init already read ./modules/site',
              'Fails: each module call must be installed by terraform init, and green is new',
              'Plans only blue and warns about green',
              'Copies blue’s settings to green',
            ],
            answer: 1,
            explain: 'Init installs every module call into `.terraform/modules`, by call name. A new call, even to a local path, needs init again.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-not-installed',
          label: 'Plan right after adding the module call',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Module not installed', describe: 'The error `Module not installed`', hint: 'Plan right after adding the green call, without running init in between. If you already ran init, this error is gone; skip ahead by running the next plan. “Reference to undeclared module” means the green call is missing or named differently.' },
            { kind: 'textMatches', regex: 'module "green"', describe: 'The error points at `module "green"`', hint: 'The error should name the green module. Check the call is written `module "green"`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-not-installed',
          pasteId: 'plan-not-installed',
          explain: 'Run `terraform init` after adding or changing any module call or `source`. For a local path, init only records the module; for a registry module it downloads it.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform init`. Its output now lists `- green in modules/site`.',
          docs: [DOCS.cmdInit],
        },
        {
          kind: 'predict',
          id: 'predict-plan',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan` report?',
            expected: { add: 4, change: 0, destroy: 0 },
            explain: 'Each module call creates everything in the module: a bucket and an object. Two calls make 2 × 2 = 4 to add.',
          },
        },
        {
          kind: 'paste',
          id: 'plan',
          label: 'Plan with both modules',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 4, change: 0, destroy: 0, hint: 'Expect a bucket and an object per module call. Check there are exactly two module blocks, and that the folder has no state from an earlier run.' },
            { kind: 'textMatches', regex: '# module\\.green\\.google_storage_bucket\\.this will be created', describe: 'A line saying `module.green.google_storage_bucket.this` will be created', hint: 'Resources inside a module get the prefix `module.<call name>.`. Check the call is named `green`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-plan',
          pasteId: 'plan',
          explain: 'The same resource block, `google_storage_bucket.this`, exists twice, once under each module call. Addresses keep them apart: `module.blue.google_storage_bucket.this` and `module.green.google_storage_bucket.this`.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply`. `gcloud storage ls` now lists both buckets.',
        },
        {
          kind: 'paste',
          id: 'show',
          label: 'State as JSON',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'resourceExists', address: 'module.blue.google_storage_bucket.this', hint: 'Apply first. In the JSON, module resources sit under `child_modules`.' },
            { kind: 'resourceExists', address: 'module.green.google_storage_bucket.this', hint: 'There’s no green bucket in the state. Check the module call and run `terraform apply` again.' },
            { kind: 'attrEquals', address: 'module.green.google_storage_bucket.this', path: 'name', value: 'green-{{token}}', hint: 'Pass `name = "green-{{token}}"` to the green module call, with this attempt’s token.' },
            { kind: 'attrEquals', address: 'module.green.google_storage_bucket.this', path: 'location', value: 'US-EAST1', hint: 'Pass `location = "US-EAST1"` to the green module call.' },
            { kind: 'resourceExists', address: 'module.green.google_storage_bucket_object.index', hint: 'The module also creates `index.html`. Keep modules/site as given and apply again.' },
          ],
        },
        {
          kind: 'paste',
          id: 'output-json',
          label: 'Outputs as JSON',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'urls', value: ['https://storage.googleapis.com/blue-{{token}}/index.html', 'https://storage.googleapis.com/green-{{token}}/index.html'], hint: 'The root output reads each module’s `url` output as `module.<name>.url`. Check both calls have the right names, with this attempt’s token, and apply again.' },
          ],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `gcloud storage ls` shows no `blue-{{token}}` or `green-{{token}}` bucket.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'How does the root module read a value from inside a child module?',
      options: [
        'Directly, by the resource’s address inside the module, such as module.blue.<type>.this.name',
        'Through an output declared in the child: module.blue.<output name>',
        'Through a data source',
        'Through a shared variable',
      ],
      answer: 1,
      explain: 'A module’s resources are private. The caller sees only what the module exposes with output blocks.',
    },
    {
      kind: 'truefalse',
      prompt: 'Changing a module call’s `source` requires running `terraform init` again.',
      answer: true,
      explain: 'Init installs modules. Any new call, or new source or version, must be installed before plan can use it.',
    },
    {
      kind: 'single',
      prompt: 'Why does the child module (`modules/web` or `modules/site`) have its own `required_providers` block?',
      options: [
        'Each module must pin its own Terraform version',
        'Without it, Terraform assumes the provider is hashicorp/<name>, which is wrong for providers such as kreuzwerker/docker',
        'Child modules can’t use the root module’s providers',
        'It’s required to make the module downloadable',
      ],
      answer: 1,
      explain: 'Every module that uses a provider outside the hashicorp namespace must say where it comes from. For hashicorp/google the guess would be right, but declaring it is still good practice. The provider configuration itself is inherited from the root.',
    },
    {
      kind: 'single',
      prompt: 'Where are module inputs declared, and where are they set?',
      options: [
        'Declared as variables in the child module; set as arguments in the module block',
        'Declared in the module block; set in terraform.tfvars',
        'Declared as outputs; set as locals',
        'Declared in terraform.tf; set with -var',
      ],
      answer: 0,
      explain: 'A child module declares variable blocks. The caller sets them as arguments in its `module` block, next to `source`.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
