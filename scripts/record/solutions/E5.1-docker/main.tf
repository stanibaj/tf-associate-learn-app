resource "docker_image" "nginx" {
  name         = "nginx:stable-alpine"
  keep_locally = true
}

module "blue" {
  source = "./modules/web"

  name          = "blue-{{token}}"
  image_id      = docker_image.nginx.image_id
  external_port = 8081
}

module "green" {
  source = "./modules/web"

  name          = "green-{{token}}"
  image_id      = docker_image.nginx.image_id
  external_port = 8082
}
