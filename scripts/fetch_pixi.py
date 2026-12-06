"""Download the pixi executable which gets bundled with the installer builds.

The version matches the `pixi_api` crate the app is built against. The executable ends up
in `src-tauri/binaries/pixi-<target triple>[.exe]`, which is where Tauri expects external
binaries (see `bundle.externalBin` in `src-tauri/installer/tauri.installer.conf.json`).
"""

import argparse
import hashlib
import io
import subprocess
import tarfile
import urllib.request
import zipfile
from pathlib import Path

import tomllib

BINARIES_DIR = Path("src-tauri/binaries")
RELEASE_URL = "https://github.com/prefix-dev/pixi/releases/download"


def get_pixi_tag() -> str:
    toml = Path("src-tauri/Cargo.toml").read_text(encoding="utf-8")
    tag = tomllib.loads(toml)["dependencies"]["pixi_api"]["tag"]
    assert isinstance(tag, str)
    return tag


def get_host_target() -> str:
    output = subprocess.run(["rustc", "-vV"], capture_output=True, text=True, check=True).stdout
    for line in output.splitlines():
        if line.startswith("host:"):
            return line.removeprefix("host:").strip()
    raise RuntimeError("Unable to determine the host target triple")


def download(url: str) -> bytes:
    print(f"Downloading {url}")
    with urllib.request.urlopen(url) as response:
        data = response.read()
    assert isinstance(data, bytes)
    return data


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
    archive_url = f"{RELEASE_URL}/{tag}/{archive_name}"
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
