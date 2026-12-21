resource "docker_image" "nginx" {
  name         = "nginx:stable-alpine"
  keep_locally = true
}

resource "docker_container" "app" {
  name  = "web-{{token}}"
  image = docker_image.nginx.image_id
}

moved {
  from = docker_container.web
  to   = docker_container.app
}
