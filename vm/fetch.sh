#!/bin/bash
# Downloads and checks everything the VM image is made of, into /downloads.
# Dockerfile stage vm-downloads.
set -euo pipefail
cd /downloads
mkdir -p debs nginx
fetch() { # SHA256 FILE URL
	curl -sfL --retry 8 --retry-delay 5 --retry-all-errors -o "$2" "$3"
	echo "$1  $2" | sha256sum -c --quiet -
}
while read -r sum name url; do fetch "$sum" "$name" "$url"; done < /src/downloads.lock
while read -r sum url name _; do fetch "$sum" "debs/$name.deb" "$url"; done < /src/debs.lock

# nginx:stable-alpine as registry blobs: every one is named by its own SHA-256.
repo=https://registry-1.docker.io/v2/library/nginx
token=$(curl -sfL --retry 5 --retry-all-errors 'https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/nginx:pull' |
	python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])')
registry() { # DIGEST FILE KIND
	curl -sfL --retry 5 --retry-all-errors -H "Authorization: Bearer $token" \
		-H 'Accept: application/vnd.oci.image.manifest.v1+json' -o "$2" "$repo/$3/$1"
	echo "${1#sha256:}  $2" | sha256sum -c --quiet -
}
registry "$1" nginx/manifest.json manifests
python3 -c 'import json; m = json.load(open("nginx/manifest.json")); print("\n".join(e["digest"] for e in [m["config"], *m["layers"]]))' |
	while read -r d; do registry "$d" "nginx/${d#sha256:}" blobs; done

# The unkernel package's own notices, from its source archive.
for f in LICENSE-MIT THIRD-PARTY.md; do
	tar -xzOf unkernel-8c60aa6.tar.gz --wildcards "*/$f" > "unkernel.$f"
done
