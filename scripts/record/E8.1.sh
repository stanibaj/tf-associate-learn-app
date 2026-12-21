#!/usr/bin/env bash
# E8.1: CLI-driven run in HCP Terraform. The same config serves both variants.
. "$(dirname "$0")/lib.sh"
rec_setup E8.1 docker "${1:-tfx-h8c4n}"
rec_hcp
S="$ROOT/scripts/record/solutions/E8.1"
save init.fail-no-cloud-block.txt tf init -no-color
rm -rf .terraform .terraform.lock.hcl terraform.tfstate
solution terraform.tf "$S/terraform.tf"
save init-placeholder.log tf init -no-color
sed -i "s/REPLACE-ME/$HCP_ORG/" terraform.tf
save init.pass.txt tf init -no-color
save plan.pass.txt tf plan -no-color
save apply.log tf apply -auto-approve -no-color
save output-json.pass.json tf output -json
save state-list.pass.txt tf state list
save plan-after.log tf plan -no-color
ls -la > "$FIX/ls-after.log"
save destroy.log tf destroy -auto-approve -no-color
cp "$FIX/plan-after.log" "$FIX/plan.fail-already-applied.txt"
delete_hcp_workspace "$TOKEN"
redact_hcp; trap - EXIT
mkdir -p "$ROOT/fixtures/E8.1/gcp"; cp -r "$FIX/." "$ROOT/fixtures/E8.1/gcp/"  # the gcp variant uses the same config and fixtures
