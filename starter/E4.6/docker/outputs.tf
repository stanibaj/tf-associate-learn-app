output "network_name" {
  value = data.docker_network.shared.name
}

output "network_driver" {
  value = data.docker_network.shared.driver
}

output "container_label" {
  description = "Built with two functions: format() and upper()."
  value       = format("%s@%s", docker_container.web.name, upper(data.docker_network.shared.driver))
}
