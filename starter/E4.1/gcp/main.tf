resource "google_storage_bucket" "web" {
  name                        = "web-${var.owner}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = true

  labels = {
    greeting = var.greeting
  }
}
