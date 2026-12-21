# terraform_data is built into Terraform: no provider and no cloud account needed.
# That matters here, because the plan and apply run on HCP Terraform's servers,
# which can't reach Docker on your machine or use your gcloud login.
resource "terraform_data" "greeting" {
  input = "hello from {{token}}"
}

output "greeting" {
  value = terraform_data.greeting.output
}
