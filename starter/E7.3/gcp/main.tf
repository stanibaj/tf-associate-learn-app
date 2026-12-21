locals {
  # One location per workspace; any other workspace gets US-CENTRAL1.
  locations = {
    dev  = "US-CENTRAL1"
    prod = "US-EAST1"
  }
}

resource "google_storage_bucket" "web" {
  name                        = "web-${terraform.workspace}-{{token}}"
  location                    = lookup(local.locations, terraform.workspace, "US-CENTRAL1")
  uniform_bucket_level_access = true
  force_destroy               = true
}
