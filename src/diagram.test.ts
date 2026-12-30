import assert from "node:assert/strict";
import test from "node:test";
import {
  attachEdgeEndpoint,
  boundaryPoint,
  centeredShapeAnchor,
  chooseShapeSide,
  clearAttachmentPointHints,
  cloudPath,
  connectorPath,
  connectorDasharray,
  customShapeDetailPath,
  customShapeOutlinePoints,
  customShapePath,
  connectorWaypointHandles,
  connectionPointById,
  containsPoint,
  CONNECTOR_ROUTE_CLEARANCE,
  databasePath,
  documentPath,
  editConnectorWaypoint,
  annotationPath,
  iconBorderStyle,
  iconArtworkLayout,
  moveConnectorBody,
  nearestConnectionPoint,
  nodeResizePoints,
  NODE_BORDER_RADIUS,
  resizeNode,
  resolveConnectorGeometry,
  resolveConnectorPoints,
  shapeConnectionPoints,
  strokeWidthToSvgUnits,
  updateConnectorWaypoint,
} from "./diagram.ts";
import type { DiagramEdge, DiagramNode } from "./types.ts";
import { popUndoSnapshot, pushUndoSnapshot } from "./diagramHistory.ts";
import { fitTextToShapeCell, getNodeTextCells, getShapeTextCellLayout, updateNodeTextCell } from "./shapeTextCells.ts";

function createNode(id: string, type: DiagramNode["type"], x: number, y: number): DiagramNode {
  return {
    id,
    type,
    x,
    y,
    width: 100,
    height: 60,
    text: id,
    fill: "#fff",
    stroke: "#000",
    strokeWidth: 1.5,
    fontSize: 16,
  };
}

function createEdge(startAttachment: string, endAttachment: string): DiagramEdge {
  return {
    id: "edge",
    type: "connector",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 0 },
    startAttachment: { nodeId: startAttachment },
    endAttachment: { nodeId: endAttachment },
    stroke: "#000",
    strokeWidth: 1.5,
  };
}

test("connects rectangle boundaries and follows shapes after they move", () => {
  const left = createNode("left", "rectangle", 0, 0);
  const right = createNode("right", "rectangle", 200, 0);
  const edge = createEdge(left.id, right.id);

  assert.deepEqual(resolveConnectorPoints([left, right], edge), {
    start: { x: 100, y: 30 },
    end: { x: 200, y: 30 },
  });

  right.x = 280;
  assert.deepEqual(resolveConnectorPoints([left, right], edge), {
    start: { x: 100, y: 30 },
    end: { x: 280, y: 30 },
  });
});

test("snaps connectors to ellipse and diamond outlines", () => {
  assert.deepEqual(
    boundaryPoint(createNode("ellipse", "ellipse", 0, 0), { x: 200, y: 30 }),
    { x: 100, y: 30 },
  );
  assert.deepEqual(
    boundaryPoint(createNode("diamond", "diamond", 0, 0), { x: 200, y: 30 }),
    { x: 100, y: 30 },
  );
  assert.equal(containsPoint(createNode("diamond", "diamond", 0, 0), { x: 50, y: 30 }), true);
  assert.equal(containsPoint(createNode("diamond", "diamond", 0, 0), { x: 5, y: 5 }), false);
});

test("uses the midpoint of the correct-facing side for every orientation", () => {
  const node = createNode("node", "rectangle", 100, 100);

  assert.equal(chooseShapeSide(node, { x: 250, y: 130 }), "right");
  assert.deepEqual(centeredShapeAnchor(node, { x: 250, y: 130 }), { x: 200, y: 130 });
  assert.equal(chooseShapeSide(node, { x: -50, y: 130 }), "left");
  assert.deepEqual(centeredShapeAnchor(node, { x: -50, y: 130 }), { x: 100, y: 130 });
  assert.equal(chooseShapeSide(node, { x: 150, y: -50 }), "top");
  assert.deepEqual(centeredShapeAnchor(node, { x: 150, y: -50 }), { x: 150, y: 100 });
  assert.equal(chooseShapeSide(node, { x: 150, y: 250 }), "bottom");
  assert.deepEqual(centeredShapeAnchor(node, { x: 150, y: 250 }), { x: 150, y: 160 });
});

test("provides eight connection points along each supported shape outline", () => {
  for (const type of [
    "rectangle", "ellipse", "diamond", "document", "database", "data-store", "cloud", "annotation", "text", "icon",
  ] as const) {
    const points = shapeConnectionPoints(createNode(type, type, 10, 20));
    assert.equal(points.length, 8);
    assert.equal(new Set(points.map(({ id }) => id)).size, 8);
    assert.ok(points.some(({ id }) => id === "top-left"));
    assert.ok(points.some(({ id }) => id === "right"));
    assert.ok(points.some(({ id }) => id === "bottom"));
  }

  const ellipse = shapeConnectionPoints(createNode("ellipse", "ellipse", 10, 20));
  for (const { point } of ellipse) {
    const normalized =
      ((point.x - 60) / 50) ** 2 + ((point.y - 50) / 30) ** 2;
    assert.ok(Math.abs(normalized - 1) < 1e-9);
  }
});

test("flowchart and technical symbols generate real outlines and boundary ports", () => {
  const document = createNode("document", "document", 20, 30);
  const database = createNode("database", "database", 180, 30);
  const cloud = createNode("cloud", "cloud", 340, 30);
  const annotation = createNode("annotation", "annotation", 500, 30);

  assert.match(documentPath(document), /^M 20 30 H/);
  assert.match(databasePath(database), /^M 180 /);
  assert.match(cloudPath(cloud), /^M /);
  assert.match(annotationPath(annotation), /^M 500 30 H/);

  for (const node of [document, database, cloud, annotation]) {
    const ports = shapeConnectionPoints(node);
    assert.equal(ports.length, 8);
    assert.ok(ports.every(({ point }) => containsPoint(node, point)));
    const rightBoundary = boundaryPoint(node, { x: node.x + node.width * 2, y: node.y + node.height / 2 });
    assert.ok(containsPoint(node, rightBoundary));
    assert.ok(!containsPoint(node, { x: rightBoundary.x + 0.1, y: rightBoundary.y }));
  }

  const saved = [document, database, cloud, annotation, createNode("store", "data-store", 660, 30)];
  const loaded = JSON.parse(JSON.stringify(saved)) as DiagramNode[];
  assert.deepEqual(loaded.map(({ type }) => type), [
    "document", "database", "cloud", "annotation", "data-store",
  ]);
  assert.deepEqual(loaded.map(({ width, height }) => [width, height]), saved.map(({ width, height }) => [width, height]));
});

test("connectors snap to and follow ports on database and cloud symbols", () => {
  const cloud = createNode("cloud", "cloud", 10, 20);
  const peer = createNode("peer", "rectangle", 260, 20);
  const cloudPort = shapeConnectionPoints(cloud).find(({ id }) => id === "right")?.point;
  assert.ok(cloudPort);
  const attached = attachEdgeEndpoint([cloud, peer], createEdge(cloud.id, peer.id), "start", cloudPort);

  assert.deepEqual(attached.startAttachment, { nodeId: cloud.id, pointId: "right" });
  const resizedCloud = { ...cloud, width: 180, height: 100 };
  const loaded = JSON.parse(JSON.stringify(attached)) as DiagramEdge;
  assert.deepEqual(
    resolveConnectorPoints([resizedCloud, peer], loaded).start,
    connectionPointById(resizedCloud, "right"),
  );
});

test("dashed connector styling is explicit and survives serialization", () => {
  const edge: DiagramEdge = {
    ...createEdge("left", "right"),
    route: "elbow",
    lineStyle: "dashed",
  };
  const loaded = JSON.parse(JSON.stringify(edge)) as DiagramEdge;

  assert.equal(connectorDasharray(loaded.lineStyle), "8 5");
  assert.equal(connectorDasharray("solid"), undefined);
  assert.equal(connectorDasharray("dotted"), "1 5");
  assert.equal(loaded.route, "elbow");
  assert.equal(loaded.lineStyle, "dashed");
  assert.deepEqual(loaded.startAttachment, edge.startAttachment);
  assert.deepEqual(loaded.endAttachment, edge.endAttachment);
});

test("general and arrow shapes have editable outlines, boundary ports, and resizable JSON geometry", () => {
  const customTypes = [
    "rounded-rectangle", "note", "square", "circle", "pill", "parallelogram",
    "hexagon", "triangle", "tape", "table", "isometric-box", "chevron",
    "stepped-panel", "wave-panel", "folder", "callout", "person",
    "partial-circle", "half-circle", "curved-pentagon", "split-panel",
    "layered-panel", "loop-arrow", "curved-arrow", "right-arrow", "left-arrow",
    "up-arrow", "down-arrow", "block-arrow", "chevron-arrow", "bidirectional-arrow",
    "notched-arrow", "bent-arrow", "turn-arrow", "callout-arrow", "expand-arrow",
    "return-arrow", "dashed-arrow-shape", "striped-arrow-shape", "direction-marker",
  ] as const;
  for (const type of customTypes) {
    const node = createNode(type, type, 30, 40);
    const outline = customShapeOutlinePoints(node);
    const path = customShapePath(node);
    assert.ok(outline.length >= 3, `${type} has an outline for hit testing`);
    assert.match(path, /^M /, `${type} renders as an SVG path`);
    assert.equal(shapeConnectionPoints(node).length, 8, `${type} exposes eight connector ports`);
    assert.ok(shapeConnectionPoints(node).every(({ point }) => containsPoint(node, point)), `${type} ports follow its outline`);
    assert.ok(nodeResizePoints(node).every(({ point }) =>
      point.x <= node.x || point.x >= node.x + node.width || point.y <= node.y || point.y >= node.y + node.height,
    ), `${type} keeps its resize handles outside the connection boundary`);
    const resized = resizeNode(node, "se", { x: 180, y: 120 });
    assert.deepEqual([resized.width, resized.height], [150, 80]);
    const loaded = JSON.parse(JSON.stringify(resized)) as DiagramNode;
    assert.equal(loaded.type, type);
    assert.match(customShapePath(loaded), /^M /);
  }
  assert.match(customShapeDetailPath(createNode("table", "table", 0, 0)) ?? "", /V .*M/);
  assert.match(customShapeDetailPath(createNode("isometric", "isometric-box", 0, 0)) ?? "", /L/);
  assert.match(customShapeDetailPath(createNode("striped", "striped-arrow-shape", 0, 0)) ?? "", /V/);
});

test("resizes from edges and corners while keeping the opposite anchor fixed", () => {
  const node = createNode("resizable", "rectangle", 10, 20);
  const southeast = resizeNode(node, "se", { x: 160, y: 100 });
  assert.deepEqual(
    { x: southeast.x, y: southeast.y, width: southeast.width, height: southeast.height },
    { x: 10, y: 20, width: 150, height: 80 },
  );

  const northwest = resizeNode(node, "nw", { x: -20, y: -10 });
  assert.deepEqual(
    { x: northwest.x, y: northwest.y, width: northwest.width, height: northwest.height },
    { x: -20, y: -10, width: 130, height: 90 },
  );

  const east = resizeNode(node, "e", { x: 140, y: 50 });
  assert.deepEqual(
    { x: east.x, y: east.y, width: east.width, height: east.height },
    { x: 10, y: 20, width: 130, height: 60 },
  );
});

test("enforces minimum dimensions and preserves aspect ratio only when requested", () => {
  const node = createNode("resizable", "icon", 10, 20);
  const minimum = resizeNode(node, "nw", { x: 105, y: 75 });
  assert.deepEqual(
    { x: minimum.x, y: minimum.y, width: minimum.width, height: minimum.height },
    { x: 86, y: 56, width: 24, height: 24 },
  );

  const free = resizeNode(node, "se", { x: 160, y: 100 });
  assert.deepEqual([free.width, free.height], [150, 80]);

  const locked = resizeNode(node, "se", { x: 160, y: 100 }, true);
  assert.equal(locked.width / locked.height, node.width / node.height);
  assert.deepEqual([locked.x, locked.y], [node.x, node.y]);
});

test("selected shape resize handles are distinct from its connection ports", () => {
  const node = createNode("resizable", "ellipse", 10, 20);
  const resizePoints = nodeResizePoints(node);
  const ports = shapeConnectionPoints(node);

  assert.equal(resizePoints.length, 8);
  assert.equal(new Set(resizePoints.map(({ handle }) => handle)).size, 8);
  assert.equal(new Set(resizePoints.map(({ point }) => `${point.x},${point.y}`)).size, 8);
  assert.ok(resizePoints.every(({ point }) => !ports.some((port) =>
    Math.hypot(point.x - port.point.x, point.y - port.point.y) < 10,
  )));
});

test("resizing an attached node updates port geometry without detaching connectors", () => {
  const resized = createNode("resized", "icon", 10, 20);
  const peer = createNode("peer", "rectangle", 300, 20);
  const edge: DiagramEdge = {
    ...createEdge(resized.id, peer.id),
    startAttachment: { nodeId: resized.id, pointId: "right" },
    endAttachment: { nodeId: peer.id, pointId: "left" },
  };
  const nextNode = resizeNode(resized, "e", { x: 160, y: 50 });
  const nextEdge = clearAttachmentPointHints([edge], resized.id)[0];
  const loadedEdge = JSON.parse(JSON.stringify(nextEdge)) as DiagramEdge;

  assert.deepEqual(nextEdge.startAttachment, { nodeId: resized.id });
  assert.deepEqual(nextEdge.endAttachment, edge.endAttachment);
  assert.deepEqual(resolveConnectorPoints([nextNode, peer], loadedEdge), {
    start: { x: 160, y: 50 },
    end: { x: 300, y: 50 },
  });
});

test("icon connection points follow the rounded border path", () => {
  const icon = createNode("icon", "icon", 10, 20);
  const rectangle = createNode("rectangle", "rectangle", 10, 20);

  assert.deepEqual(shapeConnectionPoints(icon), shapeConnectionPoints(rectangle));
  const topLeft = shapeConnectionPoints(icon).find(({ id }) => id === "top-left")?.point;
  assert.deepEqual(topLeft, {
    x: icon.x + NODE_BORDER_RADIUS * (1 - Math.SQRT1_2),
    y: icon.y + NODE_BORDER_RADIUS * (1 - Math.SQRT1_2),
  });
});

test("snaps a connector endpoint to the nearest visible corner or edge handle", () => {
  const left = createNode("left", "rectangle", 0, 0);
  const right = createNode("right", "rectangle", 200, 0);
  const edge = createEdge(left.id, right.id);
  const targetPoint = shapeConnectionPoints(right).find(({ id }) => id === "top-right")?.point;
  assert.ok(targetPoint);
  assert.equal(nearestConnectionPoint(right, { x: 301, y: 1 }, 10)?.id, "top-right");

  const attached = attachEdgeEndpoint([left, right], edge, "end", { x: 299, y: 1 });
  assert.deepEqual(attached.endAttachment, { nodeId: "right", pointId: "top-right" });
  assert.deepEqual(attached.end, targetPoint);
  assert.deepEqual(resolveConnectorPoints([left, right], attached).end, targetPoint);
});

test("drawing a connector from one visible port to another keeps both attachments", () => {
  const left = createNode("left", "rectangle", 0, 0);
  const right = createNode("right", "rectangle", 200, 0);
  const freeEdge = {
    ...createEdge(left.id, right.id),
    startAttachment: undefined,
    endAttachment: undefined,
  };
  const leftPort = shapeConnectionPoints(left).find(({ id }) => id === "right")?.point;
  const rightPort = shapeConnectionPoints(right).find(({ id }) => id === "left")?.point;
  assert.ok(leftPort);
  assert.ok(rightPort);

  const started = attachEdgeEndpoint([left, right], freeEdge, "start", leftPort);
  const completed = {
    ...attachEdgeEndpoint([left, right], started, "end", rightPort),
    route: "elbow" as const,
    waypoints: [{ x: 150, y: 30 }, { x: 150, y: 30 }],
  };

  assert.deepEqual(completed.startAttachment, { nodeId: "left", pointId: "right" });
  assert.deepEqual(completed.endAttachment, { nodeId: "right", pointId: "left" });
  assert.deepEqual(resolveConnectorPoints([left, right], completed), {
    start: leftPort,
    end: rightPort,
  });

  const loaded = JSON.parse(JSON.stringify(completed)) as DiagramEdge;
  assert.deepEqual(loaded.startAttachment, completed.startAttachment);
  assert.deepEqual(loaded.endAttachment, completed.endAttachment);
  assert.deepEqual(loaded.waypoints, completed.waypoints);
  assert.deepEqual(resolveConnectorPoints([left, right], loaded), {
    start: leftPort,
    end: rightPort,
  });
  assert.equal(connectorPath(leftPort, rightPort, loaded.route, loaded.waypoints), "M 100 30 L 200 30");
});

test("moving an attached connector body preserves its node relationships", () => {
  const left = createNode("left", "rectangle", 0, 0);
  const right = createNode("right", "rectangle", 200, 0);
  const edge = {
    ...createEdge(left.id, right.id),
    route: "elbow" as const,
    waypoints: [{ x: 150, y: 30 }, { x: 150, y: 30 }],
  };
  const origin = { ...edge, ...resolveConnectorPoints([left, right], edge) };
  const movedBody = moveConnectorBody(edge, origin, 60, 40);

  assert.deepEqual(movedBody.startAttachment, edge.startAttachment);
  assert.deepEqual(movedBody.endAttachment, edge.endAttachment);
  assert.deepEqual(movedBody.waypoints, [{ x: 210, y: 70 }, { x: 210, y: 70 }]);
  assert.deepEqual(resolveConnectorPoints([left, right], movedBody), {
    start: { x: 100, y: 30 },
    end: { x: 200, y: 30 },
  });

  left.x = 40;
  assert.deepEqual(resolveConnectorPoints([left, right], movedBody), {
    start: { x: 140, y: 30 },
    end: { x: 200, y: 30 },
  });

  left.y = 80;
  right.x = 280;
  right.y = 80;
  assert.deepEqual(resolveConnectorPoints([left, right], movedBody), {
    start: { x: 140, y: 110 },
    end: { x: 280, y: 110 },
  });
});

test("moving an attached shape clears its manual port hint but preserves attachment", () => {
  const left = createNode("left", "rectangle", 0, 0);
  const right = createNode("right", "rectangle", 200, 0);
  const edge = {
    ...createEdge(left.id, right.id),
    startAttachment: { nodeId: left.id, pointId: "top-right" as const },
  };
  const movedEdges = clearAttachmentPointHints([edge], left.id);

  assert.deepEqual(movedEdges[0].startAttachment, { nodeId: "left" });
  assert.deepEqual(movedEdges[0].endAttachment, { nodeId: "right" });
  assert.deepEqual(resolveConnectorPoints([left, right], movedEdges[0]).start, { x: 100, y: 30 });
});

test("recalculates left-right and top-bottom anchors when endpoints move across sides", () => {
  const left = createNode("left", "rectangle", 0, 100);
  const right = createNode("right", "rectangle", 200, 100);
  const edge = createEdge(left.id, right.id);

  assert.deepEqual(resolveConnectorPoints([left, right], edge), {
    start: { x: 100, y: 130 },
    end: { x: 200, y: 130 },
  });

  right.x = 50;
  right.y = -100;
  assert.deepEqual(resolveConnectorPoints([left, right], edge), {
    start: { x: 50, y: 100 },
    end: { x: 100, y: -40 },
  });

  right.x = 200;
  right.y = 100;
  assert.deepEqual(resolveConnectorPoints([left, right], edge), {
    start: { x: 100, y: 130 },
    end: { x: 200, y: 130 },
  });
});

test("reattaches a dragged connector endpoint to the intended shape", () => {
  const left = createNode("left", "rectangle", 0, 0);
  const right = createNode("right", "rectangle", 200, 0);
  const edge = createEdge(left.id, right.id);
  const reattached = attachEdgeEndpoint([left, right], edge, "end", { x: 205, y: 30 });

  assert.deepEqual(reattached.endAttachment, { nodeId: "right", pointId: "left" });
  assert.deepEqual(reattached.end, { x: 200, y: 30 });
  assert.deepEqual(resolveConnectorPoints([left, right], reattached), {
    start: { x: 100, y: 30 },
    end: { x: 200, y: 30 },
  });

  right.x = 280;
  assert.deepEqual(resolveConnectorPoints([left, right], reattached).end, { x: 280, y: 30 });
});

test("detaches a connector endpoint when it is dropped outside shapes", () => {
  const left = createNode("left", "rectangle", 0, 0);
  const right = createNode("right", "rectangle", 200, 0);
  const edge = createEdge(left.id, right.id);
  const detached = attachEdgeEndpoint([left, right], edge, "end", { x: 400, y: 180 });

  assert.equal(detached.endAttachment, undefined);
  assert.deepEqual(detached.end, { x: 400, y: 180 });
});

test("creates separate straight, elbow and curved connector paths", () => {
  const start = { x: 10, y: 20 };
  const end = { x: 110, y: 80 };

  assert.equal(connectorPath(start, end, "straight"), "M 10 20 L 110 80");
  assert.equal(connectorPath(start, end, "elbow"), "M 10 20 L 60 20 L 60 80 L 110 80");
  assert.equal(connectorPath(start, end, "curved"), "M 10 20 C 60 20, 60 80, 110 80");
});

test("reroutes overlapping straight, elbow, and curved connectors with orthogonal clearance", () => {
  const source = createNode("source", "rectangle", 0, 0);
  const target = createNode("target", "rectangle", 340, 0);
  const borderBlocker = createNode("border", "rectangle", 130, 30);
  borderBlocker.width = 170;
  borderBlocker.height = 50;
  const nodes = [source, target, borderBlocker];

  for (const route of ["straight", "elbow", "curved"] as const) {
    const edge = {
      ...createEdge(source.id, target.id),
      route,
      startAttachment: { nodeId: source.id, pointId: "right" as const },
      endAttachment: { nodeId: target.id, pointId: "left" as const },
    };
    const geometry = resolveConnectorGeometry(nodes, edge);
    const expectedPorts = resolveConnectorPoints(nodes, edge);

    assert.equal(containsPoint(borderBlocker, { x: 200, y: 30 }), true, "the direct route overlaps the blocker's top outline");
    assert.equal(geometry.rerouted, true);
    assert.equal(geometry.route, "elbow");
    assert.deepEqual({ start: geometry.start, end: geometry.end }, expectedPorts);
    assert.equal(containsPoint(source, geometry.start), true);
    assert.equal(containsPoint(target, geometry.end), true);

    const routedPoints = [geometry.start, ...geometry.waypoints, geometry.end];
    for (let index = 1; index < routedPoints.length; index += 1) {
      const from = routedPoints[index - 1];
      const to = routedPoints[index];
      assert.ok(from.x === to.x || from.y === to.y, "the obstacle bypass uses 90-degree segments");
      assert.equal(segmentIntersectsExpandedNode(from, to, borderBlocker, CONNECTOR_ROUTE_CLEARANCE), false);
      const steps = Math.max(2, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y)));
      for (let step = 1; step < steps; step += 1) {
        const ratio = step / steps;
        const sample = {
          x: from.x + (to.x - from.x) * ratio,
          y: from.y + (to.y - from.y) * ratio,
        };
        assert.equal(containsPoint(borderBlocker, sample), false, "the rerouted line clears the blocker outline");
      }
    }
  }
});

test("routes around an oval in the attached-port channel without changing its terminals", () => {
  const source = createNode("oval-source", "rectangle", 0, 0);
  const target = createNode("oval-target", "rectangle", 340, 0);
  const oval = createNode("oval-blocker", "ellipse", 150, 0);
  const edge = {
    ...createEdge(source.id, target.id),
    route: "straight" as const,
    startAttachment: { nodeId: source.id, pointId: "right" as const },
    endAttachment: { nodeId: target.id, pointId: "left" as const },
  };
  const geometry = resolveConnectorGeometry([source, target, oval], edge);

  assert.equal(containsPoint(oval, { x: 200, y: 30 }), true);
  assert.equal(geometry.rerouted, true);
  assert.deepEqual({ start: geometry.start, end: geometry.end }, resolveConnectorPoints([source, target, oval], edge));
  assert.equal(containsPoint(source, geometry.start), true);
  assert.equal(containsPoint(target, geometry.end), true);
  assert.ok(geometry.waypoints.some((point) =>
    point.y <= oval.y - CONNECTOR_ROUTE_CLEARANCE ||
    point.y >= oval.y + oval.height + CONNECTOR_ROUTE_CLEARANCE,
  ));
});

test("shows and edits route-specific bend handles", () => {
  const start = { x: 10, y: 20 };
  const end = { x: 110, y: 80 };
  const straightHandles = connectorWaypointHandles(start, end, "straight");
  assert.deepEqual(straightHandles, [{ x: 60, y: 50 }]);
  const straightWaypoints = editConnectorWaypoint(start, end, "straight", undefined, 0, { x: 70, y: 50 });
  assert.equal(connectorPath(start, end, "straight", straightWaypoints), "M 10 20 L 70 50 L 110 80");

  const elbowHandles = connectorWaypointHandles(start, end, "elbow");
  assert.deepEqual(elbowHandles, [{ x: 60, y: 20 }, { x: 60, y: 80 }]);
  const elbowWaypoints = editConnectorWaypoint(start, end, "elbow", undefined, 1, { x: 90, y: 35 });
  assert.deepEqual(elbowWaypoints, [{ x: 60, y: 20 }, { x: 90, y: 35 }]);
  assert.equal(connectorPath(start, end, "elbow", elbowWaypoints), "M 10 20 L 90 20 L 90 35 L 110 35 L 110 80");
  const alignedElbow = connectorPath(
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    "elbow",
    editConnectorWaypoint({ x: 0, y: 0 }, { x: 100, y: 0 }, "elbow", undefined, 1, { x: 50, y: 30 }),
  );
  assert.equal(alignedElbow, "M 0 0 L 50 0 L 50 30 L 100 30 L 100 0");

  const curvedHandles = connectorWaypointHandles(start, end, "curved");
  assert.deepEqual(curvedHandles, [{ x: 60, y: 20 }, { x: 60, y: 80 }]);
  const curvedWaypoints = editConnectorWaypoint(start, end, "curved", undefined, 0, { x: 20, y: 50 });
  assert.equal(connectorPath(start, end, "curved", curvedWaypoints), "M 10 20 C 20 50, 60 80, 110 80");
});

function segmentIntersectsExpandedNode(
  from: { x: number; y: number },
  to: { x: number; y: number },
  node: DiagramNode,
  clearance: number,
): boolean {
  const left = node.x - clearance;
  const right = node.x + node.width + clearance;
  const top = node.y - clearance;
  const bottom = node.y + node.height + clearance;
  if (from.y === to.y) {
    return from.y > top && from.y < bottom &&
      Math.max(from.x, to.x) > left && Math.min(from.x, to.x) < right;
  }
  return from.x > left && from.x < right &&
    Math.max(from.y, to.y) > top && Math.min(from.y, to.y) < bottom;
}

test("editing a connector waypoint preserves both attached port relationships", () => {
  const left = createNode("left", "rectangle", 0, 0);
  const right = createNode("right", "rectangle", 200, 0);
  const edge: DiagramEdge = {
    ...createEdge(left.id, right.id),
    route: "elbow",
    waypoints: [{ x: 150, y: 30 }, { x: 150, y: 30 }],
  };
  const reshaped = updateConnectorWaypoint([left, right], edge, 0, { x: 160, y: 70 });

  assert.deepEqual(reshaped.startAttachment, edge.startAttachment);
  assert.deepEqual(reshaped.endAttachment, edge.endAttachment);
  assert.deepEqual(resolveConnectorPoints([left, right], reshaped), {
    start: { x: 100, y: 30 },
    end: { x: 200, y: 30 },
  });
  assert.deepEqual(reshaped.waypoints, [{ x: 160, y: 70 }, { x: 150, y: 30 }]);
});

test("converts half-point and point strokes to SVG pixel widths", () => {
  assert.equal(strokeWidthToSvgUnits(0.5), 2 / 3);
  assert.equal(strokeWidthToSvgUnits(1.5), 2);
});

test("icon border rendering respects enablement, color, and thickness", () => {
  const icon = createNode("icon", "icon", 0, 0);
  assert.equal(iconBorderStyle(icon), undefined);
  assert.deepEqual(
    iconBorderStyle({ ...icon, strokeEnabled: true, stroke: "#123abc", strokeWidth: 3 }),
    { stroke: "#123abc", strokeWidth: 4 },
  );
  assert.deepEqual(
    iconBorderStyle({ ...icon, strokeEnabled: true, stroke: "#123abc", strokeWidth: 3 }, true),
    { stroke: "#356fd3", strokeWidth: 5 },
  );
  assert.deepEqual(
    iconBorderStyle({ ...icon, strokeEnabled: true, stroke: "transparent" }),
    { stroke: "#66758b", strokeWidth: 2 },
  );
});

test("resizes catalog artwork and its label with the icon bounds", () => {
  const icon = {
    ...createNode("aws", "icon", 10, 20),
    width: 96,
    height: 104,
    fontSize: 12,
    iconSvg: "<svg>preserve source artwork</svg>",
    iconLicense: "CC0",
  };
  const originalLayout = iconArtworkLayout(icon);
  const resized = { ...icon, text: "Production AWS", width: 192, height: 208, fontSize: 20 };
  const resizedLayout = iconArtworkLayout(resized);

  assert.ok(resizedLayout.imageWidth > originalLayout.imageWidth);
  assert.ok(resizedLayout.imageHeight > originalLayout.imageHeight);
  assert.equal(resizedLayout.labelFontSize, 20);
  assert.ok(resizedLayout.labelY > originalLayout.labelY);
  assert.equal(resized.iconSvg, icon.iconSvg);
  assert.equal(resized.iconLicense, icon.iconLicense);
});

test("leaves unconnected legacy connectors at their saved endpoints", () => {
  const edge = { ...createEdge("left", "right"), startAttachment: undefined, endAttachment: undefined };
  edge.start = { x: 5, y: 8 };
  edge.end = { x: 20, y: 26 };

  assert.deepEqual(resolveConnectorPoints([], edge), { start: edge.start, end: edge.end });
});

test("cell text maps legacy labels and edits only the chosen table or split-panel cell", () => {
  const table = createNode("table", "table", 10, 20);
  assert.deepEqual(getShapeTextCellLayout("table"), { rows: 2, columns: 3 });
  assert.deepEqual(getNodeTextCells(table).map(({ row, column, text }) => ({ row, column, text })), [
    { row: 0, column: 0, text: "table" },
    { row: 0, column: 1, text: "" },
    { row: 0, column: 2, text: "" },
    { row: 1, column: 0, text: "" },
    { row: 1, column: 1, text: "" },
    { row: 1, column: 2, text: "" },
  ]);
  const cellUpdated = updateNodeTextCell(table, 4, "Deployment");
  assert.equal(cellUpdated.text, "table");
  assert.deepEqual(cellUpdated.cellTexts, ["table", "", "", "", "Deployment", ""]);
  assert.equal(getNodeTextCells(cellUpdated)[4].text, "Deployment");
  assert.equal(getNodeTextCells(cellUpdated)[3].text, "");

  const firstCellUpdated = updateNodeTextCell(cellUpdated, 0, "Service");
  assert.equal(firstCellUpdated.text, "Service");
  assert.equal(getNodeTextCells(firstCellUpdated)[0].text, "Service");

  const splitPanel = createNode("split", "split-panel", 0, 0);
  assert.deepEqual(getShapeTextCellLayout("split-panel"), { rows: 2, columns: 1 });
  assert.equal(getNodeTextCells(splitPanel).length, 2);
  assert.equal(getShapeTextCellLayout("layered-panel"), undefined);
  assert.deepEqual(getNodeTextCells(createNode("layered", "layered-panel", 0, 0)), []);
  assert.throws(() => updateNodeTextCell(table, 6, "Invalid"), RangeError);
});

test("cell text geometry and edits persist through diagram JSON and undo snapshots", () => {
  const originalNode = createNode("table", "table", 10, 20);
  const originalDiagram = { version: 1 as const, nodes: [originalNode], edges: [] };
  const changedNode = updateNodeTextCell(originalNode, 5, "Audit");
  const changedDiagram = { ...originalDiagram, nodes: [changedNode] };
  const persisted = JSON.parse(JSON.stringify(changedDiagram));

  assert.deepEqual(persisted.nodes[0].cellTexts, ["table", "", "", "", "", "Audit"]);
  assert.deepEqual(
    getNodeTextCells(changedNode).map(({ x, y, width, height }) => ({ x, y, width, height })),
    [
      { x: 10, y: 20, width: 100 / 3, height: 30 },
      { x: 10 + 100 / 3, y: 20, width: 100 / 3, height: 30 },
      { x: 10 + (100 * 2) / 3, y: 20, width: 100 / 3, height: 30 },
      { x: 10, y: 50, width: 100 / 3, height: 30 },
      { x: 10 + 100 / 3, y: 50, width: 100 / 3, height: 30 },
      { x: 10 + (100 * 2) / 3, y: 50, width: 100 / 3, height: 30 },
    ],
  );

  const history = pushUndoSnapshot([], originalDiagram);
  const undo = popUndoSnapshot(history);
  assert.ok(undo);
  assert.deepEqual(undo.snapshot, originalDiagram);
});

test("cell labels wrap and shrink to stay within their cell bounds", () => {
  const defaultLabel = fitTextToShapeCell("Table", 52, 48, 16);
  assert.equal(defaultLabel.fontSize, 16);
  assert.deepEqual(defaultLabel.lines, ["Table"]);

  const fitted = fitTextToShapeCell("Service task", 42, 30, 16);
  assert.ok(fitted.fontSize < 16);
  assert.deepEqual(fitted.lines, ["Service", "task"]);
  assert.ok(fitted.lines.length * fitted.fontSize * 1.1 <= 26);
});
