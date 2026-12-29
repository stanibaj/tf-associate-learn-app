import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E4.6/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E4.6/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E4.6/gcp/variables.tf?raw';
import gTfvars from '../../starter/E4.6/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E4.6/gcp/main.tf?raw';
import gOutputsTf from '../../starter/E4.6/gcp/outputs.tf?raw';
import terraformTf from '../../starter/E4.6/docker/terraform.tf?raw';
import mainTf from '../../starter/E4.6/docker/main.tf?raw';
import outputsTf from '../../starter/E4.6/docker/outputs.tf?raw';

export const E4_6: Exercise = {
  id: 'E4.6',
  objective: 4,
  title: 'Data sources and functions',
  summary: 'Read a network created outside Terraform with a data block, and try functions in terraform console.',
  minutes: 20,
  concepts: ['data sources', 'data.<type>.<name>', 'built-in functions', 'terraform console', 'cidrsubnet', 'format', 'upper'],
  variants: {
    docker: {
      vm: { previewPorts: [] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
        { path: 'outputs.tf', content: outputsTf },
      ],
      docs: [DOCS.dataSources, DOCS.dockerNetworkData, DOCS.functions, DOCS.cmdConsole, DOCS.cidrsubnet],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E4.6`), run `terraform init`. Then complete the TODO in `main.tf`: a `data "docker_network" "shared"` block that reads the network named `shared-{{token}}`. Don’t create the network yet.',
          docs: [DOCS.dataSources, DOCS.dockerNetworkData],
        },
        {
          kind: 'predict',
          id: 'predict-missing',
          question: {
            kind: 'single',
            prompt: 'The network `shared-{{token}}` doesn’t exist yet. What does `terraform plan` do?',
            options: ['Plans to create the network', 'Fails, because a data source only reads an object that already exists', 'Plans the container and skips the network', 'Waits until the network appears'],
            answer: 1,
            explain: 'A data source reads; it never creates. If the object isn’t there, the read fails and so does the plan.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-missing',
          label: 'Plan before the network exists',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Could not find docker network', describe: 'The error `Could not find docker network`', hint: 'Run the plan before creating the network. If you already created it, remove it with `docker network rm shared-{{token}}` and plan again. “Reference to undeclared resource” means the data block is missing or named differently.' },
            { kind: 'textMatches', regex: 'network shared-{{token}} not found', describe: 'The message that `shared-{{token}}` was not found', hint: 'The data block must read the name `shared-{{token}}`, with this attempt’s token.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-missing',
          pasteId: 'plan-missing',
          explain: 'Data sources are read during plan, so a missing object stops the plan early. Use them for things other teams or tools manage, such as a shared network or the latest image ID.',
        },
        {
          kind: 'instruction',
          body: 'Now create the network outside Terraform, then run `terraform apply`:\n\n```\ndocker network create shared-{{token}}\n```',
        },
        {
          kind: 'paste',
          id: 'output-json',
          label: 'Outputs as JSON',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'network_name', value: 'shared-{{token}}', hint: 'The output reads the name from the data source. Check the data block reads `shared-{{token}}` and that you applied after creating the network.' },
            { kind: 'outputEquals', name: 'network_driver', value: 'bridge', hint: '`docker network create` makes a bridge network by default. If the output is missing, apply first.' },
            { kind: 'outputEquals', name: 'container_label', value: 'web-{{token}}@BRIDGE', hint: 'This output comes from outputs.tf as given. Don’t edit it; apply again with the starter files for this attempt.' },
          ],
        },
        {
          kind: 'instruction',
          body: '`terraform console` evaluates expressions against your configuration and state. You can pipe one expression into it, as the next commands do, or run it on its own and type at the prompt (exit with `exit` or Ctrl+D).',
          docs: [DOCS.cmdConsole, DOCS.functions],
        },
        {
          kind: 'predict',
          id: 'predict-cidr',
          question: {
            kind: 'single',
            prompt: 'What does `cidrsubnet("10.0.0.0/16", 8, 2)` return?',
            options: ['"10.0.2.0/24"', '"10.2.0.0/16"', '"10.0.0.2/24"', '"10.0.8.0/24"'],
            answer: 0,
            explain: 'Adding 8 bits to /16 makes /24 subnets, and netnum 2 picks the third one (counting from 0): 10.0.2.0/24.',
          },
        },
        {
          kind: 'paste',
          id: 'console-cidr',
          label: 'console: cidrsubnet',
          command: `echo 'cidrsubnet("10.0.0.0/16", 8, 2)' | terraform console`,
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^"10\\.0\\.2\\.0/24"$', flags: 'm', describe: 'The result `"10.0.2.0/24"`', hint: 'Copy the command exactly, including both kinds of quotes. Another subnet means a different netnum or newbits was typed.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-cidr',
          pasteId: 'console-cidr',
          explain: '`cidrsubnet(prefix, newbits, netnum)` is the standard way to carve subnets out of a VPC range in a module, without hard-coding each one.',
        },
        {
          kind: 'instruction',
          body: 'The next command asks console for the network’s driver, in capital letters. It only evaluates the expression and prints the result; nothing is created or changed.\n\n- `data.docker_network.shared.driver` reads as `data.<type>.<name>.<attribute>`: the `driver` attribute of your data block. Terraform didn’t create this network. The data source read it, and your apply saved what it read in the state.\n- `upper(...)` is a built-in function that returns a string in capital letters. `outputs.tf` uses it in the same way for the `container_label` output.\n- `echo \'...\' |` prints the expression and pipes it into `terraform console`, so you don’t type it at the prompt. The single quotes make your shell pass the expression on exactly as written.',
        },
        {
          kind: 'paste',
          id: 'console-data',
          label: 'console: a function on the data source',
          command: `echo 'upper(data.docker_network.shared.driver)' | terraform console`,
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^"BRIDGE"$', flags: 'm', describe: 'The result `"BRIDGE"`', hint: 'Run it in the exercise folder after the apply, so console can read the data source from the state. `"bridge"` in lower case means `upper(...)` was left out.' },
          ],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder. Terraform doesn’t manage the network, so remove it yourself: `docker network rm shared-{{token}}`. Then check `docker ps -a` shows no `web-{{token}}` container.',
    },
    gcp: {
      prerequisites: [...GCP_PREREQS, 'The gcloud CLI, to create a network outside Terraform'],
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'providers.tf', content: gProvidersTf },
        { path: 'variables.tf', content: gVariablesTf },
        { path: 'terraform.tfvars', content: gTfvars },
        { path: 'main.tf', content: gMainTf },
        { path: 'outputs.tf', content: gOutputsTf },
      ],
      docs: [DOCS.dataSources, DOCS.googleNetworkData, DOCS.googleSubnetwork, DOCS.functions, DOCS.cidrsubnet, DOCS.cmdConsole],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E4.6`), put your project ID in `terraform.tfvars` and run `terraform init`. Then complete the TODO in `main.tf`: a `data "google_compute_network" "shared"` block that reads the network named `shared-{{token}}`. Don’t create the network yet.',
          docs: [DOCS.dataSources, DOCS.googleNetworkData],
        },
        {
          kind: 'predict',
          id: 'predict-missing',
          question: {
            kind: 'single',
            prompt: 'The network `shared-{{token}}` doesn’t exist yet. What does `terraform plan` do?',
            options: ['Plans to create the network', 'Fails, because a data source only reads an object that already exists', 'Plans the subnetwork and skips the network', 'Waits until the network appears'],
            answer: 1,
            explain: 'A data source reads; it never creates. If the object isn’t there, the read fails and so does the plan.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-missing',
          label: 'Plan before the network exists',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: projects/\\S+/global/networks/shared-{{token}} not found', describe: 'The error that `.../global/networks/shared-{{token}}` was not found', hint: 'Run the plan before creating the network, and read the name `shared-{{token}}` with this attempt’s token. If you already created it, delete it with `gcloud compute networks delete shared-{{token}}` and plan again. “Reference to undeclared resource” means the data block is missing or named differently.' },
            { kind: 'textMatches', regex: 'with data\\.google_compute_network\\.shared', describe: 'The error located `with data.google_compute_network.shared`', hint: 'Name the block `data "google_compute_network" "shared"`, as the subnetwork and outputs refer to it by that name.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-missing',
          pasteId: 'plan-missing',
          explain: 'Data sources are read during plan, so a missing object stops the plan early. Use them for things other teams or tools manage, such as a shared VPC or the latest image.',
        },
        {
          kind: 'instruction',
          body: 'Now create the network outside Terraform (it takes about half a minute), then run `terraform apply`.\n\n`gcloud` doesn’t read `terraform.tfvars`. If it has no project set, run `gcloud config set project YOUR_PROJECT_ID` first, with the ID you put in that file.\n\n```\ngcloud compute networks create shared-{{token}} --subnet-mode=custom\n```\n\nThe subnetwork’s range comes from a function: `cidrsubnet("10.0.0.0/16", 8, 2)`.',
        },
        {
          kind: 'paste',
          id: 'output-json',
          label: 'Outputs as JSON',
          command: 'terraform output -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'outputEquals', name: 'network_name', value: 'shared-{{token}}', hint: 'The output reads the name from the data source. Check the data block reads `shared-{{token}}` and that you applied after creating the network.' },
            { kind: 'outputEquals', name: 'subnet_range', value: '10.0.2.0/24', hint: 'The range comes from `cidrsubnet("10.0.0.0/16", 8, 2)` in main.tf as given. If the output is missing, apply first.' },
            { kind: 'outputEquals', name: 'subnet_label', value: 'web-{{token}}@US-CENTRAL1', hint: 'This output comes from outputs.tf as given. Don’t edit it; apply again with the starter files for this attempt.' },
          ],
        },
        {
          kind: 'instruction',
          body: '`terraform console` evaluates expressions against your configuration and state. You can pipe one expression into it, as the next commands do, or run it on its own and type at the prompt (exit with `exit` or Ctrl+D).',
          docs: [DOCS.cmdConsole, DOCS.functions],
        },
        {
          kind: 'predict',
          id: 'predict-cidr',
          question: {
            kind: 'single',
            prompt: 'What does `cidrsubnet("10.0.0.0/16", 8, 2)` return?',
            options: ['"10.0.2.0/24"', '"10.2.0.0/16"', '"10.0.0.2/24"', '"10.0.8.0/24"'],
            answer: 0,
            explain: 'Adding 8 bits to /16 makes /24 subnets, and netnum 2 picks the third one (counting from 0): 10.0.2.0/24.',
          },
        },
        {
          kind: 'paste',
          id: 'console-cidr',
          label: 'console: cidrsubnet',
          command: `echo 'cidrsubnet("10.0.0.0/16", 8, 2)' | terraform console`,
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^"10\\.0\\.2\\.0/24"$', flags: 'm', describe: 'The result `"10.0.2.0/24"`', hint: 'Copy the command exactly, including both kinds of quotes. Another subnet means a different netnum or newbits was typed.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-cidr',
          pasteId: 'console-cidr',
          explain: '`cidrsubnet(prefix, newbits, netnum)` is the standard way to carve subnets out of a VPC range in a module, without hard-coding each one. The subnetwork you created uses exactly this expression.',
        },
        {
          kind: 'instruction',
          body: 'The next command asks console for a new name made from the network’s name, with `shared` swapped for `web`. It only evaluates the expression and prints the result; nothing is renamed or changed.\n\n- `data.google_compute_network.shared.name` reads as `data.<type>.<name>.<attribute>`: the `name` attribute of your data block. Terraform didn’t create this network. The data source read it, and your apply saved what it read in the state.\n- `replace(string, "shared", "web")` is a built-in function that returns the string with every `shared` in it changed to `web`.\n- `echo \'...\' |` prints the expression and pipes it into `terraform console`, so you don’t type it at the prompt. The single quotes make your shell pass the expression on exactly as written, including its double quotes.',
        },
        {
          kind: 'paste',
          id: 'console-data',
          label: 'console: a function on the data source',
          command: `echo 'replace(data.google_compute_network.shared.name, "shared", "web")' | terraform console`,
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^"web-{{token}}"$', flags: 'm', describe: 'The result `"web-{{token}}"`', hint: 'Run it in the exercise folder after the apply, so console can read the data source from the state. `"shared-{{token}}"` means `replace(...)` was left out.' },
          ],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder. Terraform doesn’t manage the network, so delete it yourself: `gcloud compute networks delete shared-{{token}}`. Then check `gcloud compute networks list` shows no `shared-{{token}}`.',
    },
  },
  conceptQuestions: [
    {
      kind: 'truefalse',
      prompt: '`terraform destroy` deletes objects that the configuration reads with data sources.',
      answer: false,
      explain: 'Data sources are read-only. Destroy removes only managed resources; the shared network survived, and you had to delete it yourself.',
    },
    {
      kind: 'single',
      prompt: 'How do you refer to the `id` attribute of `data "aws_ami" "ubuntu"`?',
      options: ['aws_ami.ubuntu.id', 'data.aws_ami.ubuntu.id', 'data.ubuntu.id', 'var.aws_ami.ubuntu.id'],
      answer: 1,
      explain: 'Data sources are prefixed with `data.`: `data.<type>.<name>.<attribute>`. Without the prefix it would be a managed resource.',
    },
    {
      kind: 'single',
      prompt: 'Which statement about Terraform functions is true?',
      options: [
        'You can define your own functions in HCL',
        'Only built-in functions can be called directly; providers may also offer provider-defined functions',
        'Functions run on the provider’s API',
        'Functions can only be used in outputs',
      ],
      answer: 1,
      explain: 'HCL has no user-defined functions. You use built-ins such as `format` and `cidrsubnet`, and since Terraform 1.8 providers can ship functions called as `provider::<name>::<function>`.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 2 },
};
