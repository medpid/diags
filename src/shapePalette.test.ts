import assert from "node:assert/strict";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import { connectorDasharray } from "./diagram";
import { copyCanvasSelection, pasteCanvasSelection } from "./canvasClipboard";
import { groupSelection } from "./diagramGroups";
import type { Diagram, DiagramNode } from "./types";
import { ShapeCellControls } from "./ShapeCellControls";

const shapeTypes: DiagramNode["type"][] = [
  "rounded-rectangle", "note", "square", "circle", "pill", "parallelogram",
  "hexagon", "triangle", "database", "cloud", "tape", "table", "isometric-box",
  "chevron", "stepped-panel", "wave-panel", "document", "folder", "callout",
  "person", "partial-circle", "half-circle", "curved-pentagon", "split-panel",
  "layered-panel", "loop-arrow", "curved-arrow", "right-arrow", "left-arrow",
  "up-arrow", "down-arrow", "block-arrow", "chevron-arrow", "bidirectional-arrow",
  "notched-arrow", "bent-arrow", "turn-arrow", "callout-arrow", "expand-arrow",
  "return-arrow", "dashed-arrow-shape", "striped-arrow-shape", "direction-marker",
];

test("the palette keeps General shapes and Arrows as separate insertable categories", () => {
  const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
  assert.match(app, /label: "General shapes"/);
  assert.match(app, /label: "Arrows"/);
  for (const type of shapeTypes) assert.ok(app.includes(`id: "${type}"`), `${type} is selectable in a palette`);
  assert.match(app, /ShapePalettePreview type=\{id\}/);
});

test("shape categories use responsive icon tiles with hover and keyboard-focus tooltips", () => {
  const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("./style.css", import.meta.url), "utf8");
  assert.match(app, /className="tool-list shape-tool-grid"/);
  assert.match(app, /className=\{`tool-button shape-tool-button /);
  assert.match(app, /data-tooltip=\{tooltip\}/);
  assert.match(app, /aria-label=\{tooltip\}/);
  assert.match(app, /aria-pressed=\{tool === id && activeShapeTool === `\$\{category\}:\$\{label\}`\}/);
  assert.match(app, /onFocus=\{\(event\) => showShapeTooltip\(key, tooltip, event\.currentTarget\)\}/);
  assert.match(app, /onMouseEnter=\{\(event\) => showShapeTooltip\(key, tooltip, event\.currentTarget\)\}/);
  assert.match(app, /className="shape-tool-tooltip" role="tooltip" aria-hidden="true"/);
  assert.doesNotMatch(app, /<ShapePalettePreview type=\{id\} \/><span>\{label\}/);
  assert.match(styles, /\.tool-rail\s*\{\s*width:\s*196px;/);
  assert.match(styles, /\.rail-resizer\s*\{[^}]*cursor:\s*col-resize/);
  assert.match(styles, /grid-template-columns:\s*repeat\(auto-fill,\s*minmax\(50px,\s*1fr\)\)/);
  assert.match(styles, /\.shape-tool-button\s*\{[^}]*height:\s*48px/);
  assert.match(styles, /\.shape-tool-tooltip\s*\{\s*position:\s*fixed;/);
});

test("general and arrow shapes retain their type and group membership through copy and paste", () => {
  const nodes = shapeTypes.slice(0, 3).map((type, index): DiagramNode => ({
    id: `shape-${index}`,
    type,
    x: index * 120,
    y: 30,
    width: 110,
    height: 72,
    text: `Shape ${index}`,
    fill: "#fff",
    stroke: "#667788",
    strokeWidth: 1.5,
    fontSize: 14,
  }));
  const diagram: Diagram = { version: 1, nodes, edges: [] };
  const grouped = groupSelection(
    diagram,
    { kind: "multiple", nodeIds: nodes.map(({ id }) => id), edgeIds: [] },
    () => "shape-group",
  );
  assert.ok(grouped);
  const clipboard = copyCanvasSelection(grouped.diagram, grouped.selection);
  assert.ok(clipboard);
  let id = 0;
  const pasted = pasteCanvasSelection(clipboard, () => `copy-${++id}`, 28);
  assert.deepEqual(pasted.nodes.map(({ type }) => type), nodes.map(({ type }) => type));
  assert.equal(pasted.groups.length, 1);
  assert.deepEqual(pasted.groups[0].nodeIds, pasted.nodes.map(({ id: nodeId }) => nodeId));
});

test("connector palette presets provide distinct routed, dotted, thick, and endpoint styles", () => {
  const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
  for (const preset of [
    "elbow", "curved", "double-arrow", "dashed-arrow", "dashed-line",
    "dotted-line", "thick-line", "line-endpoints", "curved-double-arrow",
  ]) {
    assert.ok(app.includes(`id: "${preset}"`), `${preset} connector preset is available`);
  }
  assert.equal(connectorDasharray("dotted"), "1 5");
  assert.match(app, /startDot: preset\.startDot/);
  assert.match(app, /endDot: preset\.endDot/);
  assert.match(app, /r=\{3\.5\}/);
});

test("table and split-panel inspectors expose an accessible field for each visual cell", () => {
  const table: DiagramNode = {
    id: "table",
    type: "table",
    x: 0,
    y: 0,
    width: 240,
    height: 120,
    text: "Service",
    fill: "#fff",
    stroke: "#000",
    strokeWidth: 1,
    fontSize: 14,
  };
  const tableMarkup = renderToStaticMarkup(createElement(ShapeCellControls, { node: table, onChange: () => {} }));
  assert.equal((tableMarkup.match(/<textarea/g) ?? []).length, 6);
  assert.match(tableMarkup, /aria-label="Table row 2 column 3 text"/);
  assert.match(tableMarkup, /grid-template-columns:repeat\(3, minmax\(0, 1fr\)\)/);

  const splitMarkup = renderToStaticMarkup(
    createElement(ShapeCellControls, { node: { ...table, id: "split", type: "split-panel" }, onChange: () => {} }),
  );
  assert.equal((splitMarkup.match(/<textarea/g) ?? []).length, 2);
  assert.match(splitMarkup, /aria-label="Split panel row 2 column 1 text"/);

  const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
  assert.match(app, /ShapeCellControls/);
  assert.match(app, /updateNodeTextCell\(selectedNode, index, value\)/);
});
