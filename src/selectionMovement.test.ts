import assert from "node:assert/strict";
import test from "node:test";
import { copyCanvasSelection, pasteCanvasSelection } from "./canvasClipboard";
import { popUndoSnapshot, pushUndoSnapshot } from "./diagramHistory";
import { resolveConnectorPoints } from "./diagram";
import { selectionArrowNudge, translateSelection } from "./selectionMovement";
import type { Diagram, DiagramEdge, DiagramNode } from "./types";

function node(id: string, x: number): DiagramNode {
  return {
    id,
    type: "rectangle",
    x,
    y: 0,
    width: 100,
    height: 60,
    text: id,
    fill: "#fff",
    stroke: "#667788",
    strokeWidth: 1.5,
    fontSize: 16,
  };
}

function edge(id: string, startId: string, endId: string): DiagramEdge {
  return {
    id,
    type: "connector",
    start: { x: 100, y: 30 },
    end: { x: 220, y: 30 },
    stroke: "#667788",
    strokeWidth: 1.5,
    startAttachment: { nodeId: startId },
    endAttachment: { nodeId: endId },
  };
}

function diagram(): Diagram {
  return {
    version: 1,
    nodes: [node("left", 0), node("right", 220), node("external", 500)],
    edges: [edge("internal", "left", "right"), edge("external-edge", "left", "external")],
  };
}

test("dragging a multi-node selection translates all selected shapes and preserves attached ports", () => {
  const before = diagram();
  const selection = { kind: "multiple" as const, nodeIds: ["left", "right"], edgeIds: [] };
  const moved = translateSelection(before, selection, 35, -12);

  assert.deepEqual(
    moved.nodes.map(({ id, x, y }) => ({ id, x, y })),
    [
      { id: "left", x: 35, y: -12 },
      { id: "right", x: 255, y: -12 },
      { id: "external", x: 500, y: 0 },
    ],
  );
  assert.deepEqual(moved.edges[0].startAttachment, before.edges[0].startAttachment);
  assert.deepEqual(moved.edges[0].endAttachment, before.edges[0].endAttachment);
  assert.deepEqual(resolveConnectorPoints(moved.nodes, moved.edges[0]), {
    start: { x: 135, y: 18 },
    end: { x: 255, y: 18 },
  });
  assert.deepEqual(resolveConnectorPoints(moved.nodes, moved.edges[1]).start, { x: 135, y: 18 });
});

test("moving a mixed shape-and-connector selection preserves endpoints and translates route bends", () => {
  const before = diagram();
  const selection = { kind: "multiple" as const, nodeIds: ["left"], edgeIds: ["internal"] };
  const moved = translateSelection(before, selection, 10, 5);
  const movedEdge = moved.edges[0];

  assert.deepEqual(moved.nodes[0], { ...before.nodes[0], x: 10, y: 5 });
  assert.deepEqual(movedEdge.startAttachment, before.edges[0].startAttachment);
  assert.deepEqual(movedEdge.endAttachment, before.edges[0].endAttachment);
  assert.deepEqual(movedEdge.waypoints, [{ x: 170, y: 35 }]);
  assert.deepEqual(resolveConnectorPoints(moved.nodes, movedEdge), {
    start: { x: 110, y: 35 },
    end: { x: 220, y: 30 },
  });
});

test("a pasted connected selection can be moved as a unit without breaking its internal links", () => {
  const original = diagram();
  const clipboard = copyCanvasSelection(original, {
    kind: "multiple",
    nodeIds: ["left", "right"],
    edgeIds: [],
  });
  assert.ok(clipboard);
  let nextId = 0;
  const pasted = pasteCanvasSelection(clipboard, () => `copy-${++nextId}`, 28);
  const afterPaste = {
    ...original,
    nodes: [...original.nodes, ...pasted.nodes],
    edges: [...original.edges, ...pasted.edges],
  };
  const moved = translateSelection(afterPaste, pasted.selection, 14, 6);
  const [leftCopy, rightCopy] = pasted.nodes;
  const internalCopy = moved.edges.find((item) => item.id === pasted.edges[0].id);
  assert.ok(internalCopy);
  assert.equal(moved.nodes.find((item) => item.id === leftCopy.id)?.x, leftCopy.x + 14);
  assert.equal(moved.nodes.find((item) => item.id === rightCopy.id)?.y, rightCopy.y + 6);
  assert.equal(internalCopy.startAttachment?.nodeId, leftCopy.id);
  assert.equal(internalCopy.endAttachment?.nodeId, rightCopy.id);
});

test("arrow nudges use one or ten canvas units only while the canvas has focus", () => {
  const canvas = {
    canvasFocused: true,
    editableTarget: false,
    hasSelection: true,
  };
  assert.deepEqual(selectionArrowNudge({ ...canvas, key: "ArrowRight", shiftKey: false }), { dx: 1, dy: 0 });
  assert.deepEqual(selectionArrowNudge({ ...canvas, key: "ArrowUp", shiftKey: true }), { dx: 0, dy: -10 });
  assert.deepEqual(selectionArrowNudge({ ...canvas, key: "ArrowLeft", shiftKey: false }), { dx: -1, dy: 0 });
  assert.deepEqual(selectionArrowNudge({ ...canvas, key: "ArrowDown", shiftKey: true }), { dx: 0, dy: 10 });
  assert.equal(selectionArrowNudge({ ...canvas, key: "ArrowRight", shiftKey: false, canvasFocused: false }), undefined);
  assert.equal(selectionArrowNudge({ ...canvas, key: "ArrowRight", shiftKey: false, editableTarget: true }), undefined);
  assert.equal(selectionArrowNudge({ ...canvas, key: "ArrowRight", shiftKey: false, hasSelection: false }), undefined);
  assert.equal(selectionArrowNudge({ ...canvas, key: "Enter", shiftKey: false }), undefined);
});

test("a keyboard movement is restored as one coherent undo snapshot", () => {
  const before = diagram();
  const selection = { kind: "multiple" as const, nodeIds: ["left", "right"], edgeIds: ["internal"] };
  const after = translateSelection(before, selection, 1, 0);
  const undo = popUndoSnapshot(pushUndoSnapshot([], before));
  assert.ok(undo);
  assert.notDeepEqual(after, before);
  assert.deepEqual(undo.snapshot, before);
});
