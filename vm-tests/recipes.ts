/**
 * How each Docker exercise is done in the VM, from the starter files to the
 * clean-up: what scripts/record/<id>-docker.sh does on a real machine, plus
 * every paste step with the command the page shows. The checks are the
 * exercise's own (src/content/).
 */
type Command = { sh: string; again?: RegExp };

export type Action =
  /** A command that has to succeed; run once more if it fails with `again`. */
  | Command
  /** The paste step's command; its output has to pass the step's checks. */
  | { paste: string; env?: string }
  /** The learner's edit: `file` becomes this reference solution. */
  | { write: string; from: string }
  /** Adds the reference solution to the end of `file`. */
  | { append: string; from: string }
  /** A port the exercise serves: the page's preview must get nginx from it. */
  | { http: number }
  /** Reload, start the VM again, and `terraform plan` must show no changes. */
  | { reload: true };

const INIT = { sh: 'terraform init -no-color' };
const APPLY = { sh: 'terraform apply -auto-approve -no-color' };
const DESTROY = { sh: 'terraform destroy -auto-approve -no-color' };

/**
 * E4.3, removing "b" from the count list: Terraform creates the new by_count[1]
 * as "c" while it may still be removing the old by_count[2] of that name. A
 * learner gets this on a real machine too, and applies again.
 */
const NAME_STILL_IN_USE = /Conflict\. The container name "\/count-[^"]+-c" is already in use/;

export async function runCommand<R extends { exitCode: number | null; stdout: string; stderr: string }>(run: (command: string) => Promise<R>, { sh, again }: Command): Promise<R> {
  const result = await run(sh);
  return result.exitCode !== 0 && again?.test(result.stdout + result.stderr) ? run(sh) : result;
}

const solution = (id: string, file: string) => `scripts/record/solutions/${id}-docker/${file}`;
const fixture = (id: string, file: string) => `fixtures/${id}/docker/solution/${file}`;
const write = (id: string, file: string, to = 'main.tf'): Action => ({ write: to, from: solution(id, file) });

export const RECIPES: Record<string, (token: string) => Action[]> = {
  'E3.1': () => [
    INIT,
    { append: 'main.tf', from: fixture('E3.1', 'container.tf') },
    { sh: 'terraform validate -no-color' },
    { paste: 'plan' },
    APPLY,
    { http: 8080 },
    { reload: true },
    { paste: 'show' },
    { paste: 'destroy' },
  ],
  'E3.2': () => [
    INIT,
    { paste: 'plan-saved' },
    { sh: `sed -i 's/hostname = "blue"/hostname = "green"/' main.tf` },
    { sh: 'terraform apply -no-color tfplan' },
    { paste: 'show' },
    { paste: 'plan-after' },
    { paste: 'apply-stale' },
    DESTROY,
    { sh: 'rm tfplan' },
  ],
  'E4.1': () => [
    INIT,
    APPLY,
    { paste: 'output-files' },
    // One shell per command here, so the variable is set in each.
    { sh: 'export TF_VAR_greeting=from-env; terraform apply -auto-approve -no-color' },
    { paste: 'output-env', env: 'TF_VAR_greeting=from-env' },
    { sh: 'export TF_VAR_greeting=from-env; terraform apply -auto-approve -no-color -var greeting=from-cli' },
    { paste: 'output-cli', env: 'TF_VAR_greeting=from-env' },
    DESTROY,
  ],
  'E4.2': (token) => [
    INIT,
    write('E4.2', 'variables.tf', 'variables.tf'),
    { paste: 'validation' },
    write('E4.2', 'main-precondition.tf'),
    { paste: 'precondition' },
    { paste: 'apply' },
    { http: 8080 },
    write('E4.2', 'main-check-health.tf'),
    { paste: 'check-failing' },
    write('E4.2', 'main.tf'),
    { paste: 'check-passing' },
    { sh: `docker stop web-${token}` },
    { paste: 'plan-stopped' },
    DESTROY,
  ],
  'E4.3': () => [
    write('E4.3', 'main.tf'),
    INIT,
    APPLY,
    // Six containers.
    { reload: true },
    { paste: 'state-list' },
    { sh: `sed -i 's/^count_names = .*/count_names = ["a", "c"]/' terraform.tfvars` },
    { paste: 'plan-count' },
    { ...APPLY, again: NAME_STILL_IN_USE },
    { sh: `sed -i 's/^each_names  = .*/each_names  = ["a", "c"]/' terraform.tfvars` },
    { paste: 'plan-each' },
    APPLY,
    { paste: 'state-list-after' },
    DESTROY,
  ],
  'E4.4': () => [
    write('E4.4', 'main.tf'),
    INIT,
    { paste: 'apply' },
    write('E4.4', 'main-prevent.tf'),
    { paste: 'prevent' },
    write('E4.4', 'main-ignore.tf'),
    { paste: 'plan-label' },
    write('E4.4', 'main-cbd.tf'),
    { paste: 'plan-cbd' },
    { paste: 'apply-cbd' },
    write('E4.4', 'main-hostname-v2.tf'),
    APPLY,
    DESTROY,
  ],
  'E4.5': () => [
    INIT,
    { paste: 'plan-output-error' },
    write('E4.5', 'outputs.tf', 'outputs.tf'),
    APPLY,
    { paste: 'output' },
    { paste: 'output-json' },
    { paste: 'show' },
    write('E4.5', 'variables-ephemeral.tf', 'variables.tf'),
    { paste: 'plan-ephemeral' },
    { sh: `sed -i 's/ephemeral   = true/sensitive   = true/' variables.tf && grep -q 'sensitive   = true' variables.tf` },
    DESTROY,
  ],
  'E4.6': (token) => [
    INIT,
    write('E4.6', 'main.tf'),
    { paste: 'plan-missing' },
    { sh: `docker network create shared-${token}` },
    APPLY,
    { paste: 'output-json' },
    { paste: 'console-cidr' },
    { paste: 'console-data' },
    DESTROY,
    { sh: `docker network rm shared-${token}` },
  ],
  'E5.1': () => [
    INIT,
    write('E5.1', 'main.tf'),
    { paste: 'plan-not-installed' },
    INIT,
    { paste: 'plan' },
    APPLY,
    { http: 8081 },
    { http: 8082 },
    { paste: 'show' },
    { paste: 'output-json' },
    DESTROY,
  ],
  'E6.1': (token) => [
    INIT,
    APPLY,
    { paste: 'state-show' },
    write('E6.1', 'main-moved.tf'),
    { paste: 'plan-moved' },
    APPLY,
    { paste: 'state-list-moved' },
    write('E6.1', 'main-removed.tf'),
    { paste: 'plan-removed' },
    APPLY,
    { paste: 'state-list-removed' },
    { paste: 'docker-ps' },
    { sh: `docker rm -f web-${token}` },
    DESTROY,
  ],
  'E6.2': (token) => [
    { sh: `docker run -d --name imported-${token} nginx:stable-alpine` },
    { sh: `docker inspect --format "{{.Id}}" imported-${token}` },
    INIT,
    { sh: `id=$(docker inspect --format '{{.Id}}' imported-${token}) && printf 'import {\\n  to = docker_container.imported\\n  id = "%s"\\n}\\n' "$id" > imports.tf` },
    { paste: 'plan-generate' },
    { sh: `sed -i '/^  env  /d; s/^}$/\\n  lifecycle {\\n    ignore_changes = [env]\\n  }\\n}/' generated.tf` },
    { paste: 'plan-fixed' },
    APPLY,
    { paste: 'state-list' },
    { paste: 'plan-after' },
    DESTROY,
  ],
  'E6.3': (token) => [
    INIT,
    APPLY,
    { http: 8080 },
    { paste: 'show' },
    { sh: `docker rm -f web-${token}` },
    { paste: 'plan-drift' },
    { sh: 'terraform apply -refresh-only -auto-approve -no-color' },
    { paste: 'state-list-after' },
    APPLY,
    DESTROY,
  ],
  'E7.1': (token) => [
    INIT,
    APPLY,
    { sh: `docker ps --filter name=web-${token}` },
    { paste: 'plan-replace' },
    { paste: 'apply-replace' },
    { sh: `docker ps --filter name=web-${token}` },
    DESTROY,
  ],
  'E7.2': () => [
    { paste: 'fmt-check' },
    { sh: 'terraform fmt' },
    INIT,
    { paste: 'validate-reference' },
    { sh: `sed -i 's/docker_image\\.ngnix/docker_image.nginx/' main.tf` },
    { paste: 'validate-block' },
    write('E7.2', 'main.tf'),
    { paste: 'validate' },
    { paste: 'tf-log', env: 'TF_LOG=INFO' },
  ],
  'E7.3': () => [
    INIT,
    { sh: 'terraform workspace new -no-color dev' },
    APPLY,
    { sh: 'terraform workspace new -no-color prod' },
    { paste: 'plan-prod' },
    APPLY,
    { http: 8083 },
    { http: 8084 },
    { paste: 'workspace-list' },
    { paste: 'show-prod' },
    { paste: 'docker-ps' },
    { sh: 'terraform workspace select -no-color dev' },
    DESTROY,
    { sh: 'terraform workspace select -no-color prod' },
    DESTROY,
    { sh: 'terraform workspace select -no-color default && terraform workspace delete -no-color dev && terraform workspace delete -no-color prod' },
  ],
};
