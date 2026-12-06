#!/usr/bin/env python3
"""Build the installer of Pixi GUI: a DMG on macOS, a NSIS setup executable on Windows.

Unlike the conda package, the installers are self-contained. They also bundle a pixi
executable, which the app can optionally install as command line tool.

The build is split into two stages, so CI is able to log in to the signing service right
before it is needed (the login is short-lived, compiling takes a while):

    build   Compiles the application
    bundle  Creates the installer out of the compiled application, and signs everything

Signing is optional, without the variables below the installer stays unsigned:

    macOS    CODESIGN_CERTIFICATE (base64 encoded .p12), CODESIGN_CERTIFICATE_PASSWORD,
             CODESIGN_IDENTITY, APPLEID_USERNAME, APPLEID_PASSWORD and APPLEID_TEAMID.
             The app gets signed and notarized.
    Windows  AZURE_SIGNING_ENDPOINT, AZURE_SIGNING_ACCOUNT_NAME and
             AZURE_CERTIFICATE_PROFILE_NAME, see scripts/sign_windows.ps1.
"""

import argparse
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from build_packages import (
    get_current_date,
    get_current_time,
    get_git_short_hash,
    get_version_from_cargo,
)
from fetch_pixi import fetch_pixi, get_host_target

APP_DIR = Path("crates/pixi-gui")
INSTALLER_DIR = APP_DIR / "installer"
OUTPUT_DIR = Path("output") / "installer"

# Names of the signing environment variables used across prefix.dev projects,
# mapped to the ones the Tauri bundler expects.
MACOS_SIGNING_ENV = {
    "CODESIGN_CERTIFICATE": "APPLE_CERTIFICATE",
    "CODESIGN_CERTIFICATE_PASSWORD": "APPLE_CERTIFICATE_PASSWORD",
    "APPLEID_USERNAME": "APPLE_ID",
    "APPLEID_PASSWORD": "APPLE_PASSWORD",
    "APPLEID_TEAMID": "APPLE_TEAM_ID",
}
MACOS_SIGNING_IDENTITY_ENV = "CODESIGN_IDENTITY"
WINDOWS_SIGNING_ENV = [
    "AZURE_SIGNING_ENDPOINT",
    "AZURE_SIGNING_ACCOUNT_NAME",
    "AZURE_CERTIFICATE_PROFILE_NAME",
]
WINDOWS_SIGN_SCRIPT = Path("scripts") / "sign_windows.ps1"


def get_release_version() -> str | None:
    """The version of the release which is being built, if any (e.g. `1.2.3` for tag `v1.2.3`)."""
    version = os.environ.get("PIXI_GUI_RELEASE_VERSION")
    if not version and os.environ.get("GITHUB_REF_TYPE") == "tag":
        version = os.environ.get("GITHUB_REF_NAME")
    if not version:
        return None

    version = version.removeprefix("v")
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise RuntimeError(f"'{version}' is not a valid release version, expected e.g. 1.2.3")
    return version


def get_bundles() -> str:
    system = platform.system()
    if system == "Darwin":
        return "dmg"
    if system == "Windows":
        return "nsis"
    raise RuntimeError(f"Building an installer is not supported on {system}")


def get_target_dir() -> Path:
    metadata = subprocess.run(
        ["cargo", "metadata", "--format-version=1", "--no-deps"],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    return Path(json.loads(metadata)["target_directory"])


def find_executable(name: str) -> str:
    # Resolves e.g. `pnpm.cmd` on Windows, which `subprocess` doesn't do on its own
    executable = shutil.which(name)
    if executable is None:
        raise RuntimeError(f"Unable to find '{name}'")
    return executable


def warn_unsigned(message: str) -> None:
    # Shows up as annotation of the workflow run on GitHub
    prefix = "::warning::" if os.environ.get("GITHUB_ACTIONS") == "true" else ""
    print(f"{prefix}{message}", flush=True)


def macos_signing(env: dict[str, str]) -> str:
    """Prepares `env` for the Tauri bundler and returns the signing identity to use."""
    identity = env.get(MACOS_SIGNING_IDENTITY_ENV)

    if env.get("CODESIGN_CERTIFICATE") and identity:
        for ours, tauri in MACOS_SIGNING_ENV.items():
            if env.get(ours):
                env[tauri] = env[ours]
        print(f"Signing with identity '{identity}'")
        return identity

    # Without a certificate: sign ad-hoc. This is enough to run the app on the machine it
    # was built on, everywhere else Gatekeeper rejects it.
    for tauri in MACOS_SIGNING_ENV.values():
        env.pop(tauri, None)
    warn_unsigned("No signing certificate available, using an ad-hoc signature")
    return "-"


def windows_signing(env: dict[str, str]) -> dict[str, object] | None:
    """The command the Tauri bundler should use to sign files, if signing is set up."""
    if not all(env.get(name) for name in WINDOWS_SIGNING_ENV):
        warn_unsigned("No signing service configured, the installer will not be signed")
        return None

    print(f"Signing with certificate profile '{env['AZURE_CERTIFICATE_PROFILE_NAME']}'")
    return {
        "cmd": "pwsh",
        "args": [
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(WINDOWS_SIGN_SCRIPT.resolve()),
            "%1",
        ],
    }


def run_tauri(
    stage_args: list[str],
    version: str,
    target: str | None,
    env: dict[str, str],
    bundle_config: dict[str, object] | None = None,
) -> None:
    config: dict[str, object] = {"version": version}
    if bundle_config:
        config["bundle"] = bundle_config

    configs = [INSTALLER_DIR / "tauri.installer.conf.json"]
    if platform.system() == "Darwin":
        configs.append(INSTALLER_DIR / "tauri.installer.macos.conf.json")

    # Pass the generated config as file as well: quoting inline JSON is fragile on Windows
    with tempfile.TemporaryDirectory() as temp_dir:
        generated = Path(temp_dir) / "tauri.generated.conf.json"
        generated.write_text(json.dumps(config), encoding="utf-8")
        configs.append(generated)

        command = [find_executable("pnpm"), "tauri", *stage_args]
        for config_file in configs:
            command += ["--config", str(config_file.resolve())]
        if target:
            command += ["--target", target]

        print(f"Running {' '.join(command)}", flush=True)
        subprocess.run(command, env={**env, "TAURI_APP_PATH": str(APP_DIR)}, check=True)


def build(version: str, app_version: str, target: str | None) -> None:
    triple = target or get_host_target()
    fetch_pixi(triple)

    env = os.environ.copy()
    # Shown in the about dialog and by `pixi-gui --version`
    env["PIXI_APPS_VERSION"] = app_version
    # Lets the app know that a pixi executable is shipped next to it
    env["PIXI_APPS_BUNDLED_PIXI"] = "1"
    if "windows-msvc" in triple:
        # Link the C runtime statically (like pixi does), so the app doesn't depend on the
        # Visual C++ redistributable being installed.
        key = f"CARGO_TARGET_{triple.upper().replace('-', '_')}_RUSTFLAGS"
        env[key] = f"{env.get(key, '')} -C target-feature=+crt-static".strip()

    subprocess.run([find_executable("pnpm"), "install", "--frozen-lockfile"], env=env, check=True)
    run_tauri(["build", "--no-bundle"], version, target, env)


def bundle(version: str, target: str | None) -> None:
    bundles = get_bundles()
    env = os.environ.copy()
    bundle_config: dict[str, object] = {}

    if platform.system() == "Darwin":
        bundle_config["macOS"] = {"signingIdentity": macos_signing(env)}
        # Tauri skips arranging the icons of the DMG window when running in CI,
        # as that requires a GUI session. The GitHub runners do have one.
        env.setdefault("TAURI_BUNDLER_DMG_IGNORE_CI", "true")
    elif sign_command := windows_signing(env):
        bundle_config["windows"] = {"signCommand": sign_command}

    # Start clean, otherwise installers of previous builds would be collected as well
    bundle_dir = get_target_dir() / (target or "") / "release" / "bundle" / bundles
    shutil.rmtree(bundle_dir, ignore_errors=True)

    stage_args = ["bundle", "--bundles", bundles]
    try:
        run_tauri(stage_args, version, target, env, bundle_config)
    except subprocess.CalledProcessError:
        arranges_dmg = env.get("TAURI_BUNDLER_DMG_IGNORE_CI") == "true"
        if not (bundles == "dmg" and arranges_dmg and os.environ.get("CI") == "true"):
            raise
        # Arranging the DMG window scripts the Finder, which isn't fully reliable on CI runners.
        # A DMG with the default Finder layout is better than none.
        print(
            "::warning::Bundling failed, retrying without arranging the DMG window",
            flush=True,
        )
        env["TAURI_BUNDLER_DMG_IGNORE_CI"] = "false"
        run_tauri(stage_args, version, target, env, bundle_config)

    suffix = ".dmg" if bundles == "dmg" else ".exe"
    installers = sorted(bundle_dir.glob(f"*{suffix}"))
    if not installers:
        raise RuntimeError(f"No installer found in {bundle_dir}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for installer in installers:
        # e.g. "Pixi GUI_1.2.3_aarch64.dmg" -> "Pixi-GUI_1.2.3_aarch64.dmg"
        destination = OUTPUT_DIR / installer.name.replace(" ", "-")
        shutil.copy2(installer, destination)
        print(f"Created {destination}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--stage",
        choices=["build", "bundle", "all"],
        default="all",
        help="Which part of the build to run (default: all)",
    )
    parser.add_argument("--target", help="Rust target triple, defaults to the host target")
    args = parser.parse_args()

    release_version = get_release_version()
    if release_version:
        version = app_version = release_version
    else:
        # Development build: installers need a plain semantic version,
        # the app itself reports a more detailed one (same scheme as the conda packages).
        version = get_version_from_cargo()
        app_version = f"{version}.{get_current_date()}.{get_current_time()}.{get_git_short_hash()}"

    print(f"Building Pixi GUI installer {version} ({app_version})", flush=True)

    if args.stage in ("build", "all"):
        build(version, app_version, args.target)
    if args.stage in ("bundle", "all"):
        bundle(version, args.target)


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, subprocess.CalledProcessError) as error:
        sys.exit(f"error: {error}")
