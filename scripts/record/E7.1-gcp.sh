#!/usr/bin/env bash
# E7.1 GCP: force a replacement with -replace; compare with taint.
. "$(dirname "$0")/lib.sh"
rec_setup E7.1 gcp "${1:-tfx-e5g3j}"
rec_gcp
tf init -no-color > "$FIX/init.log"
tf apply -auto-approve -no-color > "$FIX/apply.log"
gcloud storage buckets describe "gs://web-$TOKEN" --format='value(creation_time)' --project "$GCP_PROJECT" > "$FIX/created-before.log"
save plan-replace.fail-plain-plan.txt tf plan -no-color
save plan-replace.pass.txt tf plan -replace=google_storage_bucket.web -no-color
save apply-replace.pass.txt tf apply -replace=google_storage_bucket.web -auto-approve -no-color
sleep 5
gcloud storage buckets describe "gs://web-$TOKEN" --format='value(creation_time)' --project "$GCP_PROJECT" > "$FIX/created-after.log"
cp "$FIX/plan-replace.fail-plain-plan.txt" "$FIX/apply-replace.fail-plain-plan.txt"
save taint.log tf taint google_storage_bucket.web
save plan-after-taint.log tf plan -no-color
tf untaint google_storage_bucket.web > /dev/null 2>&1 || true
sleep 20
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
gcloud storage ls --project "$GCP_PROJECT" | grep "$TOKEN" && echo "LEFTOVER BUCKETS" || echo "no leftover buckets"
