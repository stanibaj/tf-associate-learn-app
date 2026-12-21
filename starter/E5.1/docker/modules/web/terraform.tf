# A child module declares the providers it uses, so Terraform knows the source.
terraform {
  required_providers {
    docker = {
      source = "kreuzwerker/docker"
    }
  }
}
