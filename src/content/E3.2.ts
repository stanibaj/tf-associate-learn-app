import type { Exercise } from './types';
import { DOCS } from './docs';
import terraformTf from '../../starter/E3.2/docker/terraform.tf?raw';
import mainTf from '../../starter/E3.2/docker/main.tf?raw';
import gTerraformTf from '../../starter/E3.2/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E3.2/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E3.2/gcp/variables.tf?raw';
import gTfvars from '../../starter/E3.2/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E3.2/gcp/main.tf?raw';
import { GCP_PREREQS } from './gcp';

export const E3_2: Exercise = {
  id: 'E3.2',
  objective: 3,
  title: 'Saved plans',
  summary: 'Save a plan, change the config, and see that apply runs exactly what was planned.',
  minutes: 15,
  concepts: ['terraform plan -out', 'saved plan', 'terraform apply <planfile>', 'stale plan', 'forces replacement'],
  variants: {
    docker: {
      vm: { previewPorts: [] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.planOut, DOCS.applySaved, DOCS.dockerContainer],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E3.2`), run `terraform init`. The starter creates an nginx image and a container `web-{{token}}` with `hostname = "blue"`.',
        },
        {
          kind: 'paste',
          id: 'plan-saved',
          label: 'Plan saved to a file',
          command: 'terraform plan -out=tfplan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 2, change: 0, destroy: 0, hint: 'Nothing exists yet, so the plan should create the image and the container. Other numbers usually mean the folder has state from an earlier run, or main.tf was edited: start from fresh starter files.' },
            { kind: 'textMatches', regex: '^Saved the plan to: tfplan$', flags: 'm', describe: 'The line `Saved the plan to: tfplan`', hint: 'Add `-out=tfplan` to the plan command, exactly as shown. Without it, the plan is only printed, not saved.' },
            { kind: 'textMatches', regex: 'hostname\\s+= "blue"', describe: 'The container’s `hostname = "blue"` in the plan', hint: 'Save the plan before you edit main.tf. The plan must still say `hostname = "blue"`.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Now edit `main.tf`: change `hostname = "blue"` to `hostname = "green"` and save the file. Don’t run plan again.',
        },
        {
          kind: 'predict',
          id: 'predict-applied',
          question: {
            kind: 'single',
            prompt: 'You run `terraform apply tfplan`. Which hostname does the container get?',
            options: ['"green", because apply reads the current main.tf', '"blue", because a saved plan applies exactly what was planned', 'Terraform refuses because main.tf changed', 'It asks you which one to use'],
            answer: 1,
            explain: 'A saved plan is a frozen set of actions. Applying it never re-reads your edits; it does exactly what the plan file says.',
          },
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply tfplan`. Notice that it doesn’t ask “Do you want to perform these actions?”: applying a saved plan counts as the approval.',
          docs: [DOCS.applySaved],
        },
        {
          kind: 'paste',
          id: 'show',
          label: 'State as JSON',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'resourceExists', address: 'docker_container.web', hint: 'Did `terraform apply tfplan` finish with “Apply complete!”? `terraform show -json` lists only what is in the state.' },
            { kind: 'attrEquals', address: 'docker_container.web', path: 'name', value: 'web-{{token}}', hint: 'The container name must carry this attempt’s token. Use the starter downloaded for this attempt, run `terraform plan -out=tfplan` again, then apply it.' },
            { kind: 'attrEquals', address: 'docker_container.web', path: 'hostname', value: 'blue', hint: 'The hostname should be the planned value. Did you run `terraform apply -auto-approve` or plain `terraform apply`? Those plan again from the edited file. To retry: `terraform destroy`, set `blue` back, save a new plan, edit to `green`, and apply the plan file.' },
            { kind: 'tokenPresent' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-applied',
          pasteId: 'show',
          explain: 'The state says `hostname = "blue"`. The edit to `green` was ignored because the plan file was made before it. That is the point of saved plans: review a plan, then apply exactly that, for example in a CI pipeline.',
        },
        {
          kind: 'predict',
          id: 'predict-after',
          question: {
            kind: 'planCounts',
            prompt: 'main.tf still says `"green"`. What will a new `terraform plan` report?',
            expected: { add: 1, change: 0, destroy: 1 },
            explain: 'Docker can’t change a running container’s hostname, so the provider marks it “forces replacement”: one destroy and one create.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-after',
          label: 'Plan after the saved apply',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 1, hint: '“No changes” means the container already has `green`: you probably applied the edited config instead of the plan file. Check that main.tf says `green` and that the state still says `blue`.' },
            { kind: 'textMatches', regex: '# docker_container\\.web must be replaced', describe: 'A line saying `docker_container.web` must be replaced', hint: 'The container should be replaced because of the hostname change. Check that main.tf says `hostname = "green"`.' },
            { kind: 'textMatches', regex: '"blue" -> "green" # forces replacement', describe: 'The change `"blue" -> "green" # forces replacement`', hint: 'The plan should show the hostname going from blue to green. If it shows something else, check the state with `terraform show`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-after',
          pasteId: 'plan-after',
          explain: 'Now plan compares the edited configuration with the state, finds the hostname difference, and plans a replacement. `# forces replacement` marks the attribute that caused it.',
        },
        {
          kind: 'instruction',
          body: 'One more test: run `terraform apply tfplan` again, with the same old plan file.',
        },
        {
          kind: 'paste',
          id: 'apply-stale',
          label: 'Applying the old plan again',
          command: 'terraform apply -no-color tfplan',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Saved plan is stale', describe: 'The error `Saved plan is stale`', hint: 'Apply the same `tfplan` file you already applied once. If you saved a new plan with `-out=tfplan` in between, the file is fresh: this step needs the old one, so save a plan, apply it, then apply it a second time.' },
          ],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `docker ps -a` shows no `web-{{token}}` container. Delete `tfplan` too: plan files can contain sensitive values.',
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
      docs: [DOCS.planOut, DOCS.applySaved, DOCS.googleBucket],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E3.2`), put your project ID in `terraform.tfvars` and run `terraform init`. The starter creates a bucket `web-{{token}}` with the label `color = "blue"`.',
        },
        {
          kind: 'paste',
          id: 'plan-saved',
          label: 'Plan saved to a file',
          command: 'terraform plan -out=tfplan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 0, hint: 'Nothing exists yet, so the plan should create just the bucket. Other numbers usually mean the folder has state from an earlier run, or main.tf was edited: start from fresh starter files.' },
            { kind: 'textMatches', regex: '^Saved the plan to: tfplan$', flags: 'm', describe: 'The line `Saved the plan to: tfplan`', hint: 'Add `-out=tfplan` to the plan command, exactly as shown. Without it, the plan is only printed, not saved.' },
            { kind: 'textMatches', regex: '"color"\\s+= "blue"', describe: 'The label `color = "blue"` in the plan', hint: 'Save the plan before you edit main.tf. The plan must still say `color = "blue"`.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Now edit `main.tf`: change the label to `color = "green"` and save the file. Don’t run plan again.',
        },
        {
          kind: 'predict',
          id: 'predict-applied',
          question: {
            kind: 'single',
            prompt: 'You run `terraform apply tfplan`. Which `color` label does the bucket get?',
            options: ['"green", because apply reads the current main.tf', '"blue", because a saved plan applies exactly what was planned', 'Terraform refuses because main.tf changed', 'It asks you which one to use'],
            answer: 1,
            explain: 'A saved plan is a frozen set of actions. Applying it never re-reads your edits; it does exactly what the plan file says.',
          },
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply tfplan`. Notice that it doesn’t ask “Do you want to perform these actions?”: applying a saved plan counts as the approval.',
          docs: [DOCS.applySaved],
        },
        {
          kind: 'paste',
          id: 'show',
          label: 'State as JSON',
          command: 'terraform show -json',
          format: 'json',
          checks: [
            { kind: 'jsonValid' },
            { kind: 'resourceExists', address: 'google_storage_bucket.web', hint: 'Did `terraform apply tfplan` finish with “Apply complete!”? `terraform show -json` lists only what is in the state.' },
            { kind: 'attrEquals', address: 'google_storage_bucket.web', path: 'name', value: 'web-{{token}}', hint: 'The bucket name must carry this attempt’s token. Use the starter downloaded for this attempt, run `terraform plan -out=tfplan` again, then apply it.' },
            { kind: 'attrEquals', address: 'google_storage_bucket.web', path: 'labels.color', value: 'blue', hint: 'The label should be the planned value. Did you run `terraform apply -auto-approve` or plain `terraform apply`? Those plan again from the edited file. To retry: `terraform destroy`, set `blue` back, save a new plan, edit to `green`, and apply the plan file.' },
            { kind: 'tokenPresent' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-applied',
          pasteId: 'show',
          explain: 'The state says `color = "blue"`. The edit to `green` was ignored because the plan file was made before it. That is the point of saved plans: review a plan, then apply exactly that, for example in a CI pipeline.',
        },
        {
          kind: 'predict',
          id: 'predict-after',
          question: {
            kind: 'planCounts',
            prompt: 'main.tf still says `"green"`. What will a new `terraform plan` report?',
            expected: { add: 0, change: 1, destroy: 0 },
            explain: 'Bucket labels can be changed on the existing bucket, so the provider plans an in-place update: one change, nothing destroyed.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-after',
          label: 'Plan after the saved apply',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 0, change: 1, destroy: 0, hint: '“No changes” means the bucket already has `green`: you probably applied the edited config instead of the plan file. Check that main.tf says `green` and that the state still says `blue`.' },
            { kind: 'textMatches', regex: '# google_storage_bucket\\.web will be updated in-place', describe: 'A line saying `google_storage_bucket.web` will be updated in-place', hint: 'The bucket should be updated because of the label change. Check that main.tf says `color = "green"`.' },
            { kind: 'textMatches', regex: '"color"\\s+= "blue" -> "green"', describe: 'The change `"color" = "blue" -> "green"`', hint: 'The plan should show the label going from blue to green. If it shows something else, check the state with `terraform show`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-after',
          pasteId: 'plan-after',
          explain: 'Now plan compares the edited configuration with the state, finds the label difference, and plans an in-place update (`~`). An attribute the API can’t change in place, such as `location`, would show `# forces replacement` instead.',
        },
        {
          kind: 'instruction',
          body: 'One more test: run `terraform apply tfplan` again, with the same old plan file.',
        },
        {
          kind: 'paste',
          id: 'apply-stale',
          label: 'Applying the old plan again',
          command: 'terraform apply -no-color tfplan',
          format: 'text',
          checks: [
            { kind: 'textMatches', regex: 'Error: Saved plan is stale', describe: 'The error `Saved plan is stale`', hint: 'Apply the same `tfplan` file you already applied once. If you saved a new plan with `-out=tfplan` in between, the file is fresh: this step needs the old one, so save a plan, apply it, then apply it a second time.' },
          ],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `gcloud storage ls` shows no `web-{{token}}` bucket. Delete `tfplan` too: plan files can contain sensitive values.',
    },
  },
  conceptQuestions: [
    {
      kind: 'truefalse',
      prompt: '`terraform apply tfplan` asks for confirmation before it changes anything.',
      answer: false,
      explain: 'Applying a saved plan file skips the prompt: creating and reviewing the plan was the approval. Plain `terraform apply` plans again and asks.',
    },
    {
      kind: 'single',
      prompt: 'Why did the second `terraform apply tfplan` fail?',
      options: ['Plan files expire after an hour', 'The state changed after the plan was created, so the plan may no longer be valid', 'main.tf was edited', 'Plan files can only be read once and are then deleted'],
      answer: 1,
      explain: 'A plan records the state it was made against. Once any operation changes that state, Terraform refuses the old plan as stale.',
    },
    {
      kind: 'single',
      prompt: 'A CI pipeline runs `terraform plan -out=tfplan`, a reviewer approves the output, and a later job applies. What should the later job run?',
      options: ['terraform apply -auto-approve', 'terraform apply tfplan', 'terraform plan again, then apply', 'terraform refresh'],
      answer: 1,
      explain: 'Applying the reviewed plan file guarantees that what was approved is what runs, even if the code or remote objects changed in between.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 2 },
};
