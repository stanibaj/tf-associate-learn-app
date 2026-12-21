#!/usr/bin/env bash
# E7.1 Docker: force a replacement with -replace; compare with taint.
. "$(dirname "$0")/lib.sh"
rec_setup E7.1 docker "${1:-tfx-e2r7y}"
tf init -no-color > "$FIX/init.log"
tf apply -auto-approve -no-color > "$FIX/apply.log"
docker inspect --format '{{.Id}}' "web-$TOKEN" | cut -c1-12 > "$FIX/id-before.log"
save plan-replace.fail-plain-plan.txt tf plan -no-color
save plan-replace.pass.txt tf plan -replace=docker_container.web -no-color
save apply-replace.pass.txt tf apply -replace=docker_container.web -auto-approve -no-color
docker inspect --format '{{.Id}}' "web-$TOKEN" | cut -c1-12 > "$FIX/id-after.log"
cp "$FIX/plan-replace.fail-plain-plan.txt" "$FIX/apply-replace.fail-plain-plan.txt"
save taint.log tf taint docker_container.web
save plan-after-taint.log tf plan -no-color
tf untaint docker_container.web > /dev/null 2>&1 || true
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
