variable "project_id" {
  description = "Your GCP project ID. Set it in terraform.tfvars."
  type        = string

  validation {
    condition     = var.project_id != "REPLACE-ME"
    error_message = "Set project_id in terraform.tfvars to your own GCP project ID."
  }
}

variable "retention_days" {
  description = "Days before objects in the bucket are deleted."
  type        = number
  default     = 7

  validation {
    condition     = var.retention_days >= 1 && var.retention_days <= 30
    error_message = "retention_days must be between 1 and 30."
  }
}

variable "environment" {
  description = "dev or prod."
  type        = string
  default     = "dev"
}

variable "force_destroy" {
  description = "Let terraform destroy delete the bucket even when it holds objects."
  type        = bool
  default     = true
}
