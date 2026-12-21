# This configuration is broken on purpose. Don't fix anything by hand until
# the exercise asks you to: let the tools find the problems first.
resource "google_storage_bucket" "web" {
  name                        = "web-{{token}}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true

  lifecycle_rule {
    condition {
      age = 7
    }
    action {
      type = "Delete"
    }
  }
}

resource "google_storage_bucket_object" "index" {
  name    = "index.html"
  bucket  = google_storage_bucket.web.name
  content = "ok"
}
