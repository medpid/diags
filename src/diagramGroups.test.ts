import assert from "node:assert/strict";
import test from "node:test";
import { copyCanvasSelection, pasteCanvasSelection } from "./canvasClipboard";
import {
  canGroupSelection,
  canUngroupSelection,
  groupSelection,
  groupingKeyboardAction,
  selectionForItemDrag,
  ungroupSelection,
} from "./diagramGroups";
import { popUndoSnapshot, pushUndoSnapshot } from "./diagramHistory";
import { resolveConnectorPoints } from "./diagram";
import { translateSelection } from "./selectionMovement";
import type { Diagram, DiagramEdge, DiagramNode } from "./types";

function node(id: string, x: number): DiagramNode {
  return {
    id,
    type: "rectangle",
    x,
    y: 20,
    width: 100,
    height: 60,
    text: id,
    fill: "#fff",
    stroke: "#667788",
    strokeWidth: 1.5,
    fontSize: 14,
  };
}

function edge(id: string, startId: string, endId: string): DiagramEdge {
  return {
    id,
    type: "connector",
    start: { x: 120, y: 50 },
    end: { x: 260, y: 50 },
    stroke: "#667788",
    strokeWidth: 1.5,
    route: "elbow",
    waypoints: [{ x: 190, y: 50 }, { x: 190, y: 90 }],
    startAttachment: { nodeId: startId },
    endAttachment: { nodeId: endId },
  };
}

function diagram(): Diagram {
  return {
    version: 1,
    nodes: [node("left", 20), node("right", 260)],
    edges: [edge("inside", "left", "right")],
  };
}

function ids() {
  let next = 0;
  return () => `generated-${++next}`;
}

const selection = {
  kind: "multiple" as const,
  nodeIds: ["left", "right"],
  edgeIds: ["inside"],
};

test("dragging any hit item in a pasted multi-selection keeps all pasted items together", () => {
  const original = diagram();
  const clipboard = copyCanvasSelection(original, selection);
  assert.ok(clipboard);
  const pasted = pasteCanvasSelection(clipboard, ids(), 28);
  const afterPaste: Diagram = {
    ...original,
    nodes: [...original.nodes, ...pasted.nodes],
    edges: [...original.edges, ...pasted.edges],
    groups: [...(original.groups ?? []), ...pasted.groups],
  };
  const dragSelection = selectionForItemDrag(
    afterPaste,
    pasted.selection,
    "node",
    pasted.nodes[1].id,
  );
  const connectorDragSelection = selectionForItemDrag(
    afterPaste,
    pasted.selection,
    "edge",
    pasted.edges[0].id,
  );
  assert.deepEqual(dragSelection, pasted.selection);
  assert.deepEqual(connectorDragSelection, pasted.selection);

  const moved = translateSelection(afterPaste, dragSelection, 17, -9);
  assert.deepEqual(
    moved.nodes.slice(-2).map(({ x, y }) => ({ x, y })),
    pasted.nodes.map(({ x, y }) => ({ x: x + 17, y: y - 9 })),
  );
  const pastedEdge = moved.edges.find((item) => item.id === pasted.edges[0].id);
  assert.ok(pastedEdge);
  assert.deepEqual(pastedEdge.waypoints, pasted.edges[0].waypoints?.map(({ x, y }) => ({ x: x + 17, y: y - 9 })));
  assert.equal(pastedEdge.startAttachment?.nodeId, pasted.nodes[0].id);
  assert.equal(pastedEdge.endAttachment?.nodeId, pasted.nodes[1].id);
});

test("group and ungroup persist membership and are undoable without changing diagram elements", () => {
  const before = diagram();
  assert.equal(canGroupSelection(before, selection), true);
  const grouped = groupSelection(before, selection, () => "group-one");
  assert.ok(grouped);
  assert.deepEqual(grouped.diagram.groups, [{
    id: "group-one",
    nodeIds: ["left", "right"],
    edgeIds: ["inside"],
  }]);
  assert.equal(canGroupSelection(grouped.diagram, grouped.selection), false);
  assert.equal(canUngroupSelection(grouped.diagram, { kind: "node", id: "left" }), true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(grouped.diagram)),
    grouped.diagram,
    "group membership survives JSON save/load serialization",
  );
  const groupUndo = popUndoSnapshot(pushUndoSnapshot([], before));
  assert.ok(groupUndo);
  assert.deepEqual(groupUndo.snapshot, before);

  const ungrouped = ungroupSelection(grouped.diagram, grouped.selection);
  assert.ok(ungrouped);
  assert.deepEqual(ungrouped.diagram.groups, []);
  assert.deepEqual(ungrouped.diagram.nodes, before.nodes);
  assert.deepEqual(ungrouped.diagram.edges, before.edges);
  const ungroupUndo = popUndoSnapshot(pushUndoSnapshot([], grouped.diagram));
  assert.ok(ungroupUndo);
  assert.deepEqual(ungroupUndo.snapshot.groups, grouped.diagram.groups);
});

test("copying and pasting a complete group remaps its persisted membership", () => {
  const grouped = groupSelection(diagram(), selection, () => "group-one");
  assert.ok(grouped);
  const clipboard = copyCanvasSelection(grouped.diagram, grouped.selection);
  assert.ok(clipboard);
  assert.deepEqual(clipboard.groups, grouped.diagram.groups);
  const pasted = pasteCanvasSelection(clipboard, ids(), 28);
  assert.equal(pasted.groups.length, 1);
  assert.notEqual(pasted.groups[0].id, "group-one");
  assert.deepEqual(pasted.groups[0].nodeIds, pasted.nodes.map((item) => item.id));
  assert.deepEqual(pasted.groups[0].edgeIds, pasted.edges.map((item) => item.id));
});

test("clicking one grouped member selects and moves the whole group with its attached connector", () => {
  const before = diagram();
  const grouped = groupSelection(before, selection, () => "group-one");
  assert.ok(grouped);
  const dragSelection = selectionForItemDrag(
    grouped.diagram,
    { kind: "node", id: "left" },
    "node",
    "left",
  );
  assert.deepEqual(dragSelection, grouped.selection);
  const moved = translateSelection(grouped.diagram, dragSelection, 13, 7);
  const movedInside = moved.edges.find((item) => item.id === "inside");
  assert.ok(movedInside);
  assert.deepEqual(resolveConnectorPoints(moved.nodes, movedInside), {
    start: { x: 133, y: 57 },
    end: { x: 273, y: 57 },
  });
  assert.deepEqual(movedInside.startAttachment, grouped.diagram.edges[0].startAttachment);
  assert.deepEqual(movedInside.endAttachment, grouped.diagram.edges[0].endAttachment);
});

test("Ctrl/Cmd+G and Ctrl/Cmd+Shift+G shortcuts are canvas-scoped", () => {
  const base = {
    key: "g",
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    canvasFocused: true,
    editableTarget: false,
    canGroup: true,
    canUngroup: true,
  };
  assert.equal(groupingKeyboardAction(base), "group");
  assert.equal(groupingKeyboardAction({ ...base, ctrlKey: false, metaKey: true }), "group");
  assert.equal(groupingKeyboardAction({ ...base, shiftKey: true }), "ungroup");
  assert.equal(groupingKeyboardAction({ ...base, canvasFocused: false }), undefined);
  assert.equal(groupingKeyboardAction({ ...base, editableTarget: true }), undefined);
  assert.equal(groupingKeyboardAction({ ...base, canGroup: false }), undefined);
  assert.equal(groupingKeyboardAction({ ...base, shiftKey: true, canUngroup: false }), undefined);
});

