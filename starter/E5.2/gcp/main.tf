# TODO: call the registry module "simple_bucket" as module "bucket":
#   source     = "terraform-google-modules/cloud-storage/google//modules/simple_bucket"
#   version    = any 12.x release from 12.4 on, but never 13.0
# with these inputs:
#   name          = "web-{{token}}"
#   project_id    = var.project_id
#   location      = "US-CENTRAL1"
#   force_destroy = true
