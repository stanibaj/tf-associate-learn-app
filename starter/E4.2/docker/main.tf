resource "docker_image" "nginx" {
  name         = var.image
  keep_locally = true
}

resource "docker_container" "web" {
  name  = "web-{{token}}"
  image = docker_image.nginx.image_id

  ports {
    internal = 80
    external = var.external_port
  }

  # TODO 2: add a lifecycle block with a precondition that fails when var.image
  # ends with ":latest" (hint: the endswith function), with
  # error_message = "Pin the image to a version tag, not latest."
}

# TODO 3 (later, after the first apply): add a check block named "web_responds". Inside it:
#   - a data "http" "web" block with url = "http://localhost:${var.external_port}/health"
#   - an assert whose condition is that data.http.web.status_code equals 200,
#     with error_message = "nginx did not answer with HTTP 200."
