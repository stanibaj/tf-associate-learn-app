variable "name" {
  description = "Container name."
  type        = string
}

variable "image_id" {
  description = "ID of the image to run."
  type        = string
}

variable "external_port" {
  description = "Port on this machine that serves the page."
  type        = number
}
