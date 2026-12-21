resource "docker_container" "this" {
  name  = var.name
  image = var.image_id

  ports {
    internal = 80
    external = var.external_port
  }
}
