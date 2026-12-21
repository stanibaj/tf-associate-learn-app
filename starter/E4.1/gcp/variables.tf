variable "greeting" {
  description = "Greeting set as a bucket label; used to test variable precedence"
  type        = string
  default     = "from-default"
}

variable "owner" {
  description = "Attempt token, used in names and labels"
  type        = string
}

variable "project_id" {
  description = "Your GCP project ID. Set it in terraform.tfvars."
  type        = string

  validation {
    condition     = var.project_id != "REPLACE-ME"
    error_message = "Set project_id in terraform.tfvars to your own GCP project ID."
  }
}
