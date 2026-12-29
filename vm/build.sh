#!/bin/bash
# Turns the arm64 Debian root file system in /rootfs into the VM image in /out/vm.
# Runs in the Dockerfile's vm-build stage on the build machine's own architecture:
# it only unpacks and copies arm64 files, it never runs them.
set -euo pipefail
export LC_ALL=C
epoch=1700000000   # every file in the image gets this time, so builds repeat
dl=/downloads r=/rootfs
out=/out/vm
mkdir -p "$out/sources" /tmp/work

# Debian packages (debs.lock), unpacked without their maintainer scripts.
for deb in "$dl"/debs/*.deb; do
	dpkg-deb --fsys-tarfile "$deb" | tar -x -C "$r" --keep-directory-symlink
done

cp -a /src/rootfs/. "$r/"
chmod 755 "$r/usr/local/sbin/kw-init" "$r/usr/local/sbin/practice-boot" "$r/usr/local/bin/practice-save" "$r/usr/local/bin/terraform" "$r/usr/local/libexec/kw-docker-runtime"

# What the skipped maintainer scripts (update-alternatives) would have linked.
ln -sf vim.tiny "$r/usr/bin/vi"
ln -sf /usr/bin/nano "$r/usr/bin/editor"
ln -sf /usr/bin/less "$r/usr/bin/pager"
for t in iptables ip6tables; do
	for s in "" -save -restore; do ln -sf "$t-nft$s" "$r/usr/sbin/$t$s"; done
done
mkdir -p "$r/var/lib/docker" "$r/var/log"

# The ordinary user: in the group docker, so docker needs no sudo.
echo 'docker:x:990:user' >> "$r/etc/group"
echo 'docker:!::user' >> "$r/etc/gshadow"
echo 'user:x:1000:' >> "$r/etc/group"
echo 'user:!::' >> "$r/etc/gshadow"
echo 'user:x:1000:1000:user:/home/user:/bin/bash' >> "$r/etc/passwd"
echo 'user:!:19675:0:99999:7:::' >> "$r/etc/shadow"
cp -a "$r/etc/skel/." "$r/home/user/"
chown -R 1000:1000 "$r/home/user"
echo practice > "$r/etc/hostname"
printf '127.0.0.1\tlocalhost\n127.0.1.1\tpractice\n' > "$r/etc/hosts"

# Terraform and the provider mirror (unpacked layout, so init only links it).
mkdir -p /tmp/work/terraform
unzip -q "$dl/terraform.zip" -d /tmp/work/terraform
# Behind a wrapper (rootfs/usr/local/bin/terraform).
install -D -m 755 /tmp/work/terraform/terraform "$r/usr/local/libexec/terraform"
mirror() { # ZIP NAMESPACE/TYPE VERSION
	local d="$r/usr/share/terraform/providers/registry.terraform.io/$2/$3/linux_arm64"
	mkdir -p "$d"
	unzip -q "$dl/$1" -d "$d"
	chmod 755 "$d"/terraform-provider-*
}
mirror provider-docker.zip kreuzwerker/docker 3.9.0
mirror provider-http.zip hashicorp/http 3.6.3

# Licence texts for the page, before the documentation is dropped.
python3 -I /src/assemble.py registry "$r/srv/registry"
python3 -I /src/assemble.py licenses "$r" /tmp/work/licenses.txt
rm -rf "$r/usr/share/man"
find "$r/usr/share/doc" -mindepth 2 ! -name copyright -delete
rm -rf "$r/var/cache/apt" "$r/var/lib/apt/lists" "$r/var/cache/ldconfig/aux-cache"
rm -f "$r/var/log/"*.log "$r/.dockerenv"

mkfs.erofs -zzstd,6 -C65536 -x-1 -T$epoch -U 6f1f4c0e-3b0a-4c57-9c53-7d1a3e2b9a10 -L kwroot \
	/tmp/work/rootfs.erofs "$r" >/dev/null
fsck.erofs /tmp/work/rootfs.erofs >/dev/null

python3 -I /src/assemble.py publish /tmp/work "$out"
find /out -exec touch -h -d "@$epoch" {} +
