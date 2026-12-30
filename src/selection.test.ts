import assert from "node:assert/strict";
import test from "node:test";
import { resolveConnectorPoints } from "./diagram";
import { popUndoSnapshot, pushUndoSnapshot } from "./diagramHistory";
import { applySelectionPropertyPatch } from "./selectionEditing";
import {
  selectAllCanvasItems,
  selectedItemIds,
  selectionForItemClick,
  shouldSelectAllOnCanvas,
  type Selection,
} from "./selectionModel";
import type { Diagram, DiagramEdge, DiagramNode } from "./types";

function node(id: string, type: DiagramNode["type"] = "rectangle", x = 0): DiagramNode {
  return {
    id,
    type,
    x,
    y: 0,
    width: 100,
    height: 60,
    text: id,
    fill: "#ffffff",
    stroke: "#667788",
    strokeWidth: 1.5,
    fontSize: 14,
    ...(type === "icon" ? { iconSvg: "<svg />", iconSource: "https://example.test/icon" } : {}),
  };
}

function edge(id: string, startId: string, endId: string): DiagramEdge {
  return {
    id,
    type: "connector",
    start: { x: 100, y: 30 },
    end: { x: 250, y: 30 },
    stroke: "#667788",
    strokeWidth: 1.5,
    startAttachment: { nodeId: startId },
    endAttachment: { nodeId: endId },
  };
}

function diagram(): Diagram {
  return {
    version: 1,
    nodes: [node("first"), node("icon", "icon", 250), node("untouched", "ellipse", 500)],
    edges: [edge("selected-edge", "first", "icon"), edge("untouched-edge", "icon", "untouched")],
  };
}

test("canvas select-all selects mixed canvas items and leaves empty diagrams unselected", () => {
  const current = diagram();
  assert.deepEqual(selectAllCanvasItems(current), {
    kind: "multiple",
    nodeIds: ["first", "icon", "untouched"],
    edgeIds: ["selected-edge", "untouched-edge"],
  });
  assert.equal(selectAllCanvasItems({ version: 1, nodes: [], edges: [] }), null);
});

test("Ctrl/Cmd/Shift-click toggles individual items in a mixed selection", () => {
  let selection: Selection = { kind: "node", id: "first" };
  selection = selectionForItemClick(selection, "edge", "selected-edge", {
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
  });
  assert.deepEqual(selectedItemIds(selection), { nodeIds: ["first"], edgeIds: ["selected-edge"] });
  selection = selectionForItemClick(selection, "node", "first", {
    ctrlKey: false,
    metaKey: true,
    shiftKey: false,
  });
  assert.deepEqual(selection, { kind: "edge", id: "selected-edge" });
  assert.equal(selectionForItemClick(selection, "edge", "selected-edge", {
    ctrlKey: false,
    metaKey: false,
    shiftKey: true,
  }), null);
  assert.deepEqual(
    selectionForItemClick(selection, "node", "icon", {
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
    }),
    { kind: "node", id: "icon" },
  );
});

test("Ctrl/Cmd+A is scoped to the focused canvas and never overrides editable fields", () => {
  const base = { key: "a", canvasFocused: true, editableTarget: false };
  assert.equal(shouldSelectAllOnCanvas({ ...base, ctrlKey: true, metaKey: false }), true);
  assert.equal(shouldSelectAllOnCanvas({ ...base, ctrlKey: false, metaKey: true }), true);
  assert.equal(shouldSelectAllOnCanvas({ ...base, ctrlKey: true, metaKey: false, editableTarget: true }), false);
  assert.equal(shouldSelectAllOnCanvas({ ...base, ctrlKey: true, metaKey: false, canvasFocused: false }), false);
  assert.equal(shouldSelectAllOnCanvas({ ...base, key: "x", ctrlKey: true, metaKey: false }), false);
});

test("batch properties update applicable selected shapes/connectors and preserve icon metadata", () => {
  const before = diagram();
  const selection: Selection = {
    kind: "multiple",
    nodeIds: ["first", "icon"],
    edgeIds: ["selected-edge"],
  };
  const after = applySelectionPropertyPatch(before, selection, {
    stroke: "#1d5ca8",
    strokeWidth: 3,
    fill: "#eaf3ff",
    width: 150,
    height: 80,
    fontSize: 18,
  });

  assert.deepEqual(
    after.nodes.slice(0, 2).map(({ stroke, strokeWidth, width, height, fontSize }) =>
      ({ stroke, strokeWidth, width, height, fontSize })),
    [
      { stroke: "#1d5ca8", strokeWidth: 3, width: 150, height: 80, fontSize: 18 },
      { stroke: "#1d5ca8", strokeWidth: 3, width: 150, height: 80, fontSize: 18 },
    ],
  );
  assert.equal(after.nodes[0].fill, "#eaf3ff");
  assert.equal(after.nodes[1].fill, "#ffffff");
  assert.equal(after.nodes[1].strokeEnabled, true);
  assert.equal(after.nodes[1].iconSource, "https://example.test/icon");
  assert.equal(after.edges[0].stroke, "#1d5ca8");
  assert.equal(after.edges[0].strokeWidth, 3);
  assert.equal(after.edges[1].stroke, before.edges[1].stroke);
  assert.equal(after.nodes[2].width, before.nodes[2].width);
});

test("geometry edits keep attached connectors live and can be restored by undo history", () => {
  const before = diagram();
  const initialPoints = resolveConnectorPoints(before.nodes, before.edges[0]);
  const selection: Selection = { kind: "multiple", nodeIds: ["first"], edgeIds: ["selected-edge"] };
  const edited = applySelectionPropertyPatch(before, selection, { width: 160, height: 90 });
  const movedPoints = resolveConnectorPoints(edited.nodes, edited.edges[0]);

  assert.deepEqual(edited.edges[0].startAttachment, before.edges[0].startAttachment);
  assert.deepEqual(edited.edges[0].endAttachment, before.edges[0].endAttachment);
  assert.notDeepEqual(movedPoints.start, initialPoints.start);

  const history = pushUndoSnapshot([], before);
  const previous = popUndoSnapshot(history);
  assert.ok(previous);
  assert.deepEqual(previous.snapshot, before);
});
