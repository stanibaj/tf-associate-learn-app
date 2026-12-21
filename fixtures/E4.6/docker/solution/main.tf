resource "docker_image" "nginx" {
  name         = "nginx:stable-alpine"
  keep_locally = true
}

data "docker_network" "shared" {
  name = "shared-{{token}}"
}

resource "docker_container" "web" {
  name  = "web-{{token}}"
  image = docker_image.nginx.image_id

  networks_advanced {
    name = data.docker_network.shared.name
  }
}
