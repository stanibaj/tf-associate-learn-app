module "blue" {
  source = "./modules/site"

  name     = "blue-{{token}}"
  location = "US-CENTRAL1"
}

# TODO: call the same module a second time as module "green", with the name
# "green-{{token}}" and location "US-EAST1".
