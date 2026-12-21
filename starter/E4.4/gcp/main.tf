resource "google_compute_network" "app" {
  name                    = "vpc-{{token}}"
  auto_create_subnetworks = false
}

resource "google_storage_bucket" "web" {
  name                        = "web-{{token}}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = true

  labels = {
    team = "blue"
    # This reference is an implicit dependency: the network is created first.
    network = google_compute_network.app.name
  }

  # TODO (later steps): lifecycle settings go here.
}

# The probe doesn't reference web, so Terraform could create both at once.
resource "google_storage_bucket" "probe" {
  name                        = "probe-{{token}}"
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  force_destroy               = true

  # TODO 1: make Terraform create the probe only after google_storage_bucket.web.
}
