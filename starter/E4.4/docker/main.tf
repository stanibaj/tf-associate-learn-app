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
  hostname = "v1"

  # This reference is an implicit dependency: the network is created first.
  networks_advanced {
    name = docker_network.app.name
  }

  labels {
    label = "team"
    value = "blue"
  }

  # TODO (later steps): lifecycle settings go here.
}

# The probe doesn't reference web, so Terraform could create both at once.
resource "docker_container" "probe" {
  name    = "probe-{{token}}"
  image   = docker_image.nginx.image_id
  command = ["sleep", "3600"]

  # TODO 1: make Terraform create the probe only after docker_container.web.
}
