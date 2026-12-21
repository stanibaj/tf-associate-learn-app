terraform {
  required_version = "~> 1.12"

  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 3.9"
    }
  }

  backend "pg" {
    conn_str = "postgres://postgres:practice-only@localhost:15432/terraform?sslmode=disable"
  }
}
