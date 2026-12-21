provider "docker" {}

resource "docker_image" "nginx" {
  name = "nginx:stable-alpine"
}

resource "docker_container" "web" {
  name  = "web-${var.owner}"
  image = docker_image.nginx.image_id

  labels {
    label = "greeting"
    value = var.greeting
  }
}
