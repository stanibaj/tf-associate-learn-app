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

# TODO: add resource "docker_container" "by_key" that creates one container per
# name in var.each_names with for_each (hint: for_each needs a set or a map, so
# wrap the list in toset()). Name each container "each-{{token}}-<name>",
# using each.key, and use the same image as by_count.
