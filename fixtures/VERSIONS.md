# Versions used to record fixtures

| Tool | Version |
| --- | --- |
| Terraform | 1.12.2 linux_amd64 (`tools/terraform`) |
| kreuzwerker/docker provider | 3.9.0 (constraint `~> 3.9`) |
| Docker Engine | 29.10.2 |
| nginx image | `nginx:stable-alpine` as pulled on 2026-12-21 |

Each `fixtures/<id>/<provider>/meta.json` holds the token used for that recording.
`solution/` folders hold the reference configs used to produce the passing
outputs; they are not shown in the app. `fixtures/engine/` holds outputs used
only by the engine unit tests (nested modules, import and forget).

To re-record after an upgrade: render the starter with
`scripts/render-starter.sh <id> <provider> <token> <dir>`, run the steps, save
each paste as `<pasteId>.pass.<json|txt>` (and realistic failures as
`<pasteId>.fail-<reason>.<ext>`), then run `npm test`.
