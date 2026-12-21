data "google_compute_network" "shared" {
  name = "shared-{{token}}"
}

resource "google_compute_subnetwork" "web" {
  name          = "web-{{token}}"
  region        = "us-central1"
  network       = data.google_compute_network.shared.id
  ip_cidr_range = cidrsubnet("10.0.0.0/16", 8, 2)
}
