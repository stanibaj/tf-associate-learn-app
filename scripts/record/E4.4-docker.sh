#!/usr/bin/env bash
# E4.4 Docker: implicit and explicit dependencies, prevent_destroy, ignore_changes, create_before_destroy.
. "$(dirname "$0")/lib.sh"
rec_setup E4.4 docker "${1:-tfx-l6d2w}"
S="$ROOT/scripts/record/solutions/E4.4-docker"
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
solution main.tf "$S/main-hostname-v2.tf"
save plan-cbd.fail-no-cbd.txt tf plan -no-color
solution main.tf "$S/main-cbd.tf"
save plan-cbd.pass.txt tf plan -no-color
save apply-cbd.pass.txt tf apply -auto-approve -no-color
save state-after-cbd.log tf state list
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
docker ps -a --format '{{.Names}}' | grep "$TOKEN" || echo "no leftover containers"
