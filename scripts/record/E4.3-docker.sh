#!/usr/bin/env bash
# E4.3 Docker: count vs for_each when removing the middle element.
. "$(dirname "$0")/lib.sh"
rec_setup E4.3 docker "${1:-tfx-c4f7e}"
S="$ROOT/scripts/record/solutions/E4.3-docker"
tf init -no-color > "$FIX/init.log"
# Starter as given, TODO not done: only count containers.
tf apply -auto-approve -no-color > "$FIX/apply-starter.log"
save state-list.fail-no-for-each.txt tf state list
solution main.tf "$S/main.tf"
save apply.log tf apply -auto-approve -no-color
save state-list.pass.txt tf state list
# Remove "b" from count_names.
sed -i 's/^count_names = .*/count_names = ["a", "c"]/' terraform.tfvars
save plan-count.pass.txt tf plan -no-color
tf apply -auto-approve -no-color > "$FIX/apply-count.log"
# Remove "b" from each_names.
sed -i 's/^each_names  = .*/each_names  = ["a", "c"]/' terraform.tfvars
save plan-each.pass.txt tf plan -no-color
cp "$FIX/plan-count.pass.txt" "$FIX/plan-each.fail-edited-count-list.txt"
tf apply -auto-approve -no-color > "$FIX/apply-each.log"
save state-list-after.pass.txt tf state list
cp "$FIX/state-list.pass.txt" "$FIX/state-list-after.fail-not-applied.txt"
save plan-count.fail-nothing-changed.txt tf plan -no-color
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
