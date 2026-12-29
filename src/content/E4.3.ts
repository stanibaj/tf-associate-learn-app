import type { Exercise } from './types';
import { DOCS } from './docs';
import { GCP_PREREQS } from './gcp';
import gTerraformTf from '../../starter/E4.3/gcp/terraform.tf?raw';
import gProvidersTf from '../../starter/E4.3/gcp/providers.tf?raw';
import gVariablesTf from '../../starter/E4.3/gcp/variables.tf?raw';
import gTfvars from '../../starter/E4.3/gcp/terraform.tfvars?raw';
import gMainTf from '../../starter/E4.3/gcp/main.tf?raw';
import terraformTf from '../../starter/E4.3/docker/terraform.tf?raw';
import variablesTf from '../../starter/E4.3/docker/variables.tf?raw';
import tfvars from '../../starter/E4.3/docker/terraform.tfvars?raw';
import mainTf from '../../starter/E4.3/docker/main.tf?raw';

export const E4_3: Exercise = {
  id: 'E4.3',
  objective: 4,
  title: 'count vs for_each',
  summary: 'Create three containers or buckets each way, remove the middle one, and see why for_each is safer.',
  minutes: 20,
  concepts: ['count', 'count.index', 'for_each', 'each.key', 'toset', 'resource instance addresses'],
  variants: {
    docker: {
      vm: { previewPorts: [] },
      prerequisites: ['Docker running (`docker ps` works without sudo)', 'Terraform 1.12 (`terraform version`)'],
      starterFiles: [
        { path: 'terraform.tf', content: terraformTf },
        { path: 'variables.tf', content: variablesTf },
        { path: 'terraform.tfvars', content: tfvars },
        { path: 'main.tf', content: mainTf },
      ],
      docs: [DOCS.count, DOCS.forEach, DOCS.toset, DOCS.cmdStateList, DOCS.dockerContainer],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E4.3`), complete the TODO in `main.tf`: a `docker_container.by_key` resource that uses `for_each` over `var.each_names`. Then run `terraform init` and `terraform apply`. Both lists in `terraform.tfvars` start as `["a", "b", "c"]`.',
          docs: [DOCS.forEach, DOCS.toset],
        },
        {
          kind: 'paste',
          id: 'state-list',
          label: 'State list after the first apply',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceExists', address: 'docker_container.by_count[1]', hint: 'Run `terraform apply` first and check it finished with “Apply complete!”.' },
            { kind: 'resourceExists', address: 'docker_container.by_key["b"]', hint: 'There’s no `by_key["b"]`. Check the resource is named `by_key` and uses `for_each = toset(var.each_names)`, then apply again.' },
            { kind: 'resourceCount', type: 'docker_container', count: 6, hint: 'There should be six containers: three from count and three from for_each. Check both lists in `terraform.tfvars` still have three names.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Instances made with `count` are addressed by position (`[0]`, `[1]`, `[2]`); instances made with `for_each` are addressed by key (`["a"]`, `["b"]`, `["c"]`).\n\nNow remove the middle name from the **count** list only. In `terraform.tfvars`, set `count_names = ["a", "c"]` and leave `each_names` as it is.',
        },
        {
          kind: 'predict',
          id: 'predict-count',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan` report?',
            expected: { add: 1, change: 0, destroy: 2 },
            explain: 'Index 1 now means "c" instead of "b", so `by_count[1]` is replaced (1 add, 1 destroy). Index 2 no longer exists, so `by_count[2]` is destroyed: 1 to add, 2 to destroy.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-count',
          label: 'Plan after removing "b" from count_names',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 2, hint: 'Edit only `count_names`, to `["a", "c"]`, and leave `each_names` with three names. “No changes” means the file wasn’t saved, or you already applied.' },
            { kind: 'textMatches', regex: '# docker_container\\.by_count\\[1\\] must be replaced', describe: 'A line saying `docker_container.by_count[1]` must be replaced', hint: 'Index 1 should be replaced because its name changes from "b" to "c". Check you removed the middle name, not the last one.' },
            { kind: 'textMatches', regex: 'index \\[2\\] is out of range for count', describe: 'The reason `index [2] is out of range for count`', hint: 'With two names, index 2 should be destroyed. Check the list has exactly two names.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-count',
          pasteId: 'plan-count',
          explain: 'Removing one element from the middle shifted every later element down one index. Terraform matches instances by index, so it sees `[1]` change name (replace) and `[2]` disappear (destroy). Container "c" is destroyed and recreated even though nothing about it changed.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` to accept that. Then remove the middle name from the **for_each** list: set `each_names = ["a", "c"]`.',
        },
        {
          kind: 'predict',
          id: 'predict-each',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan` report now?',
            expected: { add: 0, change: 0, destroy: 1 },
            explain: 'Instances are keyed by name, so only `by_key["b"]` disappears. "a" and "c" keep their addresses: 1 to destroy, nothing else.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-each',
          label: 'Plan after removing "b" from each_names',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 0, change: 0, destroy: 1, hint: 'Apply the count change first, so this plan shows only the for_each change. Then set `each_names = ["a", "c"]`.' },
            { kind: 'textMatches', regex: '# docker_container\\.by_key\\["b"\\] will be destroyed', describe: 'A line saying `docker_container.by_key["b"]` will be destroyed', hint: 'Only the "b" instance should go. Check that you removed "b" from `each_names`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-each',
          pasteId: 'plan-each',
          explain: 'The reason line says `key ["b"] is not in for_each map`. With for_each, adding or removing one element affects only that element. Use count for identical copies, or to turn one resource on and off (`count = var.enabled ? 1 : 0`); use for_each when instances have identities.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply`, then list the state again.',
        },
        {
          kind: 'paste',
          id: 'state-list-after',
          label: 'State list after both removals',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceAbsent', address: 'docker_container.by_count[2]', hint: '`by_count[2]` is still in the state. Did you apply after setting `count_names = ["a", "c"]`?' },
            { kind: 'resourceAbsent', address: 'docker_container.by_key["b"]', hint: '`by_key["b"]` is still in the state. Did you apply after setting `each_names = ["a", "c"]`?' },
            { kind: 'resourceExists', address: 'docker_container.by_key["c"]', hint: '`by_key["c"]` should stay. Check `each_names` still contains "c".' },
            { kind: 'resourceCount', type: 'docker_container', count: 4, hint: 'Two containers from each resource should remain.' },
          ],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `docker ps -a` shows no `count-{{token}}` or `each-{{token}}` containers.',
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
      docs: [DOCS.count, DOCS.forEach, DOCS.toset, DOCS.cmdStateList, DOCS.googleBucket],
      steps: [
        {
          kind: 'instruction',
          body: 'In the exercise folder you made in Set up (`tf-practice/E4.3`), put your project ID in `terraform.tfvars` and complete the TODO in `main.tf`: a `google_storage_bucket.by_key` resource that uses `for_each` over `var.each_names`. Then run `terraform init` and `terraform apply`. Both lists in `terraform.tfvars` start as `["a", "b", "c"]`.',
          docs: [DOCS.forEach, DOCS.toset],
        },
        {
          kind: 'paste',
          id: 'state-list',
          label: 'State list after the first apply',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceExists', address: 'google_storage_bucket.by_count[1]', hint: 'Run `terraform apply` first and check it finished with “Apply complete!”.' },
            { kind: 'resourceExists', address: 'google_storage_bucket.by_key["b"]', hint: 'There’s no `by_key["b"]`. Check the resource is named `by_key` and uses `for_each = toset(var.each_names)`, then apply again.' },
            { kind: 'resourceCount', type: 'google_storage_bucket', count: 6, hint: 'There should be six buckets: three from count and three from for_each. Check both lists in `terraform.tfvars` still have three names.' },
          ],
        },
        {
          kind: 'instruction',
          body: 'Instances made with `count` are addressed by position (`[0]`, `[1]`, `[2]`); instances made with `for_each` are addressed by key (`["a"]`, `["b"]`, `["c"]`).\n\nNow remove the middle name from the **count** list only. In `terraform.tfvars`, set `count_names = ["a", "c"]` and leave `each_names` as it is.',
        },
        {
          kind: 'predict',
          id: 'predict-count',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan` report?',
            expected: { add: 1, change: 0, destroy: 2 },
            explain: 'Index 1 now means "c" instead of "b", so `by_count[1]` is replaced (1 add, 1 destroy). Index 2 no longer exists, so `by_count[2]` is destroyed: 1 to add, 2 to destroy.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-count',
          label: 'Plan after removing "b" from count_names',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 1, change: 0, destroy: 2, hint: 'Edit only `count_names`, to `["a", "c"]`, and leave `each_names` with three names. “No changes” means the file wasn’t saved, or you already applied.' },
            { kind: 'textMatches', regex: '# google_storage_bucket\\.by_count\\[1\\] must be replaced', describe: 'A line saying `google_storage_bucket.by_count[1]` must be replaced', hint: 'Index 1 should be replaced because its name changes from "b" to "c". Check you removed the middle name, not the last one.' },
            { kind: 'textMatches', regex: 'index \\[2\\] is out of range for count', describe: 'The reason `index [2] is out of range for count`', hint: 'With two names, index 2 should be destroyed. Check the list has exactly two names.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-count',
          pasteId: 'plan-count',
          explain: 'Removing one element from the middle shifted every later element down one index. Terraform matches instances by index, so it sees `[1]` change name (replace) and `[2]` disappear (destroy). Bucket "c" is destroyed and recreated even though nothing about it changed, and with real data in it, that data would be gone.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply` to accept that. Then remove the middle name from the **for_each** list: set `each_names = ["a", "c"]`.',
        },
        {
          kind: 'predict',
          id: 'predict-each',
          question: {
            kind: 'planCounts',
            prompt: 'What will `terraform plan` report now?',
            expected: { add: 0, change: 0, destroy: 1 },
            explain: 'Instances are keyed by name, so only `by_key["b"]` disappears. "a" and "c" keep their addresses: 1 to destroy, nothing else.',
          },
        },
        {
          kind: 'paste',
          id: 'plan-each',
          label: 'Plan after removing "b" from each_names',
          command: 'terraform plan -no-color',
          format: 'text',
          checks: [
            { kind: 'planSummary', add: 0, change: 0, destroy: 1, hint: 'Apply the count change first, so this plan shows only the for_each change. Then set `each_names = ["a", "c"]`.' },
            { kind: 'textMatches', regex: '# google_storage_bucket\\.by_key\\["b"\\] will be destroyed', describe: 'A line saying `google_storage_bucket.by_key["b"]` will be destroyed', hint: 'Only the "b" instance should go. Check that you removed "b" from `each_names`.' },
          ],
        },
        {
          kind: 'compare',
          predictId: 'predict-each',
          pasteId: 'plan-each',
          explain: 'The reason line says `key ["b"] is not in for_each map`. With for_each, adding or removing one element affects only that element. Use count for identical copies, or to turn one resource on and off (`count = var.enabled ? 1 : 0`); use for_each when instances have identities.',
        },
        {
          kind: 'instruction',
          body: 'Run `terraform apply`, then list the state again.',
        },
        {
          kind: 'paste',
          id: 'state-list-after',
          label: 'State list after both removals',
          command: 'terraform state list',
          format: 'text',
          checks: [
            { kind: 'resourceAbsent', address: 'google_storage_bucket.by_count[2]', hint: '`by_count[2]` is still in the state. Did you apply after setting `count_names = ["a", "c"]`?' },
            { kind: 'resourceAbsent', address: 'google_storage_bucket.by_key["b"]', hint: '`by_key["b"]` is still in the state. Did you apply after setting `each_names = ["a", "c"]`?' },
            { kind: 'resourceExists', address: 'google_storage_bucket.by_key["c"]', hint: '`by_key["c"]` should stay. Check `each_names` still contains "c".' },
            { kind: 'resourceCount', type: 'google_storage_bucket', count: 4, hint: 'Two buckets from each resource should remain.' },
          ],
        },
      ],
      cleanup: 'Run `terraform destroy` in the exercise folder, then check `gcloud storage ls` shows no `count-{{token}}` or `each-{{token}}` buckets.',
    },
  },
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'Why did the starter need `toset(var.each_names)` instead of `var.each_names`?',
      options: [
        '`for_each` accepts only a map or a set of strings, and a list is neither',
        'toset sorts the names so the plan is stable',
        'Lists can’t hold strings',
        'It’s only a style convention',
      ],
      answer: 0,
      explain: '`for_each` needs a map or a set of strings, because each element needs a unique key. A list may contain duplicates and is identified by position, so Terraform rejects it.',
    },
    {
      kind: 'single',
      prompt: 'A resource uses `for_each = var.servers`, a map. What is the address of the instance with key `web`?',
      options: ['aws_instance.server[web]', 'aws_instance.server["web"]', 'aws_instance.server.web', 'aws_instance.server[0]'],
      answer: 1,
      explain: 'for_each instances are addressed with the key in quotes and brackets: `resource_type.name["key"]`. count instances use a number: `resource_type.name[0]`.',
    },
    {
      kind: 'truefalse',
      prompt: 'A single resource block can use both `count` and `for_each`.',
      answer: false,
      explain: 'They are mutually exclusive. A resource uses one or the other, or neither.',
    },
    {
      kind: 'single',
      prompt: 'Which is the usual pattern to create a resource only when `var.enabled` is true?',
      options: ['count = var.enabled ? 1 : 0', 'for_each = var.enabled', 'enabled = var.enabled', 'depends_on = [var.enabled]'],
      answer: 0,
      explain: 'A conditional count of 1 or 0 creates or removes the single instance. Refer to it as `resource_type.name[0]`.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 3 },
};
