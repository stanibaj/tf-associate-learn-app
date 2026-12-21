# TODO: add a google_storage_bucket resource with the local name "web" that
#   - is named "web-{{token}}"
#   - is in location "US-CENTRAL1"
#   - has uniform_bucket_level_access = true
#   - has a label owner = "{{token}}"

# A small object in the bucket. Its bucket argument refers to the bucket's
# name attribute: an implicit dependency.
resource "google_storage_bucket_object" "index" {
  name         = "index.html"
  bucket       = google_storage_bucket.web.name
  content      = "<h1>Hello from {{token}}</h1>"
  content_type = "text/html"
}
