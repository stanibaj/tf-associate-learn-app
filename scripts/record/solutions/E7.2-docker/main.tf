# This configuration is broken on purpose. Don't fix anything by hand until
# the exercise asks you to: let the tools find the problems first.
resource "docker_image" "nginx" {
  name         = "nginx:stable-alpine"
  keep_locally = true
}

resource "docker_container" "web" {
  name  = "web-{{token}}"
  image = docker_image.nginx.image_id

  ports {
    internal = 80
    external = 8080
  }
}
