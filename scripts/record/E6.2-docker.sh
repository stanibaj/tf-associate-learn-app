#!/usr/bin/env bash
# E6.2 Docker: import a container created outside Terraform, with generated config.
. "$(dirname "$0")/lib.sh"
rec_setup E6.2 docker "${1:-tfx-i4q9z}"
docker rm -f "imported-$TOKEN" >/dev/null 2>&1 || true
docker run -d --name "imported-$TOKEN" nginx:stable-alpine > /dev/null
ID=$(docker inspect --format '{{.Id}}' "imported-$TOKEN")
tf init -no-color > "$FIX/init.log"
# Starter as given (TODO only): nothing to import.
save plan-generate.fail-no-import-block.txt tf plan -generate-config-out=generated.tf -no-color
printf 'import {\n  to = docker_container.imported\n  id = "%s"\n}\n' "$ID" > imports.tf
save plan-generate.pass.txt tf plan -generate-config-out=generated.tf -no-color
cp generated.tf "$FIX/generated.tf.log"
# Running the same command again: the file exists.
save plan-generate-again.log tf plan -generate-config-out=generated.tf -no-color
# Review: env = null forces replacement. Remove it and ignore env (the image sets it).
sed -i '/^  env  /d; s/^}$/\n  lifecycle {\n    ignore_changes = [env]\n  }\n}/' generated.tf
cp generated.tf "$FIX/generated-fixed.tf.log"
save plan-fixed.pass.txt tf plan -no-color
cp "$FIX/plan-generate.pass.txt" "$FIX/plan-fixed.fail-not-fixed.txt"
save apply.log tf apply -auto-approve -no-color
save state-list.pass.txt tf state list
save plan-after.pass.txt tf plan -no-color
cp "$FIX/plan-fixed.pass.txt" "$FIX/plan-after.fail-not-applied.txt"
save docker-ps.log docker ps --filter "name=imported-$TOKEN" --format '{{.ID}} {{.Names}} {{.Status}}'
echo "container id before import: ${ID:0:12}" >> "$FIX/docker-ps.log"
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
