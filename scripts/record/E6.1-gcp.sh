#!/usr/bin/env bash
# E6.1 GCP: state list/show, moved block, removed block.
. "$(dirname "$0")/lib.sh"
rec_setup E6.1 gcp "${1:-tfx-r6g1d}"
rec_gcp
S="$ROOT/scripts/record/solutions/E6.1-gcp"
tf init -no-color > "$FIX/init.log"
tf apply -auto-approve -no-color > "$FIX/apply.log"
save state-show.pass.txt tf state show -no-color google_storage_bucket.web
save state-show.fail-wrong-address.txt tf state show -no-color google_storage_bucket.app
solution main.tf "$S/main-renamed-only.tf"
save plan-moved.fail-no-moved-block.txt tf plan -no-color
solution main.tf "$S/main-moved.tf"
save plan-moved.pass.txt tf plan -no-color
save apply-moved.log tf apply -auto-approve -no-color
save state-list-moved.pass.txt tf state list
solution main.tf "$S/main-removed.tf"
save plan-removed.pass.txt tf plan -no-color
head -6 "$S/main-removed.tf" | sed "s/{{token}}/$TOKEN/g" > main.tf
save plan-removed.fail-block-deleted.txt tf plan -no-color
solution main.tf "$S/main-removed.tf"
save apply-removed.log tf apply -auto-approve -no-color
save state-list-removed.pass.txt tf state list
cp "$FIX/state-list-moved.pass.txt" "$FIX/state-list-removed.fail-not-applied.txt"
save bucket-check.pass.txt gcloud storage buckets describe "gs://web-$TOKEN" --format='value(name)' --project "$GCP_PROJECT"
gcloud storage rm -r "gs://web-$TOKEN" --project "$GCP_PROJECT" > /dev/null 2>&1
save bucket-check.fail-bucket-gone.txt gcloud storage buckets describe "gs://web-$TOKEN" --format='value(name)' --project "$GCP_PROJECT"
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
gcloud storage ls --project "$GCP_PROJECT" | grep "$TOKEN" && echo "LEFTOVER BUCKETS" || echo "no leftover buckets"
