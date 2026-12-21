resource "docker_image" "nginx" {
  name         = "nginx:stable-alpine"
  keep_locally = true
}

resource "docker_network" "app" {
  name = "net-{{token}}"
}

resource "docker_container" "web" {
  name     = "web-{{token}}"
  image    = docker_image.nginx.image_id
  hostname = "v2"

  # This reference is an implicit dependency: the network is created first.
  networks_advanced {
    name = docker_network.app.name
  }

  labels {
    label = "team"
    value = "green"
  }

  lifecycle {
    ignore_changes        = [labels]
    create_before_destroy = true
  }
}

# The probe doesn't reference web, so Terraform could create both at once.
resource "docker_container" "probe" {
  name    = "probe-{{token}}"
  image   = docker_image.nginx.image_id
  command = ["sleep", "3600"]

  depends_on = [docker_container.web]
}
