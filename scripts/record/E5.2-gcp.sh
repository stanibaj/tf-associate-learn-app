#!/usr/bin/env bash
# E5.2 GCP: a public registry module with a version constraint.
. "$(dirname "$0")/lib.sh"
rec_setup E5.2 gcp "${1:-tfx-r5g2h}"
rec_gcp
S="$ROOT/scripts/record/solutions/E5.2-gcp"
save init.fail-no-module.txt tf init -no-color
save plan-before-init.log tf plan -no-color
solution main.tf "$S/main.tf"
save plan-not-installed.log tf plan -no-color
save init.pass.txt tf init -no-color
save modules-json.log cat .terraform/modules/modules.json
save lock.log cat .terraform.lock.hcl
save plan.pass.txt tf plan -no-color
save apply.log tf apply -auto-approve -no-color
save output-json.pass.json tf output -json
save show.pass.json tf show -json
save state-list.pass.txt tf state list
cp "$FIX/init.fail-no-module.txt" "$FIX/state-list.fail-wrong-command.txt"
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
# A loose module constraint (major version 11) next to the google 8.x lock: init can't satisfy both.
sed -i 's/"~> 12.4"/"~> 11.0"/' main.tf
save init-11.log tf init -no-color
