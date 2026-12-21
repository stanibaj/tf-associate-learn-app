output "api_key_used" {
  description = "The API key the container was started with."
  value       = var.api_key
  sensitive   = true
}
