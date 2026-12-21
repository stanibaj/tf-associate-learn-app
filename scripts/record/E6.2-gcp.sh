#!/usr/bin/env bash
# E6.2 GCP: import a bucket created outside Terraform, with generated config.
. "$(dirname "$0")/lib.sh"
rec_setup E6.2 gcp "${1:-tfx-i7g5c}"
rec_gcp
gcloud storage buckets create "gs://imported-$TOKEN" --location=US-CENTRAL1 --uniform-bucket-level-access --project "$GCP_PROJECT" > "$FIX/create.log" 2>&1
tf init -no-color > "$FIX/init.log"
save plan-generate.fail-no-import-block.txt tf plan -generate-config-out=generated.tf -no-color
printf 'import {\n  to = google_storage_bucket.imported\n  id = "imported-%s"\n}\n' "$TOKEN" > imports.tf
save plan-generate.pass.txt tf plan -generate-config-out=generated.tf -no-color
cp generated.tf "$FIX/generated.tf.log"
save plan-generate-again.log tf plan -generate-config-out=generated.tf -no-color
# Review: use the variable instead of the hard-coded project, and add an owner label.
sed -i "s/^  project  *= .*/  project                     = var.project_id/; s/^  labels  *= {}/  labels                      = { owner = \"$TOKEN\" }/" generated.tf
cp generated.tf "$FIX/generated-fixed.tf.log"
save plan-fixed.pass.txt tf plan -no-color
cp "$FIX/plan-generate.pass.txt" "$FIX/plan-fixed.fail-not-fixed.txt"
save apply.log tf apply -auto-approve -no-color
save state-list.pass.txt tf state list
save plan-after.pass.txt tf plan -no-color
cp "$FIX/plan-fixed.pass.txt" "$FIX/plan-after.fail-not-applied.txt"
save state-list.fail-not-applied.txt tf state list -state=/dev/null
sed -i 's/force_destroy               = false/force_destroy               = true/' generated.tf
tf apply -auto-approve -no-color > "$FIX/apply-force-destroy.log"
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
gcloud storage ls --project "$GCP_PROJECT" | grep "$TOKEN" && echo "LEFTOVER BUCKETS" || echo "no leftover buckets"
