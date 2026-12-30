# Installation Guide

This guide covers setting up **Diagram Studio** locally as a web app and packaging it as a native desktop executable using **Tauri 2 (Rust)**.

## Prerequisites

### For web development & testing
- **Node.js** 18+ (LTS recommended) and **npm**
- **Git** (to clone and update the repository)

### Additional requirements for the native desktop executable (Tauri)
- **Rust** toolchain (`rustup`, `cargo`, `rustc`) — install from [rustup.rs](https://rustup.rs/)
- **Windows:**
  - [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (Desktop development with C++)
  - WebView2 runtime (pre-installed on Windows 11 and most Windows 10 systems)
- **macOS:** Xcode Command Line Tools (`xcode-select --install`)
- **Linux (Debian/Ubuntu):**
  ```bash
  sudo apt update
  sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
  ```

---

## 1. Clone the repository

```bash
git clone https://github.com/medpid/diags.git
cd diags
```

## 2. Install dependencies

```bash
npm ci
```

*(On Windows PowerShell, if `npm.ps1` is blocked by execution policy, use `npm.cmd ci` instead.)*

## 3. Run locally (web preview)

Start the Vite development server:

```bash
npm run dev
```

Open `http://127.0.0.1:1420` (or the port printed in the terminal) in your browser. Changes hot-reload automatically.

## 4. Run tests

```bash
npm test
```

## 5. Build the web bundle

```bash
npm run build
```

This runs TypeScript type checking (`tsc --noEmit`) for both the app and Vite config, then writes the production bundle to `dist/`.

To preview the production build locally:

```bash
npm run preview
```

## 6. Build the native desktop executable (Tauri)

Make sure the Rust toolchain (`rustup`, `cargo`, `rustc`) and platform build tools listed above are installed first. You can verify them with:

```bash
node --version
npm --version
rustc --version
cargo --version
```

### Run in desktop development mode

```bash
npm run tauri dev
```

### Build the standalone executable / installer

```bash
npm run tauri build
```

This builds the production web frontend (`dist/`) and compiles the Rust desktop app for your current operating system.

### Where to find the generated binary & how to run it

| OS | Direct executable (no install) | Installer / Bundle | How to run |
| --- | --- | --- | --- |
| **Windows** | `src-tauri/target/release/diagram-studio.exe` | `src-tauri/target/release/bundle/msi/*.msi` and `src-tauri/target/release/bundle/nsis/*-setup.exe` | Double-click `diagram-studio.exe` directly, or run the `.msi` / `-setup.exe` installer and launch **Diagram Studio** from the Start Menu. |
| **macOS** | `src-tauri/target/release/diagram-studio` | `src-tauri/target/release/bundle/macos/Diagram Studio.app` and `src-tauri/target/release/bundle/dmg/*.dmg` | Open `Diagram Studio.app` (or mount the `.dmg` and drag it to **Applications**), then launch it normally. |
| **Linux** | `src-tauri/target/release/diagram-studio` | `src-tauri/target/release/bundle/appimage/*.AppImage` and `src-tauri/target/release/bundle/deb/*.deb` | Run `./src-tauri/target/release/diagram-studio`, make the `.AppImage` executable (`chmod +x *.AppImage && ./Diagram*.AppImage`), or install the `.deb` via `sudo dpkg -i *.deb`. |

*(Note: Tauri compiles for the OS you run the build on — build on Windows to produce `.exe` / `.msi`, on macOS for `.app` / `.dmg`, and on Linux for `.AppImage` / `.deb`.)*

---

## Importing Cloud Icon Packs

Diagram Studio lets you import extracted local SVG icon packs (e.g., AWS, Azure, GCP, Kubernetes, IBM, Cisco, Oracle, VMware, OpenStack, SAP):

1. Download and extract an icon pack from the vendor links inside **Import pack**.
2. Click **Choose folder** in the **Import pack** dialog.
3. Review or edit the auto-filled **Category name** and pick the subcategories to include (up to **300 SVGs** per import).
4. Confirm permission and click **Import**. The pack appears immediately as a collapsible category in the left shapes sidebar.

*(Note: Icons are stored locally in browser storage; for very large packs, import selected subcategories in smaller batches.)*
