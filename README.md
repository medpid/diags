# Diagram Studio

**[Download Diagram Studio for Windows (`diagram-studio.exe`)](https://github.com/medpid/diags/raw/main/diagram-studio.exe)**

Diagram Studio is a desktop-first editor for creating editable flowcharts, planning and hierarchy diagrams, mind maps, and technical diagrams. It uses an SVG canvas, a focused set of shapes and connectors, multi-page tabs, JSON save/open, and SVG/PNG/JPEG export. The intended scope is a focused diagramming product, not full draw.io parity; mobile and tablet interfaces are outside the current scope.

![Diagram Studio workspace and shape properties](docs/screenshots/shape-properties.png)

## Key features

- **Clean, compact workspace**: 50px top bar with document status indicator, quick save, Select/Pan tools, zoom controls, Undo/Redo, Open, Icons, **Export ▾** (SVG, PNG, JPEG at 2× scale), and **Save** (JSON).
- **Collapsible & resizable left rail**: All shape categories start collapsed for maximum canvas space, collapse further into a 48px category icon rail, and widen dynamically to fit more tile columns automatically.
- **Multi-page diagrams**: Create, rename (double-click), switch, and delete pages via the bottom page tabs bar, with independent undo/redo history and page settings persisted in diagram JSON.
- **Page properties & themes**: 12 alphabetically sorted themes (with **Default** preselected), page size presets (`Infinite`, `A4`, `A3`, `A5`, `Letter`, `Legal`, `16:9 Slide`), Portrait/Landscape orientation, thin lined **Show grid** toggle, and **Snap to grid (24px)**.
- **Shape & connector editing**: Grouped Label formatting (`11` commercially-free local Fontsource fonts, size, Bold, Italic, Underline, color), a compact 2×2 **Appearance** grid (Fill, Border, Weight, and `Solid` / `Dashed` / `Dotted` / `Dash-dot` styles), orthogonal elbow routing with 24px port lead-ins, draggable bend & midpoint handles (double-click to remove), smart alignment guides while moving and resizing, marquee rectangle selection, and multi-selection **Align Left / Center / Right / Middle** and **Distribute Horizontally / Vertically**.
- **Keyboard shortcuts modal**: Click **Shortcuts help** in the bottom-right footer or press `?` anytime outside text inputs.

## Stack and requirements

- TypeScript and React frontend built with Vite
- Tauri 2 desktop shell with a Rust application crate in `src-tauri`
- Node.js 20 or newer with npm
- Rust stable and the platform prerequisites in the [Tauri setup guide](https://tauri.app/start/prerequisites/)

## Setup and commands

For detailed step-by-step instructions on installing prerequisites, building the native desktop executable (`.exe` / `.app` / `.AppImage`), where to find the compiled binaries, and how to run them, see **[INSTALLATION.md](INSTALLATION.md)**.

```sh
npm install
npm run dev
```

`npm run dev` starts the Vite editor at `http://127.0.0.1:1420/`. The same frontend server is used by Tauri's configured development command.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the TypeScript/Node test suite with `tsx --test`. |
| `npm run build` | Type-check the frontend and Node configuration, then build the Vite frontend into `dist/`. |
| `npm run preview` | Serve the built frontend with Vite's preview server. |
| `npm run tauri dev` | Run the Tauri desktop app; Tauri starts the Vite development server first. |
| `npm run tauri build` | Run the frontend build and Tauri's configured desktop bundling step. Requires Rust and target-platform Tauri prerequisites. |

## Editing model and invariants

- Shapes and connectors have persistent IDs and are stored in the versioned diagram JSON. Shape labels and styling are editable; supported properties include geometry, fill/stroke, font, and text color. Resizing or moving a node recalculates attached connector endpoints.
- Connectors can be straight, elbow, or curved, with optional arrows, line styles, and editable waypoints. An endpoint can attach to a node and its connection point, reconnect to another node when dragged, or detach when dropped outside a node. Attachments follow node movement and resizing. When a route intersects a blocking shape, the geometry solver attempts an orthogonal reroute with clearance; if it cannot find one, it retains the saved route.
- Multi-selection supports modifier-click, canvas select-all, group/ungroup, dragging, and keyboard movement. Group membership is part of the diagram data. Copy/paste assigns new IDs and offsets pasted items; copied node-to-node connectors keep remapped attachments, while an explicitly copied connector's uncopied endpoint is detached.
- Undo and redo cover diagram edits. Save/open uses editable JSON, and SVG export serializes the diagram for sharing.
- Icon captions, dimensions, and borders are editable without replacing the icon artwork or its source/license metadata. Icons retain their source SVG and available pack, license, attribution, and source details in diagram data.

## Icon catalog and usage

The **Icons** panel searches built-in Lucide icons and Iconify's live catalog. Live search requires internet access. Results expose collection and license details; an item without usable license terms cannot be inserted. Review each collection's terms before use.

Local SVG pack imports require a pack name and license or usage terms; attribution and an HTTPS source URL can be recorded when available. Imports accept up to 200 SVGs, with a 256 KB per-file limit and 1.5 MB total limit. SVGs are sanitized locally: scripts, event handlers, external content, doctypes/entities, and unsupported SVG elements or attributes are rejected or removed. Imported files are not uploaded. Favorites and imported packs are stored locally.

AWS and Azure icon packs are linked from their official sources rather than bundled because their usage terms are specific to permitted materials. Review each source's current terms before importing or using its icons.
