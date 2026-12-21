# Nothing is created in this exercise: init downloads providers, it doesn't apply.
resource "docker_image" "nginx" {
  name         = "nginx:stable-alpine"
  keep_locally = true
}
