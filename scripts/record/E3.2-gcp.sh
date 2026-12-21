#!/usr/bin/env bash
# E3.2 GCP: save a plan, change the config, apply the saved plan.
. "$(dirname "$0")/lib.sh"
rec_setup E3.2 gcp "${1:-tfx-s8g4m}"
rec_gcp
tf init -no-color > "$FIX/init.log"
save plan-saved.pass.txt tf plan -out=tfplan -no-color
sed -i 's/color = "blue"/color = "green"/' main.tf
save apply-saved.log tf apply -no-color tfplan
save show.pass.json tf show -json
save plan-after.pass.txt tf plan -no-color
save apply-stale.pass.txt tf apply -no-color tfplan
save plan-saved.fail-no-out.txt tf plan -no-color
tf apply -auto-approve -no-color > "$FIX/apply-edited.log"
save show.fail-applied-config.json tf show -json
save plan-after.fail-already-green.txt tf plan -no-color
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
