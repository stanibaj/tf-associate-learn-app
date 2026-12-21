variable "external_port" {
  description = "Port on this machine that serves the nginx page."
  type        = number
  default     = 8080

  validation {
    condition     = var.external_port >= 8000 && var.external_port <= 8999
    error_message = "external_port must be between 8000 and 8999."
  }
}

variable "image" {
  description = "Container image to run, with a tag."
  type        = string
  default     = "nginx:stable-alpine"
}
