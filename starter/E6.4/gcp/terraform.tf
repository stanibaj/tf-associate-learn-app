terraform {
  required_version = "~> 1.12"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12"
    }
  }

  # TODO (after the first apply): add a backend "gcs" block here, with
  #   bucket = "tfstate-{{token}}"
  #   prefix = "e6-4"
  # A backend block can't use variables: write the values literally.
}
