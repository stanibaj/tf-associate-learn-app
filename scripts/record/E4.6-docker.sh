#!/usr/bin/env bash
# E4.6 Docker: read an existing network with a data source; functions in terraform console.
. "$(dirname "$0")/lib.sh"
rec_setup E4.6 docker "${1:-tfx-d7s3h}"
S="$ROOT/scripts/record/solutions/E4.6-docker"
docker network rm "shared-$TOKEN" >/dev/null 2>&1 || true
tf init -no-color > "$FIX/init.log"
save validate-starter.log tf validate -no-color
solution main.tf "$S/main.tf"
save plan-missing.pass.txt tf plan -no-color
docker network create "shared-$TOKEN" > /dev/null
save plan-missing.fail-network-exists.txt tf plan -no-color
save apply.log tf apply -auto-approve -no-color
save output-json.pass.json tf output -json
save console-cidr.pass.txt sh -c "echo 'cidrsubnet(\"10.0.0.0/16\", 8, 2)' | '$TF' console"
save console-cidr.fail-wrong-netnum.txt sh -c "echo 'cidrsubnet(\"10.0.0.0/16\", 8, 1)' | '$TF' console"
save console-data.pass.txt sh -c "echo 'upper(data.docker_network.shared.driver)' | '$TF' console"
save console-data.fail-no-upper.txt sh -c "echo 'data.docker_network.shared.driver' | '$TF' console"
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
docker network rm "shared-$TOKEN" > /dev/null
