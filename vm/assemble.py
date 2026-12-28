"""The parts of the VM image build that are easier in Python. See build.sh."""

import hashlib
import json
import pathlib
import re
import shutil
import sys
import urllib.parse
import zipfile

DL = pathlib.Path("/downloads")
SRC = pathlib.Path("/src")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def registry(root):
    """A read-only Docker registry holding nginx:stable-alpine, as docker-registry stores one."""
    base = pathlib.Path(root) / "docker/registry/v2"
    repo = base / "repositories/library/nginx"
    manifest = (DL / "nginx/manifest.json").read_bytes()
    m = json.loads(manifest)
    mdigest = sha(manifest)

    def blob(data):
        h = sha(data)
        d = base / "blobs/sha256" / h[:2] / h
        d.mkdir(parents=True, exist_ok=True)
        (d / "data").write_bytes(data)
        return h

    def link(path, h):
        path.mkdir(parents=True, exist_ok=True)
        (path / "link").write_text("sha256:" + h)

    blob(manifest)
    for entry in [m["config"], *m["layers"]]:
        h = blob((DL / "nginx" / entry["digest"].split(":")[1]).read_bytes())
        link(repo / "_layers/sha256" / h, h)
    link(repo / "_manifests/revisions/sha256" / mdigest, mdigest)
    link(repo / "_manifests/tags/stable-alpine/current", mdigest)
    link(repo / "_manifests/tags/stable-alpine/index/sha256" / mdigest, mdigest)


def stanzas(text):
    for block in text.split("\n\n"):
        fields = dict(re.findall(r"^([A-Za-z][\w-]*): (.*)$", block, re.M))
        if "Package" in fields:
            yield fields


def debian_packages(root):
    """name -> (version, source package, source version): the base image plus debs.lock."""
    out = {}
    for f in stanzas((root / "var/lib/dpkg/status").read_text()):
        source = re.match(r"(\S+)(?: \((.+)\))?", f.get("Source", f["Package"]))
        out[f["Package"]] = (f["Version"], source[1], source[2] or f["Version"])
    for line in (SRC / "debs.lock").read_text().split("\n"):
        if line:
            _, _, name, version, src, src_version = line.split()
            out[name] = (version, src, src_version)
    return out


def spdx(expression):
    """The SPDX texts that cover an Alpine licence field."""
    names = {p.name.removeprefix("spdx-").removesuffix(".txt") for p in DL.glob("spdx-*.txt")}
    words = re.sub(r"2-clause BSD-like license", "BSD-2-Clause", expression)
    words = words.replace("Public-Domain", "").replace("Public Domain", "")
    ids = [w for w in re.split(r"\s+|[()]", words) if w and w not in ("AND", "OR", "custom")]
    missing = [i for i in ids if i not in names]
    if missing:
        sys.exit(f"no licence text for {missing}: add it to vm/downloads.lock")
    return ids


def licenses(root, out):
    root = pathlib.Path(root)
    parts = [
        "THIRD-PARTY SOFTWARE IN THE BROWSER VM",
        "",
        "Each component below is listed with its version, licence and source.",
        "Source served from this site (GPL-2.0 kernel and BusyBox) is in manifest.json under \"sources\".",
    ]

    def section(title, *lines):
        parts.extend(["", "=" * 78, title, "=" * 78, *lines])

    def file(name):
        return (DL / name).read_text(errors="replace")

    sources = {p: f"sources/{hashed(p, DL / p)}" for p in SOURCES}
    section(
        "Linux kernel 7.3.8 (in unkernel.wasm) - GPL-2.0-only",
        "Source: the kernel.org tarball plus unkernel's patches (kernel/patches/linux);",
        "the configuration is kw_defconfig, added by wasm-add-kw_defconfig.patch, and",
        "kernel/build.sh in the unkernel tarball builds it.",
        f"  /vm/{sources['linux-7.3.8.tar.xz']}",
        f"  /vm/{sources['unkernel-8c60aa6.tar.gz']}",
        "Licence text: see GPL-2.0-only below.",
    )
    section(
        "unkernel 0.3.0-261211-8c60aa6 (kernel, emulator, guest tools, JavaScript SDK)",
        "GPL-2.0-or-later; the SDK is MIT.",
        "Source: https://github.com/pithings/unkernel/tree/8c60aa603a3e57e385b2abc7217702faf9a6cf81",
        f"  /vm/{sources['unkernel-8c60aa6.tar.gz']}",
        "Its LICENSE-MIT and THIRD-PARTY.md (which covers virgl.wasm and kwvk-naga.wasm):",
        "",
        file("unkernel.LICENSE-MIT"),
        file("unkernel.THIRD-PARTY.md"),
    )
    section(
        "BusyBox 1.37.0 (Alpine busybox-static 1.37.0-r32, in unkernel.wasm) - GPL-2.0-only",
        "Source: the BusyBox release and Alpine's patches and configuration:",
        f"  /vm/{sources['busybox-1.37.0.tar.bz2']}",
        f"  /vm/{sources['busybox-alpine-1.37.0-r32.tar.gz']}",
        "  https://gitlab.alpinelinux.org/alpine/aports/-/tree/b52cea3aa8201f39769a614bd1a3d422eafc8a1c/main/busybox",
    )
    for name, version, zipname, licence, url in (
        ("Terraform", "1.12.2", "terraform.zip", "Business Source License 1.1", "https://github.com/hashicorp/terraform/tree/v1.12.2"),
        ("terraform-provider-docker", "3.9.0", "provider-docker.zip", "MPL-2.0", "https://github.com/kreuzwerker/terraform-provider-docker/tree/v3.9.0"),
        ("terraform-provider-http", "3.6.3", "provider-http.zip", "MPL-2.0", "https://github.com/hashicorp/terraform-provider-http/tree/v3.6.3"),
    ):
        with zipfile.ZipFile(DL / zipname) as z:
            found = [n for n in z.namelist() if n.upper().startswith("LICENSE")]
            text = z.read(found[0]).decode() if found else file("spdx-MPL-2.0.txt")
        section(f"{name} {version} - {licence}", f"Source: {url}", "", text)

    section("nginx:stable-alpine image (linux/arm64): its packages", "Licence texts follow the list.")
    used = set()
    for block in (DL / "nginx-apk-installed").read_text().split("\n\n"):
        f = dict(line.split(":", 1) for line in block.split("\n") if ":" in line)
        if "P" not in f:
            continue
        used.update(spdx(f["L"]))
        if f["o"] == "nginx":
            url = f"https://github.com/nginx/nginx/tree/release-{f['V'].split('-')[0]} (packaged by https://github.com/nginx/pkg-oss)"
        elif f["o"].startswith("nginx-module-"):
            url = "https://github.com/nginx/pkg-oss"
        else:
            url = f"https://gitlab.alpinelinux.org/alpine/aports/-/tree/{f['c']}/main/{f['o']}"
        parts.append(f"{f['P']} {f['V']} - {f['L']}\n  {url}")
    section("nginx - copyright and licence", file("nginx.LICENSE"))
    for i in sorted(used):
        section(i, file(f"spdx-{i}.txt"))

    section("Debian 13 packages: the root file system", "Each with Debian's copyright file.")
    common = root / "usr/share/common-licenses"
    for name, (version, src, src_version) in sorted(debian_packages(root).items()):
        url = f"https://snapshot.debian.org/package/{urllib.parse.quote(src)}/{urllib.parse.quote(src_version)}/"
        copyright_file = root / "usr/share/doc" / name / "copyright"
        if not copyright_file.exists():
            sys.exit(f"{name}: no copyright file")
        section(f"{name} {version}", f"Source: {url}", "", copyright_file.read_text(errors="replace"))
    for text in sorted(common.iterdir()):
        if not text.is_symlink():
            section(f"/usr/share/common-licenses/{text.name}", text.read_text(errors="replace"))
    section("GPL-2.0-only", file("spdx-GPL-2.0-only.txt"))
    pathlib.Path(out).write_text("\n".join(parts) + "\n")


SOURCES = [
    "linux-7.3.8.tar.xz",
    "unkernel-8c60aa6.tar.gz",
    "busybox-1.37.0.tar.bz2",
    "busybox-alpine-1.37.0-r32.tar.gz",
]


def hashed(name, path):
    """linux.tar.xz -> linux.<first 16 of SHA-256>.tar.xz (docker/nginx.conf caches these for good)."""
    with open(path, "rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()[:16]
    stem, ext = re.match(r"(.*?)((?:\.tar)?\.[a-z0-9]+)$", name).groups()
    return f"{stem}.{digest}{ext}"


def publish(work, out):
    work, out = pathlib.Path(work), pathlib.Path(out)

    def put(src, name, folder=""):
        target = out / folder / hashed(name, src)
        shutil.copyfile(src, target)
        return {"name": str(target.relative_to(out)), "size": target.stat().st_size}

    rootfs = put(work / "rootfs.erofs", "rootfs.erofs")
    manifest = {
        "rootfs": rootfs,
        # The most a learner's browser downloads from /vm/ (it reads the image in ranges, as needed).
        "totalBytes": rootfs["size"],
        "sources": [put(DL / name, name, "sources") for name in SOURCES],
        "licenses": "licenses.txt",
    }
    shutil.copyfile(work / "licenses.txt", out / "licenses.txt")
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    {"registry": registry, "licenses": licenses, "publish": publish}[sys.argv[1]](*sys.argv[2:])
