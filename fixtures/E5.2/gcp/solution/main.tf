module "bucket" {
  source  = "terraform-google-modules/cloud-storage/google//modules/simple_bucket"
  version = "~> 12.4"

  name          = "web-{{token}}"
  project_id    = var.project_id
  location      = "US-CENTRAL1"
  force_destroy = true
}
