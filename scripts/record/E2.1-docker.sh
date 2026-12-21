#!/usr/bin/env bash
# E2.1 Docker: provider pinning, the lock file, and init vs init -upgrade.
. "$(dirname "$0")/lib.sh"
rec_setup E2.1 docker "${1:-tfx-p2n8c}"
S="$ROOT/scripts/record/solutions/E2.1-docker"

# Fail: init with the TODO left in place (no constraint) picks the newest 4.x.
save init-unpinned.log tf init -no-color
save version.fail-unpinned.txt tf version
save lock.fail-unpinned.txt cat .terraform.lock.hcl
rm -rf .terraform .terraform.lock.hcl

# Pass: pinned with ~> 3.9.
solution terraform.tf "$S/terraform.tf"
save init.log tf init -no-color
save version.pass.txt tf version
save lock.pass.txt cat .terraform.lock.hcl

# Loosen to >= 3.0 and run plain init: the lock file wins.
sed -i 's/"~> 3.9"/">= 3.0"/' terraform.tf
save init-loose.pass.txt tf init -no-color
# A failing paste for that step: init -upgrade instead of plain init.
cp -r "$WORK" "$WORK-upgrade"; (cd "$WORK-upgrade" && "$TF" init -upgrade -no-color > "$FIX/init-loose.fail-upgraded.txt" 2>&1 || true)
rm -rf "$WORK-upgrade"

# init -upgrade moves to the newest version allowed by >= 3.0.
save init-upgrade.log tf init -upgrade -no-color
save version-upgraded.pass.txt tf version
save lock-upgraded.log cat .terraform.lock.hcl
