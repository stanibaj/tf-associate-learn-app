#!/usr/bin/env bash
# E6.4 Docker: migrate local state to a pg backend on a Postgres container; see locking.
. "$(dirname "$0")/lib.sh"
rec_setup E6.4 docker "${1:-tfx-b6p4k}"
S="$ROOT/scripts/record/solutions/E6.4-docker"
docker rm -f "pg-$TOKEN" >/dev/null 2>&1 || true
docker run -d --name "pg-$TOKEN" -e POSTGRES_PASSWORD=practice-only -e POSTGRES_DB=terraform -p 15432:5432 postgres:17-alpine > /dev/null
for i in $(seq 1 30); do docker exec "pg-$TOKEN" pg_isready -U postgres -d terraform >/dev/null 2>&1 && break; sleep 1; done; sleep 2
tf init -no-color > "$FIX/init.log"
tf apply -auto-approve -no-color > "$FIX/apply.log"
wc -c terraform.tfstate* > "$FIX/ls-before.log"
solution terraform.tf "$S/terraform.tf"
# Plan without re-initialising: the backend change must be initialised first.
save plan-uninitialised.log tf plan -no-color
# The learner answers "yes" at the prompt.
save init-migrate.pass.txt sh -c "echo yes | '$TF' init -migrate-state -no-color"
wc -c terraform.tfstate* > "$FIX/ls-after.log"
save state-list.log tf state list
save psql.pass.txt docker exec "pg-$TOKEN" psql -U postgres -d terraform -c "select name from terraform_remote_state.states"
# Hold the lock: terraform console keeps the state locked while it's open.
( sleep 25 | "$TF" console > "$FIX/console-holding-lock.log" 2>&1 ) &
sleep 6
save lock.pass.txt tf plan -no-color
# Redact the local user and host name from the lock info; nothing checks it.
sed -i "s/^  Who: .*/  Who:       learner@laptop/" "$FIX/lock.pass.txt"
wait
save lock.fail-no-lock-held.txt tf plan -no-color
cp "$FIX/plan-uninitialised.log" "$FIX/init-migrate.fail-plan-instead-of-init.txt"
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
docker rm -f "pg-$TOKEN" > /dev/null
