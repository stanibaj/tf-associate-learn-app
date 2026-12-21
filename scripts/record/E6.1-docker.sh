#!/usr/bin/env bash
# E6.1 Docker: state list/show, moved block, removed block.
. "$(dirname "$0")/lib.sh"
rec_setup E6.1 docker "${1:-tfx-r3m8t}"
S="$ROOT/scripts/record/solutions/E6.1-docker"
tf init -no-color > "$FIX/init.log"
tf apply -auto-approve -no-color > "$FIX/apply.log"
save state-show.pass.txt tf state show -no-color docker_container.web
save state-show.fail-wrong-address.txt tf state show -no-color docker_container.app
solution main.tf "$S/main-renamed-only.tf"
save plan-moved.fail-no-moved-block.txt tf plan -no-color
solution main.tf "$S/main-moved.tf"
save plan-moved.pass.txt tf plan -no-color
save apply-moved.log tf apply -auto-approve -no-color
save state-list-moved.pass.txt tf state list
cp "$FIX/apply.log" /dev/null
solution main.tf "$S/main-removed.tf"
save plan-removed.pass.txt tf plan -no-color
# The usual mistake: delete the block without a removed block.
head -4 "$S/main-removed.tf" > main.tf
save plan-removed.fail-block-deleted.txt tf plan -no-color
solution main.tf "$S/main-removed.tf"
save apply-removed.log tf apply -auto-approve -no-color
save state-list-removed.pass.txt tf state list
cp "$FIX/state-list-moved.pass.txt" "$FIX/state-list-removed.fail-not-applied.txt"
save docker-ps.pass.txt docker ps --filter "name=web-$TOKEN" --format '{{.Names}}'
docker rm -f "web-$TOKEN" > /dev/null
save docker-ps.fail-container-gone.txt docker ps --filter "name=web-$TOKEN" --format '{{.Names}}'
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
