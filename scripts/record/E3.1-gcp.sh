#!/usr/bin/env bash
# E3.1 GCP: init, plan, apply, show, destroy with a bucket and an object.
. "$(dirname "$0")/lib.sh"
rec_setup E3.1 gcp "${1:-tfx-g3a1b}"
rec_gcp
S="$ROOT/scripts/record/solutions/E3.1-gcp"
save init.log tf init -no-color
save validate-starter.log tf validate -no-color
save plan-placeholder.log sh -c "sed 's/project_id = .*/project_id = \"REPLACE-ME\"/' terraform.tfvars > /tmp/tfx-placeholder.tfvars; '$TF' plan -no-color -var-file=/tmp/tfx-placeholder.tfvars"
solution main.tf "$S/main.tf"
# Wrong label: owner = "someone"
sed 's/owner = "{{token}}"/owner = "someone"/' "$S/main.tf" | sed "s/{{token}}/$TOKEN/g" > main.tf
save plan.fail-wrong-label.txt tf plan -no-color
save apply-wrong.log tf apply -auto-approve -no-color
save show.fail-wrong-label.json tf show -json
tf destroy -auto-approve -no-color > /dev/null
solution main.tf "$S/main.tf"
save plan.pass.txt tf plan -no-color
save apply.log tf apply -auto-approve -no-color
save show.pass.json tf show -json
save plan-after-apply.log tf plan -no-color
save destroy.fail-cancelled.txt sh -c "echo no | '$TF' destroy -no-color"
save destroy.pass.txt tf destroy -auto-approve -no-color
