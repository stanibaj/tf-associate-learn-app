# One bucket per name, addressed by position: by_count[0], by_count[1], ...
resource "google_storage_bucket" "by_count" {
  count = length(var.count_names)

  name                        = "count-{{token}}-${var.count_names[count.index]}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = true
}

# TODO: add resource "google_storage_bucket" "by_key" that creates one bucket per
# name in var.each_names with for_each (hint: for_each needs a set or a map, so
# wrap the list in toset()). Name each bucket "each-{{token}}-<name>", using
# each.key, with the same location and settings as by_count.
