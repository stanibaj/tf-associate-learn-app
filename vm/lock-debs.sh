#!/bin/sh
# Writes vm/debs.lock: every Debian package the VM image adds to debian:trixie-slim
# (arm64), with its URL on snapshot.debian.org and SHA-256. Run it after changing
# PACKAGES, or the SNAPSHOT or DEBIAN_ARM64 arguments in the Dockerfile:
#   sh vm/lock-debs.sh
set -eu
cd "$(dirname "$0")/.."
SNAPSHOT=$(sed -n 's/^ARG SNAPSHOT=//p' Dockerfile)
DEBIAN_AMD64=$(sed -n 's/^ARG DEBIAN_AMD64=//p' Dockerfile)
DEBIAN_ARM64=$(sed -n 's/^ARG DEBIAN_ARM64=//p' Dockerfile)
PACKAGES="docker.io docker-cli containerd crun iptables docker-registry nano vim-tiny procps less"

id=$(docker create --platform linux/arm64 "$DEBIAN_ARM64" true)
mkdir -p vm/.lock
trap 'docker rm "$id" >/dev/null; rm -rf vm/.lock' EXIT
docker cp "$id:/var/lib/dpkg/status" vm/.lock/status

docker run --rm -i --platform linux/amd64 -e SNAPSHOT="$SNAPSHOT" -e PACKAGES="$PACKAGES" \
  -v "$PWD/vm/.lock:/in:ro" "$DEBIAN_AMD64" sh -eu -s > vm/debs.lock.new <<'IN'
rm -f /etc/apt/sources.list.d/*
printf 'deb http://snapshot.debian.org/archive/debian/%s trixie main\ndeb http://snapshot.debian.org/archive/debian-security/%s trixie-security main\n' "$SNAPSHOT" "$SNAPSHOT" > /etc/apt/sources.list
opts="-o APT::Architecture=arm64 -o APT::Architectures::=arm64 -o Dir::State::status=/in/status -o Acquire::Check-Valid-Until=false"
apt-get $opts -qq update >&2
apt-get $opts -qq -y --no-install-recommends --print-uris install $PACKAGES > /tmp/uris
# One line per package: SHA-256, URL, name, version, source package, source version.
while read -r url file _; do
  url=${url#\'}; url=${url%\'}
  name=${file%%_*}
  rest=${file#*_}
  version=$(printf %s "${rest%_*}" | sed 's/%3a/:/g')
  apt-cache $opts show "$name:arm64=$version" > /tmp/show 2>/dev/null || apt-cache $opts show "$name=$version" > /tmp/show
  sum=$(sed -n 's/^SHA256: //p' /tmp/show | head -1)
  source=$(sed -n 's/^Source: //p' /tmp/show | head -1)
  src=${source%% *}
  case $source in *'('*) sv=${source#*(}; sv=${sv%)} ;; *) sv=$version ;; esac
  echo "$sum $url $name $version ${src:-$name} $sv"
done < /tmp/uris | LC_ALL=C sort -k3
IN
mv vm/debs.lock.new vm/debs.lock
echo "$(wc -l < vm/debs.lock) packages locked" >&2
