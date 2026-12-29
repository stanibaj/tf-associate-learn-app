/** Shared parts of every GCP variant. */
export const GCP_PREREQS = [
  'A GCP project with billing enabled, where you may create Cloud Storage buckets and VPC networks. Everything is destroyed at the end; empty buckets and networks cost nothing',
  'Application Default Credentials: run `gcloud auth application-default login` once',
  'Your project ID in `terraform.tfvars` (the starter has a placeholder; `gcloud config get-value project` prints yours)',
  'The same project set for the `gcloud` commands, which don’t read `terraform.tfvars`: if you use the gcloud CLI, run `gcloud config set project YOUR_PROJECT_ID` once',
  'Terraform 1.12 (`terraform version`)',
];
