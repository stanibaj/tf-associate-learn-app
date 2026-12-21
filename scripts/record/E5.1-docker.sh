#!/usr/bin/env bash
# E5.1 Docker: one local module called twice.
. "$(dirname "$0")/lib.sh"
rec_setup E5.1 docker "${1:-tfx-m5b2g}"
S="$ROOT/scripts/record/solutions/E5.1-docker"
save init-starter.log tf init -no-color
save plan.fail-no-green.txt tf plan -no-color
solution main.tf "$S/main.tf"
save plan-not-installed.pass.txt tf plan -no-color
save init.log tf init -no-color
save plan.pass.txt tf plan -no-color
cp "$FIX/plan.pass.txt" "$FIX/plan-not-installed.fail-already-initialized.txt"
save apply.log tf apply -auto-approve -no-color
save show.pass.json tf show -json
save output-json.pass.json tf output -json
save state-list.log tf state list
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
