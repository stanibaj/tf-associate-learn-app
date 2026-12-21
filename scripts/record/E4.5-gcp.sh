#!/usr/bin/env bash
# E4.5 GCP: sensitive variables and outputs; sensitive is not secret in state; ephemeral.
. "$(dirname "$0")/lib.sh"
rec_setup E4.5 gcp "${1:-tfx-x3g9w}"
rec_gcp
S="$ROOT/scripts/record/solutions/E4.5-gcp"
tf init -no-color > "$FIX/init.log"
save plan-output-error.pass.txt tf plan -no-color
solution outputs.tf "$S/outputs.tf"
save plan-output-error.fail-already-sensitive.txt tf plan -no-color
save apply.log tf apply -auto-approve -no-color
save output.pass.txt tf output -no-color
save output-json.pass.json tf output -json
save show.pass.json tf show -json
save state-show.log tf state show -no-color google_storage_bucket_object.config
grep -c "key-$TOKEN-practice-only" terraform.tfstate | sed 's/^/occurrences of the key in terraform.tfstate: /' | tee "$FIX/tfstate-grep.log"
# Ephemeral: the variable can't flow into a resource argument.
solution variables.tf "$S/variables-ephemeral.tf"
save plan-ephemeral.pass.txt tf plan -no-color
cp "$FIX/plan-output-error.fail-already-sensitive.txt" "$FIX/plan-ephemeral.fail-still-sensitive.txt"
cp "$ROOT/starter/E4.5/gcp/variables.tf" variables.tf; sed -i "s/{{token}}/$TOKEN/g" variables.tf
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
