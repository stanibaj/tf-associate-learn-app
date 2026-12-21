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

  lifecycle {
    precondition {
      condition     = !endswith(var.image, ":latest")
      error_message = "Pin the image to a version tag, not latest."
    }
  }
}

check "web_responds" {
  data "http" "web" {
    url = "http://localhost:${var.external_port}/health"
  }

  assert {
    condition     = data.http.web.status_code == 200
    error_message = "nginx did not answer with HTTP 200."
  }
}
