variable "project_id" {
  description = "Your GCP project ID. Set it in terraform.tfvars."
  type        = string

  validation {
    condition     = var.project_id != "REPLACE-ME"
    error_message = "Set project_id in terraform.tfvars to your own GCP project ID."
  }
}
