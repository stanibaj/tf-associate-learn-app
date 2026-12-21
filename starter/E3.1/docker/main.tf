provider "docker" {}

resource "docker_image" "nginx" {
  name = "nginx:stable-alpine"
}

# TODO: add a docker_container resource named "web" that
#   - is called "web-{{token}}"
#   - runs the image above (reference docker_image.nginx, don't repeat the name)
#   - publishes container port 80 on host port 8080
