#!/usr/bin/env bash
# E4.6 GCP: read an existing VPC network with a data source; functions in terraform console.
. "$(dirname "$0")/lib.sh"
rec_setup E4.6 gcp "${1:-tfx-d4g8k}"
rec_gcp
S="$ROOT/scripts/record/solutions/E4.6-gcp"
tf init -no-color > "$FIX/init.log"
save validate-starter.log tf validate -no-color
solution main.tf "$S/main.tf"
save plan-missing.pass.txt tf plan -no-color
gcloud compute networks create "shared-$TOKEN" --subnet-mode=custom --project "$GCP_PROJECT" > /dev/null 2>&1
save plan-missing.fail-network-exists.txt tf plan -no-color
save apply.log tf apply -auto-approve -no-color
save output-json.pass.json tf output -json
save console-cidr.pass.txt sh -c "echo 'cidrsubnet(\"10.0.0.0/16\", 8, 2)' | '$TF' console"
save console-cidr.fail-wrong-netnum.txt sh -c "echo 'cidrsubnet(\"10.0.0.0/16\", 8, 1)' | '$TF' console"
save console-data.pass.txt sh -c "echo 'replace(data.google_compute_network.shared.name, \"shared\", \"web\")' | '$TF' console"
save console-data.fail-no-replace.txt sh -c "echo 'data.google_compute_network.shared.name' | '$TF' console"
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
gcloud compute networks delete "shared-$TOKEN" --quiet --project "$GCP_PROJECT" > /dev/null 2>&1
gcloud compute networks list --project "$GCP_PROJECT" --format='value(name)' | grep "$TOKEN" && echo LEFTOVER || echo "no leftover networks"
