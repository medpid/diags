import assert from "node:assert/strict";
import test from "node:test";
import {
  addHierarchyChild,
  addHierarchyPeer,
  createHierarchyTemplate,
  layoutConnectedHierarchy,
} from "./layouts.ts";
import { popUndoSnapshot, pushUndoSnapshot } from "./diagramHistory.ts";
import type { Diagram, DiagramEdge, DiagramNode, HierarchyLayout } from "./types.ts";

function createNode(id: string, x: number, y: number, width = 100, height = 60): DiagramNode {
  return {
    id,
    type: "rectangle",
    x,
    y,
    width,
    height,
    text: `Label ${id}`,
    fill: "#fff",
    stroke: "#000",
    strokeWidth: 1.5,
    fontSize: 16,
  };
}

function createEdge(id: string, startId: string, endId: string): DiagramEdge {
  return {
    id,
    type: "connector",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 0 },
    startAttachment: { nodeId: startId },
    endAttachment: { nodeId: endId },
    stroke: "#000",
    strokeWidth: 1.5,
  };
}

function createHierarchy(): Diagram {
  return {
    version: 1,
    nodes: [
      createNode("root", 300, 240, 120, 70),
      createNode("branch-a", 10, 10),
      createNode("branch-b", 10, 10),
      createNode("task", 10, 10, 130, 70),
      createNode("unconnected", 900, 600),
    ],
    edges: [
      createEdge("root-a", "root", "branch-a"),
      createEdge("root-b", "root", "branch-b"),
      createEdge("a-task", "branch-a", "task"),
    ],
  };
}

function center(node: DiagramNode) {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

function makeIds(prefix: string): () => string {
  let index = 0;
  return () => `${prefix}-${index++}`;
}

function arranged(layout: Parameters<typeof layoutConnectedHierarchy>[2]) {
  const before = createHierarchy();
  const result = layoutConnectedHierarchy(before, "root", layout);
  assert.ok(result);
  return { before, result };
}

test("org chart lays out attached descendants top-down without altering their relationships", () => {
  const { before, result } = arranged("org-chart");
  const nodes = new Map(result.nodes.map((node) => [node.id, node]));
  const root = center(nodes.get("root")!);
  const branchA = center(nodes.get("branch-a")!);
  const branchB = center(nodes.get("branch-b")!);
  const task = center(nodes.get("task")!);

  assert.ok(branchA.y > root.y);
  assert.ok(branchB.y > root.y);
  assert.notEqual(branchA.x, branchB.x);
  assert.ok(task.y > branchA.y);
  assert.deepEqual(center(nodes.get("root")!), center(before.nodes[0]));
  assert.deepEqual(nodes.get("unconnected"), before.nodes.find((node) => node.id === "unconnected"));
  assert.deepEqual(result.edges, before.edges);
  assert.equal(nodes.get("task")?.text, "Label task");
});

test("classic mind map places root branches on both sides and keeps descendants outward", () => {
  const { result } = arranged("classic");
  const nodes = new Map(result.nodes.map((node) => [node.id, node]));
  const rootX = center(nodes.get("root")!).x;
  const branchAX = center(nodes.get("branch-a")!).x;
  const branchBX = center(nodes.get("branch-b")!).x;
  const taskX = center(nodes.get("task")!).x;

  assert.ok(branchAX > rootX);
  assert.ok(branchBX < rootX);
  assert.ok(taskX > branchAX);
});

test("timeline and directional tree presets lay out descendants in the requested direction", () => {
  const { result: timeline } = arranged("timeline");
  const timelineNodes = new Map(timeline.nodes.map((node) => [node.id, node]));
  assert.ok(center(timelineNodes.get("branch-a")!).x > center(timelineNodes.get("root")!).x);
  assert.ok(center(timelineNodes.get("task")!).x > center(timelineNodes.get("branch-a")!).x);

  const { result: leftTree } = arranged("left-tree");
  const leftNodes = new Map(leftTree.nodes.map((node) => [node.id, node]));
  assert.ok(center(leftNodes.get("branch-a")!).x < center(leftNodes.get("root")!).x);
  assert.ok(center(leftNodes.get("task")!).x < center(leftNodes.get("branch-a")!).x);
});

test("tree and bracket presets position the root's hierarchy below or to the right", () => {
  const { result: tree } = arranged("tree");
  const treeNodes = new Map(tree.nodes.map((node) => [node.id, node]));
  assert.ok(center(treeNodes.get("branch-a")!).y > center(treeNodes.get("root")!).y);

  const { result: bracket } = arranged("right-bracket");
  const bracketNodes = new Map(bracket.nodes.map((node) => [node.id, node]));
  assert.ok(center(bracketNodes.get("branch-a")!).x > center(bracketNodes.get("root")!).x);
  assert.ok(center(bracketNodes.get("task")!).x > center(bracketNodes.get("branch-a")!).x);

  const { result: leftBracket } = arranged("left-bracket");
  const leftBracketNodes = new Map(leftBracket.nodes.map((node) => [node.id, node]));
  assert.ok(center(leftBracketNodes.get("branch-a")!).x < center(leftBracketNodes.get("root")!).x);
  assert.ok(center(leftBracketNodes.get("task")!).x < center(leftBracketNodes.get("branch-a")!).x);

  const { result: rightTree } = arranged("right-tree");
  const rightTreeNodes = new Map(rightTree.nodes.map((node) => [node.id, node]));
  assert.ok(center(rightTreeNodes.get("branch-a")!).x > center(rightTreeNodes.get("root")!).x);
});

test("fishbone keeps main branches on the spine and alternates child ribs", () => {
  const { result } = arranged("fishbone");
  const nodes = new Map(result.nodes.map((node) => [node.id, node]));
  const root = center(nodes.get("root")!);
  const branchA = center(nodes.get("branch-a")!);
  const branchB = center(nodes.get("branch-b")!);
  const task = center(nodes.get("task")!);

  assert.equal(branchA.y, root.y);
  assert.equal(branchB.y, root.y);
  assert.ok(branchA.x < root.x);
  assert.ok(branchB.x < branchA.x);
  assert.notEqual(task.y, branchA.y);
});

test("free position and disconnected selections do not mutate the diagram", () => {
  const diagram = createHierarchy();
  assert.equal(layoutConnectedHierarchy(diagram, "root", "free-position"), null);
  assert.equal(layoutConnectedHierarchy(diagram, "unconnected", "tree"), null);
  assert.equal(layoutConnectedHierarchy(diagram, "missing", "tree"), null);
  assert.equal(diagram.nodes[0].x, 300);
});

test("every layout inserts an editable connected starter diagram with persistent template roles", () => {
  const layouts: HierarchyLayout[] = [
    "classic", "free-position", "tree", "org-chart", "timeline",
    "left-tree", "right-tree", "fishbone", "left-bracket", "right-bracket",
  ];

  for (const layout of layouts) {
    let id = 0;
    const template = createHierarchyTemplate(layout, () => `${layout}-${id++}`, { x: 520, y: 340 });
    const nodes = new Map(template.diagram.nodes.map((node) => [node.id, node]));
    assert.ok(template.diagram.nodes.length >= 5, `${layout} should have a useful starter hierarchy`);
    assert.equal(template.diagram.edges.length, template.diagram.nodes.length - 1);
    assert.equal(nodes.get(template.rootId)?.hierarchyLayout, layout);
    assert.ok(template.diagram.nodes.every((node) => node.hierarchyLayout === layout));
    for (const edge of template.diagram.edges) {
      assert.ok(nodes.has(edge.startAttachment?.nodeId ?? ""));
      assert.ok(nodes.has(edge.endAttachment?.nodeId ?? ""));
    }

    const persisted = JSON.parse(JSON.stringify(template.diagram)) as Diagram;
    assert.deepEqual(persisted, template.diagram);
  }

  const orgChart = createHierarchyTemplate("org-chart", makeIds("org"), { x: 0, y: 0 });
  assert.equal(orgChart.diagram.nodes.find((node) => node.id === orgChart.rootId)?.textColor, "#ffffff");
  assert.ok(orgChart.diagram.nodes.filter((node) => node.hierarchyRole === "role").every((node) => node.type === "rectangle"));

  const timeline = createHierarchyTemplate("timeline", makeIds("timeline"), { x: 0, y: 0 });
  assert.ok(timeline.diagram.nodes.filter((node) => node.hierarchyRole === "stage").every((node) => node.type === "diamond"));
  assert.ok(timeline.diagram.nodes.filter((node) => node.hierarchyRole === "task").every((node) => node.type === "rectangle"));
});

test("adding a child attaches it to the selected node and reapplies its saved template layout", () => {
  const template = createHierarchyTemplate("timeline", makeIds("timeline"), { x: 400, y: 250 });
  const stage = template.diagram.nodes.find((node) => node.hierarchyRole === "stage");
  assert.ok(stage);
  const originalEdges = template.diagram.edges.length;
  const child = addHierarchyChild(template.diagram, stage.id, makeIds("new"));
  assert.ok(child);
  const addedNode = child.diagram.nodes.find((node) => node.id === child.nodeId);
  assert.equal(addedNode?.hierarchyRole, "task");
  assert.equal(addedNode?.hierarchyLayout, "timeline");
  assert.equal(addedNode?.type, "rectangle");
  assert.ok(child.diagram.edges.some((edge) =>
    edge.startAttachment?.nodeId === stage.id && edge.endAttachment?.nodeId === child.nodeId,
  ));
  assert.equal(child.diagram.edges.length, originalEdges + 1);
  assert.equal(template.diagram.nodes.length + 1, child.diagram.nodes.length);
  assert.ok(child.diagram.nodes.find((node) => node.id === child.nodeId)!.x > stage.x);
});

test("adding a peer connects it to the same parent and preserves the peer's visual style", () => {
  const template = createHierarchyTemplate("classic", makeIds("classic"), { x: 360, y: 260 });
  const branch = template.diagram.nodes.find((node) => node.hierarchyRole === "branch");
  assert.ok(branch);
  const parentEdge = template.diagram.edges.find((edge) => edge.endAttachment?.nodeId === branch.id);
  assert.ok(parentEdge?.startAttachment?.nodeId);

  const peer = addHierarchyPeer(template.diagram, branch.id, makeIds("peer"));
  assert.ok(peer);
  const peerNode = peer.diagram.nodes.find((node) => node.id === peer.nodeId);
  assert.equal(peerNode?.hierarchyRole, branch.hierarchyRole);
  assert.equal(peerNode?.type, branch.type);
  assert.equal(peerNode?.fill, branch.fill);
  assert.ok(peer.diagram.edges.some((edge) =>
    edge.startAttachment?.nodeId === parentEdge.startAttachment?.nodeId &&
    edge.endAttachment?.nodeId === peer.nodeId,
  ));
  assert.equal(addHierarchyPeer(template.diagram, template.rootId, () => "unused"), null);
});

test("template growth records a restorable undo snapshot without changing the saved original", () => {
  const template = createHierarchyTemplate("org-chart", makeIds("org"), { x: 300, y: 220 });
  const original = JSON.parse(JSON.stringify(template.diagram)) as Diagram;
  const undoHistory = pushUndoSnapshot([], template.diagram);
  const role = template.diagram.nodes.find((node) => node.hierarchyRole === "role");
  assert.ok(role);
  const added = addHierarchyChild(template.diagram, role.id, () => "new-role");
  assert.ok(added);

  const undo = popUndoSnapshot(undoHistory);
  assert.ok(undo);
  assert.deepEqual(undo.snapshot, original);
  assert.deepEqual(template.diagram, original);
  assert.equal(undo.remaining.length, 0);
});
