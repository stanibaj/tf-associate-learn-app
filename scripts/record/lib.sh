# Shared helpers for fixture recording scripts. Source from scripts/record/<id>-<provider>.sh.
# Every fixture comes from a real run of tools/terraform (1.12.2) against real Docker or GCP.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TF="$ROOT/tools/terraform"
export TF_IN_AUTOMATION=
export CHECKPOINT_DISABLE=1

# rec_setup <id> <provider> <token>: fresh work dir with the rendered starter; sets WORK, FIX, TOKEN.
rec_setup() {
  ID=$1 PROV=$2 TOKEN=$3
  WORK="${REC_WORK:-/tmp/tfx-rec}/$ID-$PROV"
  FIX="$ROOT/fixtures/$ID/$PROV"
  rm -rf "$WORK"; mkdir -p "$WORK" "$FIX"
  if [ -d "$ROOT/starter/$ID/$PROV" ]; then "$ROOT/scripts/render-starter.sh" "$ID" "$PROV" "$TOKEN" "$WORK"; fi
  printf '{"token":"%s"}\n' "$TOKEN" > "$FIX/meta.json"
  cd "$WORK"
}

# tf <args>: run terraform in WORK, never failing the script (errors are often the fixture).
tf() { "$TF" "$@" 2>&1 || true; }

# save <file> <command...>: run and save output to the fixture folder, echo a short summary.
save() {
  local f=$1; shift
  "$@" > "$FIX/$f" 2>&1 || true
  echo "--- $f ($(wc -l < "$FIX/$f") lines): $(grep -E 'Plan:|No changes|Apply complete|Destroy complete|Error:|Warning:|Success' "$FIX/$f" | head -3 | tr '\n' ' ')"
}

# solution <file> <content-file>: copy the reference solution file into WORK and the fixture's solution/ folder.
solution() {
  mkdir -p "$FIX/solution"
  sed "s/{{token}}/$TOKEN/g" "$2" > "$WORK/$1"
  cp "$2" "$FIX/solution/$1"
}

# GCP recordings: run with GCP_PROJECT=<project id>. rec_gcp puts the project into
# terraform.tfvars; on exit, every fixture written is redacted: the project ID,
# project number and gcloud account are replaced, so no real identifiers are committed.
rec_gcp() {
  : "${GCP_PROJECT:?set GCP_PROJECT to the project to record in}"
  GCP_NUMBER=$(gcloud projects describe "$GCP_PROJECT" --format='value(projectNumber)')
  GCP_ACCOUNT=$(gcloud config get-value account 2>/dev/null || true)
  sed -i "s/REPLACE-ME/$GCP_PROJECT/" terraform.tfvars
  trap redact EXIT
}
redact() {
  local f
  for f in "$FIX"/*; do
    [ -f "$f" ] || continue
    sed -i "s/$GCP_PROJECT/my-practice-project/g; s/$GCP_NUMBER/123456789012/g" "$f"
    [ -n "$GCP_ACCOUNT" ] && sed -i "s/$GCP_ACCOUNT/learner@example.com/g" "$f"
  done
  echo "redacted project, project number and account in $FIX"
}

# HCP Terraform recordings: run with HCP_ORG=<organization>. On exit, the organization
# name is replaced in every fixture written; delete_hcp_workspace removes the workspace.
rec_hcp() {
  : "${HCP_ORG:?set HCP_ORG to the HCP Terraform organization to record in}"
  HCP_TOKEN=$(python3 -c "import json,os;print(json.load(open(os.path.expanduser('~/.terraform.d/credentials.tfrc.json')))['credentials']['app.terraform.io']['token'])")
  trap redact_hcp EXIT
}
redact_hcp() {
  local f
  for f in "$FIX"/*; do [ -f "$f" ] && sed -i "s/$HCP_ORG/my-org/g" "$f"; done
  echo "redacted the organization name in $FIX"
}
delete_hcp_workspace() {
  curl -s -o /dev/null -w "delete workspace: HTTP %{http_code}\n" -X DELETE \
    -H "Authorization: Bearer $HCP_TOKEN" \
    "https://app.terraform.io/api/v2/organizations/$HCP_ORG/workspaces/$1"
}
