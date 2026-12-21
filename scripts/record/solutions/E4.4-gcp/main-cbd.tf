resource "google_compute_network" "app" {
  name                    = "vpc-{{token}}"
  auto_create_subnetworks = false
}

resource "google_storage_bucket" "web" {
  name                        = "web-{{token}}"
  location                    = "US-EAST1"
  uniform_bucket_level_access = true
  force_destroy               = true

  labels = {
    team = "green"
    # This reference is an implicit dependency: the network is created first.
    network = google_compute_network.app.name
  }

  lifecycle {
    ignore_changes        = [labels]
    create_before_destroy = true
  }
}

# The probe doesn't reference web, so Terraform could create both at once.
resource "google_storage_bucket" "probe" {
  name                        = "probe-{{token}}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = true

  depends_on = [google_storage_bucket.web]
}
