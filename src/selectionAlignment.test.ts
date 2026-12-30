import assert from "node:assert/strict";
import test from "node:test";
import { alignOrDistributeNodes, normalizeMarqueeRect, selectItemsInMarquee } from "./selectionAlignment";
import type { Diagram, DiagramNode } from "./types";

function makeNode(id: string, x: number, y: number, width = 100, height = 60): DiagramNode {
  return {
    id,
    type: "rectangle",
    x,
    y,
    width,
    height,
    text: id,
    fill: "#fff",
    stroke: "#000",
    strokeWidth: 1.5,
    fontSize: 14,
  };
}

test("align left, center, and right position selected shapes correctly", () => {
  const nodes = [makeNode("a", 50, 20, 80, 40), makeNode("b", 120, 100, 160, 40)];
  const ids = new Set(["a", "b"]);

  const left = alignOrDistributeNodes(nodes, ids, "left").nodes;
  assert.deepEqual(left.map((n) => n.x), [50, 50]);

  const right = alignOrDistributeNodes(nodes, ids, "right").nodes;
  assert.deepEqual(right.map((n) => n.x + n.width), [280, 280]);

  const center = alignOrDistributeNodes(nodes, ids, "center").nodes;
  // Span is [50, 280] -> midpoint 165
  assert.deepEqual(center.map((n) => n.x + n.width / 2), [165, 165]);

  const middle = alignOrDistributeNodes(nodes, ids, "middle").nodes;
  // Span is [20, 140] -> midpoint 80
  assert.deepEqual(middle.map((n) => n.y + n.height / 2), [80, 80]);
});

test("distribute horizontally spaces 3+ shapes evenly with equal edge gaps", () => {
  const nodes = [
    makeNode("a", 0, 10, 100, 40),
    makeNode("b", 110, 10, 60, 40),
    makeNode("c", 300, 10, 100, 40),
  ];
  const result = alignOrDistributeNodes(nodes, new Set(["a", "b", "c"]), "distribute-h").nodes;
  const [a, b, c] = result;
  assert.equal(a.x, 0);
  assert.equal(c.x + c.width, 400);
  const gap1 = b.x - (a.x + a.width);
  const gap2 = c.x - (b.x + b.width);
  assert.ok(Math.abs(gap1 - gap2) < 0.001, `expected equal horizontal gaps, got ${gap1} and ${gap2}`);
  assert.equal(gap1, 70);
});

test("distribute vertically spaces 3+ shapes evenly with equal edge gaps", () => {
  const nodes = [
    makeNode("a", 10, 20, 100, 40),
    makeNode("b", 10, 70, 100, 80),
    makeNode("c", 10, 280, 100, 60),
  ];
  const result = alignOrDistributeNodes(nodes, new Set(["a", "b", "c"]), "distribute-v").nodes;
  const [a, b, c] = result;
  assert.equal(a.y, 20);
  assert.equal(c.y + c.height, 340);
  const gap1 = b.y - (a.y + a.height);
  const gap2 = c.y - (b.y + b.height);
  assert.ok(Math.abs(gap1 - gap2) < 0.001, `expected equal vertical gaps, got ${gap1} and ${gap2}`);
  assert.equal(gap1, 70);
});

test("distribute ignores fewer than 3 shapes and preserves outer bounds", () => {
  const nodes = [makeNode("a", 10, 10), makeNode("b", 200, 10)];
  const h = alignOrDistributeNodes(nodes, new Set(["a", "b"]), "distribute-h");
  assert.equal(h.movedIds.length, 0);
  assert.deepEqual(h.nodes, nodes);
});

test("marquee selection selects intersecting shapes and connectors regardless of drag direction", () => {
  const diagram: Diagram = {
    version: 1,
    nodes: [makeNode("n1", 50, 50, 100, 60), makeNode("n2", 250, 50, 100, 60), makeNode("far", 800, 800)],
    edges: [
      {
        id: "e1",
        type: "connector",
        start: { x: 150, y: 80 },
        end: { x: 250, y: 80 },
        stroke: "#000",
        strokeWidth: 1.5,
      },
      {
        id: "e-far",
        type: "connector",
        start: { x: 900, y: 900 },
        end: { x: 1000, y: 900 },
        stroke: "#000",
        strokeWidth: 1.5,
      },
    ],
  };

  // Dragged bottom-right to top-left
  const rect = normalizeMarqueeRect({ x: 380, y: 150 }, { x: 20, y: 20 });
  const sel = selectItemsInMarquee(diagram, rect);
  assert.deepEqual(sel, { kind: "multiple", nodeIds: ["n1", "n2"], edgeIds: ["e1"] });

  const single = selectItemsInMarquee(diagram, normalizeMarqueeRect({ x: 820, y: 820 }, { x: 840, y: 840 }));
  assert.deepEqual(single, { kind: "node", id: "far" });

  const empty = selectItemsInMarquee(diagram, normalizeMarqueeRect({ x: 500, y: 500 }, { x: 520, y: 520 }));
  assert.equal(empty, null);
});
