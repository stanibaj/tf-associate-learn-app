#!/usr/bin/env bash
# E7.2 GCP: troubleshoot a broken config with fmt, validate and TF_LOG.
. "$(dirname "$0")/lib.sh"
rec_setup E7.2 gcp "${1:-tfx-t3g8x}"
S="$ROOT/scripts/record/solutions/E7.2-gcp"
save fmt-check.pass.txt tf fmt -check
save fmt.log tf fmt
save fmt-check.fail-already-formatted.txt tf fmt -check
cp main.tf "$FIX/main-after-fmt.tf.log"
save validate-uninit.log tf validate -no-color
tf init -no-color > "$FIX/init.log"
# validate reports the undeclared reference first ...
save validate-reference.pass.txt tf validate -no-color
# ... and only after that is fixed, the unsupported block.
sed -i 's/google_storage_bucket\.wbe/google_storage_bucket.web/' main.tf
save validate-block.pass.txt tf validate -no-color
cp "$FIX/validate-block.pass.txt" "$FIX/validate-reference.fail-typo-fixed.txt"
solution main.tf "$S/main.tf"
save validate.pass.txt tf validate -no-color
cp "$FIX/validate.pass.txt" "$FIX/validate-block.fail-already-valid.txt"
cp "$FIX/validate-reference.pass.txt" "$FIX/validate.fail-still-broken.txt"
TF_LOG=INFO "$TF" version > "$FIX/tf-log.pass.txt" 2>&1 || true
"$TF" version > "$FIX/tf-log.fail-not-set.txt" 2>&1 || true
# Redact the local path of the binary from the CLI args log line.
sed -i "s|\"$TF\"|\"terraform\"|" "$FIX/tf-log.pass.txt"
