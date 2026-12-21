terraform {
  required_version = "~> 1.12"

  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 3.9"
    }
  }

  # TODO (after the first apply): add a backend "pg" block here, with
  #   conn_str = "postgres://postgres:practice-only@localhost:15432/terraform?sslmode=disable"
  # Practice credentials only: in real use, pass them with the PG_CONN_STR
  # environment variable or -backend-config, never in code.
}
