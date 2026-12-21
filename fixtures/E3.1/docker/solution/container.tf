# Reference solution used to record the fixtures. Not shown in the app.
resource "docker_container" "web" {
  name  = "web-{{token}}"
  image = docker_image.nginx.image_id

  ports {
    internal = 80
    external = 8080
  }
}
