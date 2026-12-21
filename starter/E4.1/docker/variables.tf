variable "greeting" {
  description = "Greeting set as a container label; used to test variable precedence"
  type        = string
  default     = "from-default"
}

variable "owner" {
  description = "Attempt token, used in names and labels"
  type        = string
}
