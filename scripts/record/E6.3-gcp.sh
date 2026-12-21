#!/usr/bin/env bash
# E6.3 GCP: drift (bucket deleted outside Terraform) and refresh-only mode.
. "$(dirname "$0")/lib.sh"
rec_setup E6.3 gcp "${1:-tfx-f2g6s}"
rec_gcp
tf init -no-color > "$FIX/init.log"
tf apply -auto-approve -no-color > "$FIX/apply.log"
save show.pass.json tf show -json
save plan-drift.fail-no-drift.txt tf plan -no-color
gcloud storage rm -r "gs://web-$TOKEN" --project "$GCP_PROJECT" > /dev/null 2>&1
save plan-drift.pass.txt tf plan -no-color
save apply-refresh-only.log tf apply -refresh-only -auto-approve -no-color
save state-list-after.pass.txt tf state list
save apply-recreate.log tf apply -auto-approve -no-color
save state-list-after.fail-full-apply.txt tf state list
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
gcloud storage ls --project "$GCP_PROJECT" | grep "$TOKEN" && echo "LEFTOVER BUCKETS" || echo "no leftover buckets"
