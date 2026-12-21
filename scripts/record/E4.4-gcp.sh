#!/usr/bin/env bash
# E4.4 GCP: implicit and explicit dependencies, prevent_destroy, ignore_changes, create_before_destroy.
. "$(dirname "$0")/lib.sh"
rec_setup E4.4 gcp "${1:-tfx-l3g7p}"
rec_gcp
S="$ROOT/scripts/record/solutions/E4.4-gcp"
tf init -no-color > "$FIX/init.log"
solution main.tf "$S/main.tf"
save apply.pass.txt tf apply -auto-approve -no-color
save prevent.fail-not-set.txt tf plan -destroy -no-color
solution main.tf "$S/main-prevent.tf"
save prevent.pass.txt tf plan -destroy -no-color
solution main.tf "$S/main-label-green.tf"
save plan-label.fail-no-ignore.txt tf plan -no-color
solution main.tf "$S/main-ignore.tf"
save plan-label.pass.txt tf plan -no-color
solution main.tf "$S/main-location.tf"
save plan-cbd.fail-no-cbd.txt tf plan -no-color
solution main.tf "$S/main-cbd.tf"
save plan-cbd.pass.txt tf plan -no-color
save apply-cbd.pass.txt tf apply -auto-approve -no-color
solution main.tf "$S/main-location.tf"
save apply-replace.log tf apply -auto-approve -no-color
sleep 20  # a bucket recreated seconds ago can be briefly invisible to the refresh
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
gcloud storage ls --project "$GCP_PROJECT" | grep "$TOKEN" && echo "LEFTOVER BUCKETS" || echo "no leftover buckets"
