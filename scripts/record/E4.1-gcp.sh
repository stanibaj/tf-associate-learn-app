#!/usr/bin/env bash
# E4.1 GCP: variable precedence (default, tfvars, auto.tfvars, TF_VAR_, -var).
. "$(dirname "$0")/lib.sh"
rec_setup E4.1 gcp "${1:-tfx-v4g8n}"
rec_gcp
tf init -no-color > "$FIX/init.log"
# Without the auto.tfvars file: the usual mistake of not copying every starter file.
mv greeting.auto.tfvars /tmp/tfx-e41-auto.tfvars
save apply-no-auto.log tf apply -auto-approve -no-color
save output-files.fail-no-auto-tfvars.json tf output -json
mv /tmp/tfx-e41-auto.tfvars greeting.auto.tfvars
save apply-files.log tf apply -auto-approve -no-color
save output-files.pass.json tf output -json
export TF_VAR_greeting=from-env
save apply-env.log tf apply -auto-approve -no-color
save output-env.pass.json tf output -json
save apply-cli.log tf apply -auto-approve -no-color -var greeting=from-cli
save output-cli.pass.json tf output -json
cp "$FIX/output-files.pass.json" "$FIX/output-cli.fail-no-var.json"
unset TF_VAR_greeting
tf destroy -auto-approve -no-color > "$FIX/destroy.log"
