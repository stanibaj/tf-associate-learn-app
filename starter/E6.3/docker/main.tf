provider "docker" {}

resource "docker_image" "nginx" {
  name = "nginx:stable-alpine"
}

resource "docker_container" "web" {
  name  = "web-{{token}}"
  image = docker_image.nginx.image_id

  ports {
    internal = 80
    external = 8080
  }

  labels {
    label = "owner"
    value = "{{token}}"
  }
}
