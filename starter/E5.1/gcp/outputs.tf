output "urls" {
  description = "One URL per module instance."
  value       = [module.blue.url, module.green.url]
}
