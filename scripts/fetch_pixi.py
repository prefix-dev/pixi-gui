#!/usr/bin/env python3
"""Download the pixi executable which gets bundled with the installer builds.

The release matches the `pixi_api` crate the apps are built against. The executable ends up
in `crates/pixi-gui/binaries/pixi-<target triple>[.exe]`, which is where Tauri expects
external binaries (see `bundle.externalBin` in `crates/pixi-gui/installer`).
"""

import argparse
import hashlib
import io
import re
import subprocess
import tarfile
import tomllib
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

BINARIES_DIR = Path("crates/pixi-gui/binaries")
PIXI_REPO_URL = "https://github.com/prefix-dev/pixi"
PIXI_RAW_URL = "https://raw.githubusercontent.com/prefix-dev/pixi"


def download(url: str) -> bytes:
    print(f"Downloading {url}", flush=True)
    with urllib.request.urlopen(url) as response:
        data = response.read()
    assert isinstance(data, bytes)
    return data


def get_locked_pixi_commit() -> str | None:
    """The commit of pixi's repository which `pixi_api` is locked to."""
    lock = tomllib.loads(Path("Cargo.lock").read_text(encoding="utf-8"))
    for package in lock["package"]:
        if package["name"] == "pixi_api":
            match = re.search(r"#([0-9a-f]{40})$", package.get("source", ""))
            return match.group(1) if match else None
    return None


def get_latest_pixi_tag() -> str:
    with urllib.request.urlopen(f"{PIXI_REPO_URL}/releases/latest") as response:
        # Redirects to `.../releases/tag/<tag>`
        url = response.geturl()
    assert isinstance(url, str)
    return url.rstrip("/").rsplit("/", maxsplit=1)[-1]


def get_pixi_tag() -> str:
    """The pixi release to bundle: the one `pixi_api` is built from."""
    toml = tomllib.loads(Path("Cargo.toml").read_text(encoding="utf-8"))
    tag = toml["workspace"]["dependencies"]["pixi_api"].get("tag")
    if tag:
        assert isinstance(tag, str)
        return tag

    # Not pinned to a release: use the release the locked commit is based on,
    # which is the version pixi has at that commit.
    try:
        commit = get_locked_pixi_commit()
        if commit is None:
            raise RuntimeError("pixi_api is not locked to a commit of pixi's repository")
        manifest = download(f"{PIXI_RAW_URL}/{commit}/crates/pixi/Cargo.toml").decode()
        version = tomllib.loads(manifest)["package"]["version"]
        assert isinstance(version, str)
        return f"v{version}"
    except (RuntimeError, KeyError, urllib.error.URLError) as error:
        tag = get_latest_pixi_tag()
        print(f"Unable to determine the pixi release of pixi_api ({error}), using latest: {tag}")
        return tag


def get_host_target() -> str:
    output = subprocess.run(["rustc", "-vV"], capture_output=True, text=True, check=True).stdout
    for line in output.splitlines():
        if line.startswith("host:"):
            return line.removeprefix("host:").strip()
    raise RuntimeError("Unable to determine the host target triple")


def extract(archive: bytes, archive_name: str, member: str) -> bytes:
    if archive_name.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(archive)) as zip_file:
            return zip_file.read(member)

    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar_file:
        file = tar_file.extractfile(member)
        if file is None:
            raise RuntimeError(f"'{member}' not found in {archive_name}")
        return file.read()


def fetch_pixi(target: str, force: bool = False) -> Path:
    """Makes sure the pixi executable for `target` is available and returns its path."""
    tag = get_pixi_tag()
    is_windows = "windows" in target
    executable = "pixi.exe" if is_windows else "pixi"

    destination = BINARIES_DIR / f"pixi-{target}{'.exe' if is_windows else ''}"
    marker = BINARIES_DIR / f"pixi-{target}.version"

    if (
        not force
        and destination.is_file()
        and marker.is_file()
        and marker.read_text(encoding="utf-8").strip() == tag
    ):
        print(f"pixi {tag} for {target} is already available at {destination}")
        return destination

    archive_name = f"pixi-{target}.{'zip' if is_windows else 'tar.gz'}"
    archive_url = f"{PIXI_REPO_URL}/releases/download/{tag}/{archive_name}"
    archive = download(archive_url)

    expected = download(f"{archive_url}.sha256").decode().split()[0].lower()
    actual = hashlib.sha256(archive).hexdigest()
    if actual != expected:
        raise RuntimeError(
            f"Checksum mismatch for {archive_name}: expected {expected}, got {actual}"
        )

    BINARIES_DIR.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(extract(archive, archive_name, executable))
    destination.chmod(0o755)
    marker.write_text(f"{tag}\n", encoding="utf-8")

    print(f"Saved pixi {tag} for {target} to {destination}")
    return destination


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", help="Rust target triple, defaults to the host target")
    parser.add_argument("--force", action="store_true", help="Download even if already available")
    args = parser.parse_args()

    fetch_pixi(args.target or get_host_target(), force=args.force)


if __name__ == "__main__":
    main()
