output "bucket_url" {
  description = "The bucket's gs:// URL, from the module's url output."
  value       = module.bucket.url
}
