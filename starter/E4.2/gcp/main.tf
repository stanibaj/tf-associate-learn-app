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

  # TODO 2: add a lifecycle block with a precondition that fails when
  # var.environment is "prod" and var.force_destroy is true, with
  # error_message = "Never set force_destroy on a prod bucket."
}

resource "google_storage_bucket_object" "index" {
  name    = "index.html"
  bucket  = google_storage_bucket.web.name
  content = "ok"
}

# TODO 3 (later, after the first apply): add a check block named "site_ok". Inside it:
#   - a data "google_storage_bucket_object_content" "page" block that reads the
#     object named "health.html" from google_storage_bucket.web.name
#   - an assert whose condition is that its content equals "ok", with
#     error_message = "The page object is missing or does not say ok."
