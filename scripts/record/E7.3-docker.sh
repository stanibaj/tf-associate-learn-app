#!/usr/bin/env bash
# E7.3 Docker: CLI workspaces with terraform.workspace in names.
. "$(dirname "$0")/lib.sh"
rec_setup E7.3 docker "${1:-tfx-w2k6s}"
tf init -no-color > "$FIX/init.log"
save workspace-new-dev.log tf workspace new -no-color dev
tf apply -auto-approve -no-color > "$FIX/apply-dev.log"
save workspace-new-prod.log tf workspace new -no-color prod
save plan-prod.pass.txt tf plan -no-color
tf apply -auto-approve -no-color > "$FIX/apply-prod.log"
save workspace-list.pass.txt tf workspace list
save show-prod.pass.json tf show -json
save docker-ps.pass.txt docker ps --filter "name=$TOKEN" --format '{{.Names}}'
ls -1d terraform.tfstate.d/* > "$FIX/tfstate-dirs.log"
tf workspace select -no-color dev > /dev/null
save workspace-list.fail-dev-selected.txt tf workspace list
save show-prod.fail-dev-selected.json tf show -json
save plan-prod.fail-dev-selected.txt tf plan -no-color
save workspace-delete-nonempty.log tf workspace delete -no-color prod
tf destroy -auto-approve -no-color > "$FIX/destroy-dev.log"
tf workspace select -no-color prod > /dev/null
tf destroy -auto-approve -no-color > "$FIX/destroy-prod.log"
tf workspace select -no-color default > /dev/null
save workspace-delete.log sh -c "'$TF' workspace delete -no-color dev; '$TF' workspace delete -no-color prod"
save workspace-delete-default.log tf workspace delete -no-color default
save docker-ps.fail-destroyed.txt docker ps --filter "name=$TOKEN" --format '{{.Names}}'
