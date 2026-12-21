#!/usr/bin/env bash
# E4.2 Docker: validation, precondition, check block.
. "$(dirname "$0")/lib.sh"
rec_setup E4.2 docker "${1:-tfx-v9c3m}"
S="$ROOT/scripts/record/solutions/E4.2-docker"
tf init -no-color > "$FIX/init.log"
# Starter as given (no validation yet): port 80 is accepted.
save validation.fail-no-validation.txt tf plan -var external_port=80 -no-color
solution variables.tf "$S/variables.tf"
save validation.pass.txt tf plan -var external_port=80 -no-color
# Precondition not written yet: latest accepted.
save precondition.fail-no-precondition.txt tf plan -var image=nginx:latest -no-color
solution main.tf "$S/main-precondition.tf"
save precondition.pass.txt tf plan -var image=nginx:latest -no-color
save apply.pass.txt tf apply -auto-approve -no-color
sleep 2
# Check against /health: nginx answers 404, so the assertion fails (a warning).
solution main.tf "$S/main-check-health.tf"
save check-failing.pass.txt tf plan -no-color
# Fixed path: the check passes.
solution main.tf "$S/main.tf"
save check-passing.pass.txt tf plan -no-color
cp "$FIX/check-failing.pass.txt" "$FIX/check-passing.fail-still-health.txt"
cp "$FIX/check-passing.pass.txt" "$FIX/plan-stopped.fail-still-running.txt"
# Stop the container outside Terraform: must_run makes the plan recreate it, and the check can't connect.
docker stop "web-$TOKEN" >/dev/null
save plan-stopped.pass.txt tf plan -no-color
cp "$FIX/plan-stopped.pass.txt" "$FIX/check-failing.fail-container-stopped.txt"
cp "$FIX/plan-stopped.pass.txt" "$FIX/check-passing.fail-container-stopped.txt"
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
