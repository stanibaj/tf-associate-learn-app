resource "google_storage_bucket" "web" {
  name                        = "web-{{token}}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = true
}

resource "google_storage_bucket_object" "config" {
  name    = "config.env"
  bucket  = google_storage_bucket.web.name
  content = "API_KEY=${var.api_key}"
}
