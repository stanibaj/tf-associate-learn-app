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

# TODO: call the same module a second time as module "green", with the name
# "green-{{token}}", the same image, and external port 8082.
