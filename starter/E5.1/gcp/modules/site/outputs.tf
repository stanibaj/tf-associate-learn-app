output "url" {
  description = "Where the page object lives (readable by you; the bucket is not public)."
  value       = "https://storage.googleapis.com/${google_storage_bucket.this.name}/${google_storage_bucket_object.index.name}"
}
