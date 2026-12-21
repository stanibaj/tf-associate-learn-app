variable "count_names" {
  description = "Names for the containers created with count."
  type        = list(string)
}

variable "each_names" {
  description = "Names for the containers created with for_each."
  type        = list(string)
}
