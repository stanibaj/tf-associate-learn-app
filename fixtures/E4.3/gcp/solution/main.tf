# One bucket per name, addressed by position: by_count[0], by_count[1], ...
resource "google_storage_bucket" "by_count" {
  count = length(var.count_names)

  name                        = "count-{{token}}-${var.count_names[count.index]}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = true
}

resource "google_storage_bucket" "by_key" {
  for_each = toset(var.each_names)

  name                        = "each-{{token}}-${each.key}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = true
}
