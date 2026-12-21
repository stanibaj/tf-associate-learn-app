resource "docker_image" "nginx" {
  name         = "nginx:stable-alpine"
  keep_locally = true
}

# TODO: add a data "docker_network" "shared" block that reads the network named
# "shared-{{token}}", which you create outside Terraform.

resource "docker_container" "web" {
  name  = "web-{{token}}"
  image = docker_image.nginx.image_id

  networks_advanced {
    name = data.docker_network.shared.name
  }
}
