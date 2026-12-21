variable "external_port" {
  description = "Port on this machine that serves the nginx page."
  type        = number
  default     = 8080

  # TODO 1: add a validation block. Allow only ports from 8000 to 8999, with
  # error_message = "external_port must be between 8000 and 8999."
}

variable "image" {
  description = "Container image to run, with a tag."
  type        = string
  default     = "nginx:stable-alpine"
}
