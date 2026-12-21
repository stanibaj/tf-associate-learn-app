resource "docker_image" "nginx" {
  name         = "nginx:stable-alpine"
  keep_locally = true
}

removed {
  from = docker_container.app

  lifecycle {
    destroy = false
  }
}
