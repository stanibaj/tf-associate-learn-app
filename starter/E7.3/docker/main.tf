locals {
  # One port per workspace; any other workspace gets 8085.
  ports = {
    dev  = 8083
    prod = 8084
  }
}

resource "docker_image" "nginx" {
  name         = "nginx:stable-alpine"
  keep_locally = true
}

resource "docker_container" "web" {
  name  = "web-${terraform.workspace}-{{token}}"
  image = docker_image.nginx.image_id

  ports {
    internal = 80
    external = lookup(local.ports, terraform.workspace, 8085)
  }
}
