resource "docker_image" "nginx" {
  name         = "nginx:stable-alpine"
  keep_locally = true
}

# One container per name, addressed by position: by_count[0], by_count[1], ...
resource "docker_container" "by_count" {
  count = length(var.count_names)

  name  = "count-{{token}}-${var.count_names[count.index]}"
  image = docker_image.nginx.image_id
}

resource "docker_container" "by_key" {
  for_each = toset(var.each_names)

  name  = "each-{{token}}-${each.key}"
  image = docker_image.nginx.image_id
}
