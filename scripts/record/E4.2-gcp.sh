#!/usr/bin/env bash
# E4.2 GCP: validation, precondition, check block.
. "$(dirname "$0")/lib.sh"
rec_setup E4.2 gcp "${1:-tfx-v2g6q}"
rec_gcp
S="$ROOT/scripts/record/solutions/E4.2-gcp"
tf init -no-color > "$FIX/init.log"
save validation.fail-no-validation.txt tf plan -var retention_days=90 -no-color
solution variables.tf "$S/variables.tf"
save validation.pass.txt tf plan -var retention_days=90 -no-color
save precondition.fail-no-precondition.txt tf plan -var environment=prod -no-color
solution main.tf "$S/main-precondition.tf"
save precondition.pass.txt tf plan -var environment=prod -no-color
save apply.pass.txt tf apply -auto-approve -no-color
solution main.tf "$S/main-check-health.tf"
save check-failing.pass.txt tf plan -no-color
solution main.tf "$S/main.tf"
save check-passing.pass.txt tf plan -no-color
cp "$FIX/check-failing.pass.txt" "$FIX/check-passing.fail-still-health.txt"
cp "$FIX/check-passing.pass.txt" "$FIX/plan-deleted.fail-object-still-there.txt"
gcloud storage rm "gs://web-$TOKEN/index.html" --project "$GCP_PROJECT" > /dev/null 2>&1
save plan-deleted.pass.txt tf plan -no-color
cp "$FIX/plan-deleted.pass.txt" "$FIX/check-passing.fail-object-deleted.txt"
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
