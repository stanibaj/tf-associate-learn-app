#!/usr/bin/env bash
# E2.1 GCP: implied hashicorp provider, pinning, the lock file, init vs init -upgrade.
. "$(dirname "$0")/lib.sh"
rec_setup E2.1 gcp "${1:-tfx-p7g2k}"
S="$ROOT/scripts/record/solutions/E2.1-gcp"
save init-unpinned.pass.txt tf init -no-color
save version.fail-unpinned.txt tf version
solution terraform.tf "$S/terraform.tf"
save init-locked.pass.txt tf init -no-color
cp "$FIX/init-unpinned.pass.txt" "$FIX/init-locked.fail-no-constraint-yet.txt"
save init-upgrade-7.log tf init -upgrade -no-color
save version.pass.txt tf version
save lock.pass.txt cat .terraform.lock.hcl
sed -i 's/"~> 7.0"/">= 7.0"/' terraform.tf
save init-loose.pass.txt tf init -no-color
cp -r "$WORK" "$WORK-upgrade"; (cd "$WORK-upgrade" && "$TF" init -upgrade -no-color > "$FIX/init-loose.fail-upgraded.txt" 2>&1 || true); rm -rf "$WORK-upgrade"
save init-upgrade.log tf init -upgrade -no-color
save version-upgraded.pass.txt tf version
cp "$FIX/version.pass.txt" "$FIX/version-upgraded.fail-not-upgraded.txt"
cp "$FIX/version-upgraded.pass.txt" "$FIX/version.fail-8x.txt"
cp "$FIX/init-loose.fail-upgraded.txt" "$FIX/lock.fail-not-a-lock-file.txt"
