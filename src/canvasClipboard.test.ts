import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { copyCanvasSelection, canvasClipboardAction, pasteCanvasSelection } from "./canvasClipboard";
import { popUndoSnapshot, pushUndoSnapshot } from "./diagramHistory";
import { resolveConnectorPoints } from "./diagram";
import type { Diagram, DiagramEdge, DiagramNode } from "./types";

function node(id: string, x: number): DiagramNode {
  return {
    id,
    type: "rectangle",
    x,
    y: 40,
    width: 100,
    height: 60,
    text: id,
    fill: "#ffffff",
    stroke: "#667788",
    strokeWidth: 1.5,
    fontSize: 16,
  };
}

function connector(id: string, startId: string, endId: string): DiagramEdge {
  return {
    id,
    type: "connector",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 0 },
    stroke: "#667788",
    strokeWidth: 1.5,
    route: "elbow",
    waypoints: [{ x: 170, y: 120 }, { x: 210, y: 120 }],
    startAttachment: { nodeId: startId, pointId: "right" },
    endAttachment: { nodeId: endId, pointId: "left" },
    endArrow: true,
  };
}

function diagram(): Diagram {
  return {
    version: 1,
    nodes: [node("left", 20), node("right", 260), node("external", 500)],
    edges: [
      connector("internal", "left", "right"),
      connector("external-edge", "left", "external"),
    ],
  };
}

function idGenerator() {
  let count = 0;
  return () => `pasted-${++count}`;
}

test("copying selected nodes also copies their internal connector and regenerates its relationships", () => {
  const original = diagram();
  const clipboard = copyCanvasSelection(original, {
    kind: "multiple",
    nodeIds: ["left", "right"],
    edgeIds: [],
  });
  assert.ok(clipboard);
  assert.deepEqual(clipboard.nodes.map((item) => item.id), ["left", "right"]);
  assert.deepEqual(clipboard.edges.map((item) => item.id), ["internal"]);

  const pasted = pasteCanvasSelection(clipboard, idGenerator(), 28);
  const [leftCopy, rightCopy] = pasted.nodes;
  const [edgeCopy] = pasted.edges;
  assert.deepEqual([leftCopy.x, leftCopy.y, rightCopy.x, rightCopy.y], [48, 68, 288, 68]);
  assert.notEqual(edgeCopy.id, "internal");
  assert.deepEqual(edgeCopy.startAttachment, { nodeId: leftCopy.id, pointId: "right" });
  assert.deepEqual(edgeCopy.endAttachment, { nodeId: rightCopy.id, pointId: "left" });
  assert.deepEqual(edgeCopy.waypoints, [{ x: 198, y: 148 }, { x: 238, y: 148 }]);
  assert.deepEqual(pasted.selection, {
    kind: "multiple",
    nodeIds: [leftCopy.id, rightCopy.id],
    edgeIds: [edgeCopy.id],
  });
  const roundTrip = JSON.parse(JSON.stringify(pasted)) as typeof pasted;
  assert.equal(roundTrip.edges[0].startAttachment?.nodeId, roundTrip.nodes[0].id);
  assert.equal(roundTrip.edges[0].endAttachment?.nodeId, roundTrip.nodes[1].id);
  assert.deepEqual(
    resolveConnectorPoints([...original.nodes, ...pasted.nodes], edgeCopy).start,
    { x: leftCopy.x + leftCopy.width, y: leftCopy.y + leftCopy.height / 2 },
  );
});

test("copying an explicitly selected external connector detaches only its unselected endpoint", () => {
  const original = diagram();
  const sourcePoints = resolveConnectorPoints(original.nodes, original.edges[1]);
  const clipboard = copyCanvasSelection(original, {
    kind: "multiple",
    nodeIds: ["left"],
    edgeIds: ["external-edge"],
  });
  assert.ok(clipboard);
  assert.equal(clipboard.edges.length, 1);
  const pasted = pasteCanvasSelection(clipboard, idGenerator(), 28);
  const edgeCopy = pasted.edges[0];
  assert.deepEqual(edgeCopy.startAttachment, { nodeId: pasted.nodes[0].id, pointId: "right" });
  assert.equal(edgeCopy.endAttachment, undefined);
  assert.deepEqual(edgeCopy.start, { x: sourcePoints.start.x + 28, y: sourcePoints.start.y + 28 });
  assert.deepEqual(edgeCopy.end, { x: sourcePoints.end.x + 28, y: sourcePoints.end.y + 28 });
});

test("repeated pastes offset from the copied original, regenerate IDs, and are undoable", () => {
  const original = diagram();
  const clipboard = copyCanvasSelection(original, { kind: "node", id: "left" });
  assert.ok(clipboard);
  const makeId = idGenerator();
  const first = pasteCanvasSelection(clipboard, makeId, 28);
  const second = pasteCanvasSelection(clipboard, makeId, 56);
  assert.equal(first.nodes[0].x, 48);
  assert.equal(second.nodes[0].x, 76);
  assert.notEqual(first.nodes[0].id, second.nodes[0].id);

  const afterPaste = {
    ...original,
    nodes: [...original.nodes, ...first.nodes],
    edges: [...original.edges, ...first.edges],
  };
  const previous = popUndoSnapshot(pushUndoSnapshot([], original));
  assert.ok(previous);
  assert.deepEqual(previous.snapshot, original);
  assert.equal(afterPaste.nodes.length, original.nodes.length + 1);
});

test("copy and paste shortcuts require canvas context and preserve native editable-field clipboard", () => {
  const base = {
    ctrlKey: true,
    metaKey: false,
    canvasFocused: true,
    editableTarget: false,
    hasSelection: true,
    hasClipboard: true,
  };
  assert.equal(canvasClipboardAction({ ...base, key: "c" }), "copy");
  assert.equal(canvasClipboardAction({ ...base, key: "v" }), "paste");
  assert.equal(canvasClipboardAction({ ...base, key: "C", ctrlKey: false, metaKey: true }), "copy");
  assert.equal(canvasClipboardAction({ ...base, key: "V", ctrlKey: false, metaKey: true }), "paste");
  assert.equal(canvasClipboardAction({ ...base, key: "c", editableTarget: true }), undefined);
  assert.equal(canvasClipboardAction({ ...base, key: "v", editableTarget: true }), undefined);
  assert.equal(canvasClipboardAction({ ...base, key: "c", canvasFocused: false }), undefined);
  assert.equal(canvasClipboardAction({ ...base, key: "c", hasSelection: false }), undefined);
  assert.equal(canvasClipboardAction({ ...base, key: "v", hasClipboard: false }), undefined);
});

test("the canvas rail no longer exposes Delete or Duplicate toolbar actions", () => {
  const appSource = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
  assert.equal(appSource.includes('title="Delete selected item"'), false);
  assert.equal(appSource.includes('title="Duplicate selected item"'), false);
  assert.match(appSource, /Ctrl\/⌘.*Copy selection/);
  assert.match(appSource, /Ctrl\/⌘.*Paste at offset/);
});
