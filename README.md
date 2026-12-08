<h2>
  <a href="https://github.com/prefix-dev/pixi-apps/">
    <img alt="banner" src=".github/screenshots//banner.png">
  </a>
</h2>

<h2 align="center">

![License][license-badge]
[![Project Chat][chat-badge]][chat-url]
[![Pixi Badge][pixi-badge]][pixi-url]

[license-badge]: https://img.shields.io/badge/license-FSL--1.1--MIT-blue?style=flat-square
[chat-badge]: https://img.shields.io/discord/1082332781146800168.svg?label=&logo=discord&logoColor=ffffff&color=7389D8&labelColor=6A7EC2&style=flat-square
[chat-url]: https://discord.gg/kKV8ZxyzY4
[pixi-badge]: https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/prefix-dev/pixi/main/assets/badge/v0.json&style=flat-square
[pixi-url]: https://pixi.sh

</h2>

# Pixi Apps: Graphical Apps for Pixi

Pixi Apps is a set of graphical apps for [Pixi](https://pixi.sh), the cross-platform package manager built on the conda ecosystem:

- **Pixi GUI** manages your Pixi workspaces: features, environments, dependencies and tasks.
- **Pixi Souk** discovers, installs and updates tools system-wide with [Pixi Global](https://pixi.sh/latest/global_tools/introduction/).

All apps run as desktop apps on Windows, macOS and Linux. They also come as web variants that run in your browser. The apps are written in **Rust** and **TypeScript**, built on [Tauri](https://tauri.app) and the same [Pixi API](https://github.com/prefix-dev/pixi/tree/main/crates/pixi_api) that powers the Pixi CLI.

Developed with ❤️ at [prefix.dev](https://prefix.dev).

## Pixi GUI

<img width="1316" alt="Pixi GUI screenshot" src=".github/screenshots/pixi-gui.png" />

Pixi GUI is the graphical companion to a Pixi workspace. Open any folder with a `pixi.toml` to browse its environments and dependencies, and edit them without having to touch the manifest. Run its tasks and watch their output live in a built-in terminal.

Read more in the [Pixi GUI announcement blog post](https://prefix.dev/blog/introducing-pixi-gui).

## Pixi Souk

<img width="1316" alt="Pixi Souk screenshot" src=".github/screenshots/pixi-souk.png" />

Pixi Souk allows you to search for command line tools and desktop applications. Browse packages from conda-forge and other channels on prefix.dev, install and uninstall them with one click and launch installed apps right away.

## Installation

All apps are available for Windows, macOS (Intel and Apple Silicon) and Linux from our [pixi-gui channel on prefix.dev](https://prefix.dev/channels/pixi-gui):

```shell
pixi global install --channel https://prefix.dev/pixi-gui pixi-gui
pixi global install --channel https://prefix.dev/pixi-gui pixi-souk
```

### Web apps

Every app also comes as a `-web` package. It contains the same app, served to your browser by a small web server, and needs no graphical desktop on the machine it runs on:

```shell
pixi global install --channel https://prefix.dev/pixi-gui pixi-gui-web
pixi global install --channel https://prefix.dev/pixi-gui pixi-souk-web
```

## Development

### Running

Run an app as a desktop app with Tauri:

```shell
pixi run tauri pixi-gui
pixi run tauri pixi-souk
```

Or in the browser:

```shell
pixi run web pixi-gui
pixi run web pixi-souk
```

Both install all frontend dependencies with pnpm first.

### Testing

```shell
pixi run backend-test
```

### Linting

```shell
pixi run lint
```

Runs all linters and formatters for both backend (`clippy`, `rustfmt`) and frontend (`eslint`, `prettier`), plus additional checks like `taplo`, `ruff` and `typos`.

To run the fast checks on every commit, install the Git hooks:

```shell
pixi run pre-commit-install
```

### Packaging

```shell
pixi run build-packages
```

Builds the conda packages `pixi-gui`, `pixi-gui-web`, `pixi-souk` and `pixi-souk-web` with rattler-build.

## License

Pixi Apps is licensed under the [Functional Source License, Version 1.1, MIT Future License](LICENSE.md).

## Support

Got questions or ideas, or just want to chat? Join our lively conversations on Discord. We're very active and would be happy to welcome you to our community. [Join our Discord server today!][chat-url]
