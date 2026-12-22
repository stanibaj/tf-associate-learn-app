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

# Fail: first ~> 3.0, then corrected to ~> 3.9. The selected version stays 3.9.0,
# so init leaves the old constraints line in the lock file (init -upgrade does too).
solution terraform.tf "$S/terraform.tf"
sed -i 's/"~> 3.9"/"~> 3.0"/' terraform.tf
tf init -no-color > /dev/null
sed -i 's/"~> 3.0"/"~> 3.9"/' terraform.tf
tf init -no-color > /dev/null
save lock.fail-stale-constraint.txt cat .terraform.lock.hcl
rm -rf .terraform .terraform.lock.hcl

# Other constraints: equivalent ones must pass, wrong ones must fail.
lock_for() {
  solution terraform.tf "$S/terraform.tf"
  sed -i "s/\"~> 3.9\"/\"$2\"/" terraform.tf
  tf init -no-color > /dev/null
  save "$1" cat .terraform.lock.hcl
  rm -rf .terraform .terraform.lock.hcl
}
lock_for lock.pass-upper-bound.txt '~> 3.9, < 4.0.0'
lock_for lock.pass-range.txt '>= 3.9, < 4.0'
lock_for lock.pass-redundant.txt '~> 3.9, >= 3.9'
lock_for lock.fail-patch-only.txt '~> 3.9.0'
lock_for lock.fail-no-upper-bound.txt '>= 3.9'

# Pass: pinned with ~> 3.9.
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
