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

Make sure the Rust toolchain and platform build tools listed above are installed first.

Run in desktop development mode:

```bash
npm run tauri dev
```

Build the standalone native installer/executable for your OS:

```bash
npm run tauri build
```

Generated installers and executables are written under `src-tauri/target/release/bundle/`.

---

## Importing Cloud Icon Packs

Diagram Studio lets you import extracted local SVG icon packs (e.g., AWS, Azure, GCP, Kubernetes, IBM, Cisco, Oracle, VMware, OpenStack, SAP):

1. Download and extract an icon pack from the vendor links inside **Import pack**.
2. Click **Choose folder** in the **Import pack** dialog.
3. Review or edit the auto-filled **Category name** and pick the subcategories to include (up to **300 SVGs** per import).
4. Confirm permission and click **Import**. The pack appears immediately as a collapsible category in the left shapes sidebar.

*(Note: Icons are stored locally in browser storage; for very large packs, import selected subcategories in smaller batches.)*
