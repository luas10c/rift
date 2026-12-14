<div align="center">
  <img alt="Rift" src="./rift.png?raw=true" width="112" height="112">

  <h1>Rift</h1>

  <p>
    <strong>Blazing-fast desktop editor for World of Warcraft private server databases.</strong><br>
    Built with Tauri v2, Rust, and React for AzerothCore, TrinityCore, SkyFire, and more.
  </p>

  <p>
    <a href="https://github.com/luas10c/rift/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/luas10c/rift/ci.yml?branch=main&style=flat-square&label=CI" alt="CI">
    </a>
    <a href="https://github.com/luas10c/rift/releases/latest">
      <img src="https://img.shields.io/github/v/tag/luas10c/rift?style=flat-square&label=release" alt="Release">
    </a>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2">
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19">
    <a href="https://github.com/luas10c/rift/blob/main/LICENSE">
      <img src="https://img.shields.io/github/license/luas10c/rift?style=flat-square" alt="License">
    </a>
  </p>

  <p>
    <a href="https://github.com/luas10c/rift/releases/latest"><strong>Download Latest Release</strong></a>
    ·
    <a href="#preview">Preview</a>
    ·
    <a href="#features">Features</a>
    ·
    <a href="#development">Development</a>
    ·
    <a href="EXTENSIONS.md">Extensions</a>
    ·
    <a href="CONTRIBUTING.md">Contributing</a>
  </p>

  <br>
  <img alt="Rift Explorer" src="./screenshot-1.png?raw=true" width="100%">
</div>

---

## Features

- **Unified Explorer** — Search by ID or name across editable entities, create new entries with suggested next free IDs, and switch cleanly between recent items and pending drafts.
- **Full Entity Editors** — Dedicated tabbed editors for **Items**, **Creatures**, **Quests**, and **GameObjects** with live WoW color/rarity rendering, item tooltips, customizable persistent table columns, and inline undo/redo.
- **World & Scripting Tools** — Visual editors for **SmartAI**, **Waypoints**, **Gossip**, and **Conditions**, plus a full **SQL History** log and **Review SQL** diff dialog before running mutations.
- **Drafts & Crash Recovery** — Automatic local draft saving, conflict detection, and recovery across sessions so edits are never lost.
- **AI Assistant** — Built-in chat drawer to search, inspect, and help edit entities with live relational context from your database.
- **Multi-Connection & SSH** — Manage multiple server profiles (including SSH tunnels and OS keyring credentials) with quick switching from the status bar and automatic production badges.
- **Local WoW Resources** — Manage local icon packs and DBC data per expansion (**Classic**, **TBC**, **WotLK**, **MoP**).
- **Extensions & Themes** — Single-file themes (`*.theme.toml`), functionality extensions (`extension.toml` + `extension.js`), and a remote marketplace.
- **Desktop Native Feel** — Custom frameless titlebar, customizable keyboard shortcuts, smooth `motion/react` transitions with reduced-motion support, and built-in auto-updater.

## Supported Platforms

Pre-built binaries are published on [GitHub Releases](https://github.com/luas10c/rift/releases):

| Platform | Architecture | Package |
| --- | --- | --- |
| **Windows** | `x64`, `ARM64` | Installer & portable `.exe` |
| **macOS** | `Apple Silicon (ARM64)`, `Intel (x64)` | `.dmg` / app bundle |
| **Linux** | `x64`, `ARM64` | `.AppImage`, `.deb`, `.rpm` |

## Tech Stack

- **Desktop / Backend:** [Tauri v2](https://v2.tauri.app/), Rust, `mysql`, `russh`, `rusqlite`, `keyring`
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion
- **State & Routing:** TanStack Router, Form, Table, Hotkeys, Pacer
- **i18n & Testing:** i18next, Vitest, Testing Library, ESLint

## Development

### Prerequisites

Install **Node.js**, **npm**, **Rust**, and the Tauri system dependencies for your OS:

- [Tauri v2 Prerequisites Guide](https://v2.tauri.app/start/prerequisites/)

### Setup & Run

```bash
git clone https://github.com/luas10c/rift.git
cd rift
npm install

# Run in development mode
npm run tauri -- dev

# Build production bundles (output: src-tauri/target/release/bundle)
npm run tauri -- build
```

### Scripts

```bash
npm run dev      # Vite frontend dev server
npm run build    # Type-check (tsc) and production frontend build
npm run lint     # ESLint check
npm test         # Run unit tests (Vitest)
```

## Extensions

Rift supports two extension formats:

- **Theme extensions:** single-file `*.theme.toml`
- **Functionality extensions:** `extension.toml` + `extension.js`

Community extensions can also be browsed and installed from the built-in marketplace. See [EXTENSIONS.md](EXTENSIONS.md) for the full format reference.

## Internationalization (i18n)

Rift ships in **13 languages** powered by [i18next](https://www.i18next.com/) + [react-i18next](https://react.i18next.com/):

`pt-BR` · `en-US` · `en-GB` · `es-ES` · `es-MX` · `es-AR` · `fr-FR` · `de-DE` · `it-IT` · `ru-RU` · `ko-KR` · `zh-CN` · `zh-TW`

- Language defaults to **`system`** (detected via `@tauri-apps/plugin-os`, falling back to `navigator.language`, then `en-US`).
- Change it anytime in **Settings → Language**; changes apply immediately and persist in `config.toml`.
- Catalogs live in `src/locales/*.json` with key parity verified against `pt-BR.json`.

## Contributing

Contributions are welcome! Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening issues or pull requests.

1. Fork the repository and create a branch (`git checkout -b feature/your-feature`).
2. Make your changes and verify:
   ```bash
   npm test
   npm run lint
   npm run build
   ```
3. Commit using Conventional Commits and open a Pull Request.

## License

Licensed under the [MIT License](LICENSE).
