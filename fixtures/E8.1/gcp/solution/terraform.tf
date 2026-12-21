terraform {
  required_version = "~> 1.12"

  cloud {
    organization = "REPLACE-ME"

    workspaces {
      name = "{{token}}"
    }
  }
}
