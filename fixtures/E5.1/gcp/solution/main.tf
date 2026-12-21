module "blue" {
  source = "./modules/site"

  name     = "blue-{{token}}"
  location = "US-CENTRAL1"
}

module "green" {
  source = "./modules/site"

  name     = "green-{{token}}"
  location = "US-EAST1"
}
