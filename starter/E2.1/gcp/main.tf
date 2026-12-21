# Nothing is created in this exercise: init downloads providers, it doesn't apply.
resource "google_storage_bucket" "web" {
  name     = "web-{{token}}"
  location = "US-CENTRAL1"
}
