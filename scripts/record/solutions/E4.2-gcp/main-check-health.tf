resource "google_storage_bucket" "web" {
  name                        = "web-{{token}}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = var.force_destroy

  lifecycle_rule {
    condition {
      age = var.retention_days
    }
    action {
      type = "Delete"
    }
  }

  lifecycle {
    precondition {
      condition     = !(var.environment == "prod" && var.force_destroy)
      error_message = "Never set force_destroy on a prod bucket."
    }
  }
}

resource "google_storage_bucket_object" "index" {
  name    = "index.html"
  bucket  = google_storage_bucket.web.name
  content = "ok"
}

check "site_ok" {
  data "google_storage_bucket_object_content" "page" {
    name   = "health.html"
    bucket = google_storage_bucket.web.name
  }

  assert {
    condition     = data.google_storage_bucket_object_content.page.content == "ok"
    error_message = "The page object is missing or does not say ok."
  }
}
