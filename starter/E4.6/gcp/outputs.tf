output "network_name" {
  value = data.google_compute_network.shared.name
}

output "subnet_range" {
  value = google_compute_subnetwork.web.ip_cidr_range
}

output "subnet_label" {
  description = "Built with two functions: format() and upper()."
  value       = format("%s@%s", google_compute_subnetwork.web.name, upper(google_compute_subnetwork.web.region))
}
