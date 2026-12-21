#!/usr/bin/env bash
# E6.4 GCP: migrate local state to a gcs backend; see locking.
. "$(dirname "$0")/lib.sh"
rec_setup E6.4 gcp "${1:-tfx-b9g2v}"
rec_gcp
S="$ROOT/scripts/record/solutions/E6.4-gcp"
gcloud storage buckets create "gs://tfstate-$TOKEN" --location=US-CENTRAL1 --uniform-bucket-level-access --project "$GCP_PROJECT" > /dev/null 2>&1
gcloud storage buckets update "gs://tfstate-$TOKEN" --versioning --project "$GCP_PROJECT" > /dev/null 2>&1
tf init -no-color > "$FIX/init.log"
tf apply -auto-approve -no-color > "$FIX/apply.log"
wc -c terraform.tfstate* > "$FIX/ls-before.log"
solution terraform.tf "$S/terraform.tf"
save plan-uninitialised.log tf plan -no-color
save init-migrate.pass.txt sh -c "echo yes | '$TF' init -migrate-state -no-color"
wc -c terraform.tfstate* > "$FIX/ls-after.log"
save state-list.log tf state list
save state-object.pass.txt gcloud storage ls "gs://tfstate-$TOKEN/e6-4/" --project "$GCP_PROJECT"
save state-object.fail-not-migrated.txt gcloud storage ls "gs://tfstate-$TOKEN/nothing-here/" --project "$GCP_PROJECT"
( sleep 25 | "$TF" console > "$FIX/console-holding-lock.log" 2>&1 ) &
sleep 8
save lock.pass.txt tf plan -no-color
sed -i "s/^  Who: .*/  Who:       learner@laptop/" "$FIX/lock.pass.txt"
wait
save lock.fail-no-lock-held.txt tf plan -no-color
cp "$FIX/plan-uninitialised.log" "$FIX/init-migrate.fail-plan-instead-of-init.txt"
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
gcloud storage rm -r "gs://tfstate-$TOKEN" --project "$GCP_PROJECT" > /dev/null 2>&1
gcloud storage ls --project "$GCP_PROJECT" | grep "$TOKEN" && echo "LEFTOVER BUCKETS" || echo "no leftover buckets"
