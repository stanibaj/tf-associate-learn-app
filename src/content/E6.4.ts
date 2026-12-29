import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E6.4/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E6.4/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E6.4/gcp/variables.tf?raw';
import gTfvars from '../../starter/E6.4/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E6.4/gcp/main.tf?raw';
import terraformTf from '../../starter/E6.4/docker/terraform.tf?raw';
import mainTf from '../../starter/E6.4/docker/main.tf?raw';

export const E6_4: Exercise = {
  id: 'E6.4',
  objective: 6,
  title: 'Remote backend and locking',
  summary: 'Move local state into a Postgres backend, find it in the database, and run into a state lock.',
  minutes: 30,
  concepts: ['backend block', 'pg backend', 'terraform init -migrate-state', 'state locking', 'terraform force-unlock'],
  variants: {
    docker: {
      noVm: 'it needs two terminals and a Postgres image that isn’t in the browser VM.',
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)', 'Port 15432 free on this machine', 'Two terminal windows for the locking step'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.backends, DOCS.backendPg, DOCS.stateLocking, DOCS.cmdForceUnlock, DOCS.cmdInit],
      steps: [
        {
          kind: 'instruction',
          body: 'Start a Postgres server in Docker to hold the state. Practice credentials only:\n\n```\ndocker run -d --name pg-{{token}} -e POSTGRES_PASSWORD=practice-only -e POSTGRES_DB=terraform -p 15432:5432 postgres:17-alpine\n```\n\nThen, in the exercise folder you made in Set up (`tf-practice/E6.4`), run `terraform init` and `terraform apply`. The state is local for now: a `terraform.tfstate` file in the folder.',
        },
        {
          kind: 'instruction',
          body: 'Complete the TODO in `terraform.tf`: add a `backend "pg"` block inside the `terraform` block, with the `conn_str` from the comment.',
          docs: [DOCS.backendPg],
        },
        {
          kind: 'predict',
          id: 'predict-migrate',
          question: {
            kind: 'single',
            prompt: 'You run `terraform init -migrate-state`. What happens to the existing local state?',
            options: [
              'It’s deleted, and Postgres starts empty',
              'Terraform asks whether to copy it to the new backend',
              'Terraform keeps using the local file until you delete it',
              'init fails, because a backend can only be set before the first apply',
            ],
            answer: 1,
            explain: 'Init detects that the backend changed and that state exists, and offers to copy it. Answering `yes` migrates it.',
          },
        },
        {
          kind: 'paste',
          id: 'init-migrate',
          label: 'Init with state migration',
          command: 'terraform init -migrate-state -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Do you want to copy existing state to the new backend\\?', describe: 'The question `Do you want to copy existing state to the new backend?`', hint: 'The question appears only when local state exists. Run `terraform apply` before adding the backend. If you see “Backend initialization required”, you ran another command: run `terraform init -migrate-state`.' },
            { kind: 'textMatches', regex: 'Successfully configured the backend "pg"!', describe: 'The line `Successfully configured the backend "pg"!`', hint: 'Answer `yes` at the prompt. A connection error means Postgres isn’t reachable: check `docker ps` shows `pg-{{token}}` and that port 15432 is published.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-migrate',
          pasteId: 'init-migrate',
          explain: 'Every backend change goes through init. After the copy, the local `terraform.tfstate` is left empty (0 bytes) and the old content is in `terraform.tfstate.backup`. Delete both once you trust the remote state: they may contain secrets.',
        },
        {
          kind: 'paste',
          id: 'psql',
          label: 'The state in Postgres',
          command: 'docker exec pg-{{token}} psql -U postgres -d terraform -c "select name from terraform_remote_state.states"',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^\\s*default\\s*$', flags: 'm', describe: 'A row named `default`', hint: '“relation does not exist” means nothing was migrated yet: run `terraform init -migrate-state` and answer `yes`. The pg backend creates the `terraform_remote_state` schema on first use.' },
            { kind: 'textMatches', regex: '\\(1 row\\)', describe: 'Exactly one row', hint: 'There should be one state, for the default workspace. More rows mean other workspaces exist in this database.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'The pg backend stores one row per workspace; `default` is this one. It also locks the state while a command runs, so two people can’t write it at once.\n\nSee that for yourself. In **terminal 1**, in the exercise folder, run `terraform console` and leave it open: console holds the state lock. In **terminal 2**, in the same folder, run the plan below.',
          docs: [DOCS.stateLocking],
        },
        {
          kind: 'predict',
          id: 'predict-lock',
          question: {
            kind: 'single',
            prompt: 'What does the plan in terminal 2 do while console holds the lock?',
            options: ['Waits until the lock is released', 'Fails at once with a lock error', 'Runs, because plan never writes state', 'Breaks the lock and continues'],
            answer: 1,
            explain: 'By default Terraform tries once and fails. `-lock-timeout=60s` would make it wait. Plan takes the lock too, because it refreshes from the state.',
          },
        },
        {
          kind: 'paste',
          id: 'lock',
          label: 'Plan while the state is locked',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Error acquiring the state lock', describe: 'The error `Error acquiring the state lock`', hint: 'Keep `terraform console` open in the other terminal, in the same folder, while you run the plan. If the plan worked, nothing held the lock.' },
            { kind: 'textMatches', regex: 'Workspace is already locked: default', describe: 'The message `Workspace is already locked: default`', hint: 'This message comes from the pg backend. If the error looks different, check the backend is configured: `terraform init` should report “pg”.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-lock',
          pasteId: 'lock',
          explain: 'The error shows the lock’s ID, operation, user and time. If a crashed run leaves a lock behind, `terraform force-unlock <ID>` removes it. Use it only when you’re sure no one else is running.',
        },
        {
          kind: 'instruction',
          body: 'Type `exit` in terminal 1 to close console. The lock is released, and the same plan in terminal 2 now reports “No changes.”',
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder while Postgres is still running, since the state is there. Then remove the database container: `docker rm -f pg-{{token}}`. Check `docker ps -a` shows no `web-{{token}}` or `pg-{{token}}` container.',
    },
    gcp: {
      prerequisites: [...GCP_PREREQS, 'The gcloud CLI, to create the state bucket', 'Two terminals, for the locking step'],
      starterFiles: [
        { path: 'terraform.tf', content: gTerraformTf },
        { path: 'providers.tf', content: gProvidersTf },
        { path: 'variables.tf', content: gVariablesTf },
        { path: 'terraform.tfvars', content: gTfvars },
        { path: 'main.tf', content: gMainTf },
      ],
      docs: [DOCS.backends, DOCS.backendGcs, DOCS.stateLocking, DOCS.cmdForceUnlock, DOCS.cmdInit],
      steps: [
        {
          kind: 'instruction',
          body: 'Create a bucket to hold the state, outside Terraform, and turn on versioning so every state version can be recovered:\n\n```\ngcloud storage buckets create gs://tfstate-{{token}} --location=US-CENTRAL1 --uniform-bucket-level-access\ngcloud storage buckets update gs://tfstate-{{token}} --versioning\n```\n\nThen, in the exercise folder you made in Set up (`tf-practice/E6.4`), put your project ID in `terraform.tfvars` and run `terraform init` and `terraform apply`. The state is local for now: a `terraform.tfstate` file in the folder.',
        },
        {
          kind: 'instruction',
          body: 'Complete the TODO in `terraform.tf`: add a `backend "gcs"` block inside the `terraform` block, with the `bucket` and `prefix` from the comment.',
          docs: [DOCS.backendGcs],
        },
        {
          kind: 'predict',
          id: 'predict-migrate',
          question: {
            kind: 'single',
            prompt: 'You run `terraform init -migrate-state`. What happens to the existing local state?',
            options: [
              'It’s deleted, and the bucket starts empty',
              'Terraform asks whether to copy it to the new backend',
              'Terraform keeps using the local file until you delete it',
              'init fails, because a backend can only be set before the first apply',
            ],
            answer: 1,
            explain: 'Init detects that the backend changed and that state exists, and offers to copy it. Answering `yes` migrates it.',
          },
        },
        {
          kind: 'paste',
          id: 'init-migrate',
          label: 'Init with state migration',
          command: 'terraform init -migrate-state -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Do you want to copy existing state to the new backend\\?', describe: 'The question `Do you want to copy existing state to the new backend?`', hint: 'The question appears only when local state exists. Run `terraform apply` before adding the backend. If you see “Backend initialization required”, you ran another command: run `terraform init -migrate-state`.' },
            { kind: 'textMatches', regex: 'Successfully configured the backend "gcs"!', describe: 'The line `Successfully configured the backend "gcs"!`', hint: 'Answer `yes` at the prompt. A “bucket doesn’t exist” error means the state bucket is missing or misspelled: it must be `tfstate-{{token}}`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-migrate',
          pasteId: 'init-migrate',
          explain: 'Every backend change goes through init. After the copy, the local `terraform.tfstate` is left empty (0 bytes) and the old content is in `terraform.tfstate.backup`. Delete both once you trust the remote state: they may contain secrets.',
        },
        {
          kind: 'paste',
          id: 'state-object',
          label: 'The state in the bucket',
          command: 'gcloud storage ls gs://tfstate-{{token}}/e6-4/',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: '^gs://tfstate-{{token}}/e6-4/default\\.tfstate$', flags: 'm', describe: 'The object `gs://tfstate-{{token}}/e6-4/default.tfstate`', hint: '“matched no objects” means nothing was migrated yet, or the prefix differs: run `terraform init -migrate-state`, answer `yes`, and check `prefix = "e6-4"`.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'The gcs backend stores one object per workspace under the prefix; `default.tfstate` is this one. It also locks the state while a command runs, with a `.tflock` object next to it, so two people can’t write it at once.\n\nSee that for yourself. In **terminal 1**, in the exercise folder, run `terraform console` and leave it open: console holds the state lock. In **terminal 2**, in the same folder, run the plan below.',
          docs: [DOCS.stateLocking],
        },
        {
          kind: 'predict',
          id: 'predict-lock',
          question: {
            kind: 'single',
            prompt: 'What does the plan in terminal 2 do while console holds the lock?',
            options: ['Waits until the lock is released', 'Fails at once with a lock error', 'Runs, because plan never writes state', 'Breaks the lock and continues'],
            answer: 1,
            explain: 'By default Terraform tries once and fails. `-lock-timeout=60s` would make it wait. Plan takes the lock too, because it refreshes from the state.',
          },
        },
        {
          kind: 'paste',
          id: 'lock',
          label: 'Plan while the state is locked',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Error acquiring the state lock', describe: 'The error `Error acquiring the state lock`', hint: 'Keep `terraform console` open in the other terminal, in the same folder, while you run the plan. If the plan worked, nothing held the lock.' },
            { kind: 'textMatches', regex: 'gs://tfstate-{{token}}/e6-4/default\\.tflock', describe: 'The lock object `gs://tfstate-{{token}}/e6-4/default.tflock`', hint: 'The lock lives next to the state in the bucket. If the error names another path, check the backend block’s `bucket` and `prefix`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-lock',
          pasteId: 'lock',
          explain: 'Terraform tried to create the lock object only if it didn’t exist yet, and Cloud Storage refused with error 412 because console’s lock was there. The error shows the lock’s ID, user and time. If a crashed run leaves a lock behind, `terraform force-unlock <ID>` removes it. Use it only when you’re sure no one else is running.',
        },
        {
          kind: 'instruction',
          body: 'Type `exit` in terminal 1 to close console. The lock is released, and the same plan in terminal 2 now reports “No changes.”',
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder while the state bucket still exists, since the state is there. Then delete the state bucket: `gcloud storage rm -r gs://tfstate-{{token}}`. Check `gcloud storage ls` shows no `web-{{token}}` or `tfstate-{{token}}` bucket.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'Which command do you run after adding or changing a backend block?',
      options: ['terraform apply', 'terraform init', 'terraform state push', 'terraform refresh'],
      answer: 1,
      explain: 'Backends are set up by init. Other commands refuse to run with “Backend initialization required” until you do.',
    },
    {
      kind: 'truefalse',
      prompt: 'A backend block can use variables, for example `conn_str = var.conn_str`.',
      answer: false,
      explain: 'Backend blocks can’t refer to variables, locals or data sources. Pass values with `-backend-config` or environment variables such as `PG_CONN_STR`.',
    },
    {
      kind: 'single',
      prompt: 'A run crashed and left the state locked. What do you use?',
      options: ['terraform force-unlock <lock ID>', 'terraform init -reconfigure', 'Delete the state', 'terraform apply -lock=false every time from now on'],
      answer: 0,
      explain: '`force-unlock` removes a stale lock by its ID, which the error message shows. Check first that no run is still active.',
    },
    {
      kind: 'multi',
      prompt: 'Which are reasons to use a remote backend? Select all that apply.',
      options: ['A team shares one state', 'State locking prevents concurrent writes', 'The state is no longer needed', 'The state can be encrypted and access-controlled'],
      answers: [0, 1, 3],
      explain: 'Remote state is shared, lockable and protectable. Terraform still needs it on every run.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
