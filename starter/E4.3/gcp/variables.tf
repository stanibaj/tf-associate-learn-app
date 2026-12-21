variable "project_id" {
  description = "Your GCP project ID. Set it in terraform.tfvars."
  type        = string

  validation {
    condition     = var.project_id != "REPLACE-ME"
    error_message = "Set project_id in terraform.tfvars to your own GCP project ID."
  }
}

variable "count_names" {
  description = "Names for the buckets created with count."
  type        = list(string)
}

variable "each_names" {
  description = "Names for the buckets created with for_each."
  type        = list(string)
}
