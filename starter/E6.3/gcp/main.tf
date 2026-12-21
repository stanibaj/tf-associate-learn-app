resource "google_storage_bucket" "logs" {
  name                        = "logs-{{token}}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = true
}

resource "google_storage_bucket" "web" {
  name                        = "web-{{token}}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = true

  labels = {
    owner = "{{token}}"
  }
}
