import type { ConnectionPointId, ConnectorRoute, DiagramEdge, DiagramNode, DiagramPoint } from "./types.ts";

export interface IconArtworkLayout {
  imageX: number;
  imageY: number;
  imageWidth: number;
  imageHeight: number;
  labelY: number;
  labelFontSize: number;
}

export function strokeWidthToSvgUnits(widthInPoints: number): number {
  return widthInPoints * (4 / 3);
}

export function iconBorderColor(color: string): string {
  return /^#[\da-f]{6}$/i.test(color) ? color : "#66758b";
}

export function iconBorderStyle(
  node: Pick<DiagramNode, "strokeEnabled" | "stroke" | "strokeWidth">,
  selected = false,
): { stroke: string; strokeWidth: number } | undefined {
  if (!node.strokeEnabled) return undefined;
  return {
    stroke: selected ? "#356fd3" : iconBorderColor(node.stroke),
    strokeWidth: strokeWidthToSvgUnits(node.strokeWidth + (selected ? 0.75 : 0)),
  };
}

export function iconArtworkLayout(
  node: Pick<DiagramNode, "x" | "y" | "width" | "height" | "fontSize"> & Partial<Pick<DiagramNode, "text">>,
): IconArtworkLayout {
  const padding = Math.min(12, Math.max(4, Math.min(node.width, node.height) * 0.08));
  const hasLabel = node.text === undefined || node.text.trim().length > 0;
  const labelHeight = hasLabel ? Math.max(18, node.fontSize * 1.5) : 0;
  return {
    imageX: node.x + padding,
    imageY: node.y + padding,
    imageWidth: Math.max(1, node.width - padding * 2),
    imageHeight: Math.max(1, node.height - labelHeight - padding * 2),
    labelY: node.y + node.height - Math.max(4, node.fontSize * 0.55),
    labelFontSize: node.fontSize,
  };
}

export function containsPoint(node: DiagramNode, point: DiagramPoint): boolean {
  if (node.type === "document") return pointInPolygon(point, documentOutlinePoints(node));
  if (node.type === "annotation") return pointInPolygon(point, annotationOutlinePoints(node));
  if (node.type === "cloud") return pointInPolygon(point, cloudOutlinePoints(node));
  const centerX = node.x + node.width / 2;
  const centerY = node.y + node.height / 2;
  const dx = Math.abs(point.x - centerX);
  const dy = Math.abs(point.y - centerY);

  if (node.type === "person") {
    return dx <= node.width / 2 && dy <= node.height / 2;
  }
  if (isCustomShape(node.type)) return pointInPolygon(point, customShapeOutlinePoints(node));
  if (node.type === "ellipse" || node.type === "circle") {
    return (dx / (node.width / 2)) ** 2 + (dy / (node.height / 2)) ** 2 <= 1 + 1e-9;
  }
  if (node.type === "diamond") {
    return dx / (node.width / 2) + dy / (node.height / 2) <= 1;
  }
  if (node.type === "database") {
    const radiusX = node.width / 2;
    const radiusY = databaseCapHeight(node);
    if (dx > radiusX) return false;
    const curve = Math.sqrt(Math.max(0, 1 - (dx / radiusX) ** 2));
    const top = node.y + radiusY - radiusY * curve;
    const bottom = node.y + node.height - radiusY + radiusY * curve;
    return point.y >= top && point.y <= bottom;
  }
  return dx <= node.width / 2 && dy <= node.height / 2;
}

export function boundaryPoint(node: DiagramNode, toward: DiagramPoint): DiagramPoint {
  const center = { x: node.x + node.width / 2, y: node.y + node.height / 2 };
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;

  if (dx === 0 && dy === 0) return { x: center.x + node.width / 2, y: center.y };
  if (node.type === "loop-arrow") return extremeOutlinePoint(node, dx, dy);

  let scale: number;
  if (node.type === "ellipse") {
    const denominator = (dx / (node.width / 2)) ** 2 + (dy / (node.height / 2)) ** 2;
    scale = 1 / Math.sqrt(denominator);
  } else if (node.type === "diamond") {
    scale = 1 / (Math.abs(dx) / (node.width / 2) + Math.abs(dy) / (node.height / 2));
  } else if (
    node.type === "document" || node.type === "annotation" || node.type === "database" ||
    node.type === "cloud" || (isCustomShape(node.type) && node.type !== "person")
  ) {
    return rayBoundaryPoint(node, center, dx, dy);
  } else {
    scale = Math.min(
      dx === 0 ? Number.POSITIVE_INFINITY : node.width / 2 / Math.abs(dx),
      dy === 0 ? Number.POSITIVE_INFINITY : node.height / 2 / Math.abs(dy),
    );
  }

  return { x: center.x + dx * scale, y: center.y + dy * scale };
}

export type ShapeSide = "top" | "right" | "bottom" | "left";

export interface ShapeConnectionPoint {
  id: ConnectionPointId;
  point: DiagramPoint;
}

export const NODE_BORDER_RADIUS = 10;
export type NodeResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export interface NodeResizePoint {
  handle: NodeResizeHandle;
  point: DiagramPoint;
}

export function nodeResizePoints(node: DiagramNode, offset = 12): NodeResizePoint[] {
  const left = node.x - offset;
  const right = node.x + node.width + offset;
  const top = node.y - offset;
  const bottom = node.y + node.height + offset;
  const centerX = node.x + node.width / 2;
  const centerY = node.y + node.height / 2;
  return [
    { handle: "nw", point: { x: left, y: top } },
    { handle: "n", point: { x: centerX, y: top } },
    { handle: "ne", point: { x: right, y: top } },
    { handle: "e", point: { x: right, y: centerY } },
    { handle: "se", point: { x: right, y: bottom } },
    { handle: "s", point: { x: centerX, y: bottom } },
    { handle: "sw", point: { x: left, y: bottom } },
    { handle: "w", point: { x: left, y: centerY } },
  ];
}

export function resizeNode(
  node: DiagramNode,
  handle: NodeResizeHandle,
  point: DiagramPoint,
  preserveAspectRatio = false,
  minimum = 24,
): DiagramNode {
  const left = handle.includes("w");
  const right = handle.includes("e");
  const top = handle.includes("n");
  const bottom = handle.includes("s");
  const corner = (left || right) && (top || bottom);
  const anchorX = left ? node.x + node.width : node.x;
  const anchorY = top ? node.y + node.height : node.y;
  const horizontalSign = left ? -1 : 1;
  const verticalSign = top ? -1 : 1;

  let width = left || right
    ? Math.max(minimum, horizontalSign * (point.x - anchorX))
    : node.width;
  let height = top || bottom
    ? Math.max(minimum, verticalSign * (point.y - anchorY))
    : node.height;

  if (corner && preserveAspectRatio) {
    const aspectRatio = node.width / node.height;
    width = Math.max(minimum * Math.max(1, aspectRatio), width, height * aspectRatio);
    height = width / aspectRatio;
  }

  return {
    ...node,
    x: left ? anchorX - width : anchorX,
    y: top ? anchorY - height : anchorY,
    width,
    height,
  };
}

export function shapeConnectionPoints(node: DiagramNode): ShapeConnectionPoint[] {
  const left = node.x;
  const right = node.x + node.width;
  const top = node.y;
  const bottom = node.y + node.height;
  const centerX = node.x + node.width / 2;
  const centerY = node.y + node.height / 2;

  if (node.type === "ellipse" || node.type === "circle") {
    const angles = [-135, -90, -45, 0, 45, 90, 135, 180];
    const ids: ConnectionPointId[] = [
      "top-left", "top", "top-right", "right",
      "bottom-right", "bottom", "bottom-left", "left",
    ];
    return angles.map((angle, index) => {
      const radians = (angle * Math.PI) / 180;
      return {
        id: ids[index],
        point: {
          x: centerX + (node.width / 2) * Math.cos(radians),
          y: centerY + (node.height / 2) * Math.sin(radians),
        },
      };
    });
  }

  if (node.type === "diamond") {
    return [
      { id: "top", point: { x: centerX, y: top } },
      { id: "top-right", point: { x: (centerX + right) / 2, y: (top + centerY) / 2 } },
      { id: "right", point: { x: right, y: centerY } },
      { id: "bottom-right", point: { x: (centerX + right) / 2, y: (centerY + bottom) / 2 } },
      { id: "bottom", point: { x: centerX, y: bottom } },
      { id: "bottom-left", point: { x: (left + centerX) / 2, y: (centerY + bottom) / 2 } },
      { id: "left", point: { x: left, y: centerY } },
      { id: "top-left", point: { x: (left + centerX) / 2, y: (top + centerY) / 2 } },
    ];
  }

  if (node.type === "loop-arrow") {
    const directions: { id: ConnectionPointId; x: number; y: number }[] = [
      { id: "top-left", x: -1, y: -1 },
      { id: "top", x: 0, y: -1 },
      { id: "top-right", x: 1, y: -1 },
      { id: "right", x: 1, y: 0 },
      { id: "bottom-right", x: 1, y: 1 },
      { id: "bottom", x: 0, y: 1 },
      { id: "bottom-left", x: -1, y: 1 },
      { id: "left", x: -1, y: 0 },
    ];
    return directions.map(({ id, x, y }) => ({
      id,
      point: extremeOutlinePoint(node, x, y),
    }));
  }

  if (
    node.type === "document" || node.type === "annotation" || node.type === "database" ||
    node.type === "cloud" || (isCustomShape(node.type) && node.type !== "person")
  ) {
    const directions: { id: ConnectionPointId; x: number; y: number }[] = [
      { id: "top-left", x: -1, y: -1 },
      { id: "top", x: 0, y: -1 },
      { id: "top-right", x: 1, y: -1 },
      { id: "right", x: 1, y: 0 },
      { id: "bottom-right", x: 1, y: 1 },
      { id: "bottom", x: 0, y: 1 },
      { id: "bottom-left", x: -1, y: 1 },
      { id: "left", x: -1, y: 0 },
    ];
    return directions.map(({ id, x, y }) => ({
      id,
      point: boundaryPoint(node, { x: centerX + x * node.width, y: centerY + y * node.height }),
    }));
  }

  const cornerInset = node.type === "rectangle" || node.type === "icon" || node.type === "rounded-rectangle"
    ? Math.min(NODE_BORDER_RADIUS, node.width / 2, node.height / 2) * (1 - Math.SQRT1_2)
    : 0;
  return [
    { id: "top-left", point: { x: left + cornerInset, y: top + cornerInset } },
    { id: "top", point: { x: centerX, y: top } },
    { id: "top-right", point: { x: right - cornerInset, y: top + cornerInset } },
    { id: "right", point: { x: right, y: centerY } },
    { id: "bottom-right", point: { x: right - cornerInset, y: bottom - cornerInset } },
    { id: "bottom", point: { x: centerX, y: bottom } },
    { id: "bottom-left", point: { x: left + cornerInset, y: bottom - cornerInset } },
    { id: "left", point: { x: left, y: centerY } },
  ];
}

export function connectionPointById(
  node: DiagramNode,
  pointId: ConnectionPointId | undefined,
): DiagramPoint | undefined {
  return pointId
    ? shapeConnectionPoints(node).find((connectionPoint) => connectionPoint.id === pointId)?.point
    : undefined;
}

export function nearestConnectionPoint(
  node: DiagramNode,
  point: DiagramPoint,
  maxDistance: number,
): ShapeConnectionPoint | undefined {
  let nearest: ShapeConnectionPoint | undefined;
  let nearestDistance = maxDistance;
  for (const candidate of shapeConnectionPoints(node)) {
    const distance = Math.hypot(candidate.point.x - point.x, candidate.point.y - point.y);
    if (distance <= nearestDistance) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }
  return nearest;
}

export function chooseShapeSide(node: DiagramNode, toward: DiagramPoint): ShapeSide {
  const center = nodeCenter(node);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? "right" : "left";
  }
  return dy >= 0 ? "bottom" : "top";
}

export function centeredShapeAnchor(node: DiagramNode, toward: DiagramPoint): DiagramPoint {
  const side = chooseShapeSide(node, toward);
  switch (side) {
    case "top":
      return { x: node.x + node.width / 2, y: node.y };
    case "right":
      return { x: node.x + node.width, y: node.y + node.height / 2 };
    case "bottom":
      return { x: node.x + node.width / 2, y: node.y + node.height };
    case "left":
      return { x: node.x, y: node.y + node.height / 2 };
  }
}

export function connectionAnchor(
  node: DiagramNode,
  toward: DiagramPoint,
  pointId?: ConnectionPointId,
): DiagramPoint {
  if (!pointId && (
    node.type === "document" || node.type === "annotation" || node.type === "database" ||
    node.type === "cloud" || (isCustomShape(node.type) && node.type !== "person")
  )) {
    return boundaryPoint(node, toward);
  }
  return connectionPointById(node, pointId) ?? centeredShapeAnchor(node, toward);
}

export function documentPath(node: DiagramNode): string {
  const fold = documentFoldSize(node);
  const right = node.x + node.width;
  const bottom = node.y + node.height;
  return `M ${node.x} ${node.y} H ${right - fold} L ${right} ${node.y + fold} V ${bottom} H ${node.x} Z`;
}

export function annotationPath(node: DiagramNode): string {
  const tail = annotationTailSize(node);
  const right = node.x + node.width;
  const bottom = node.y + node.height;
  return `M ${node.x} ${node.y} H ${right} V ${bottom - tail} H ${node.x + tail} L ${node.x + tail * 0.55} ${bottom} L ${node.x + tail * 0.4} ${bottom - tail} H ${node.x} Z`;
}

export function databasePath(node: DiagramNode): string {
  const cap = databaseCapHeight(node);
  const right = node.x + node.width;
  const bottom = node.y + node.height;
  return `M ${node.x} ${node.y + cap} A ${node.width / 2} ${cap} 0 0 1 ${right} ${node.y + cap} V ${bottom - cap} A ${node.width / 2} ${cap} 0 0 1 ${node.x} ${bottom - cap} Z`;
}

const CUSTOM_SHAPE_TYPES = new Set<DiagramNode["type"]>([
  "rounded-rectangle", "note", "square", "circle", "pill", "parallelogram",
  "hexagon", "triangle", "tape", "table", "isometric-box", "chevron",
  "stepped-panel", "wave-panel", "folder", "callout", "person",
  "partial-circle", "half-circle", "curved-pentagon", "split-panel",
  "layered-panel", "loop-arrow", "curved-arrow",
  "right-arrow", "left-arrow", "up-arrow", "down-arrow", "block-arrow",
  "chevron-arrow", "bidirectional-arrow", "notched-arrow", "bent-arrow",
  "turn-arrow", "callout-arrow", "expand-arrow", "return-arrow",
  "dashed-arrow-shape", "striped-arrow-shape", "direction-marker",
]);

export function isCustomShape(type: DiagramNode["type"]): boolean {
  return CUSTOM_SHAPE_TYPES.has(type);
}

export function customShapePath(node: DiagramNode): string {
  const { x, y, width, height, type } = node;
  const points = customShapeOutlinePoints(node);
  if (type === "person") {
    const cx = x + width / 2;
    const headRadius = Math.min(width, height) * 0.13;
    const headY = y + height * 0.2;
    return [
      `M ${cx + headRadius} ${headY} A ${headRadius} ${headRadius} 0 1 1 ${cx - headRadius} ${headY} A ${headRadius} ${headRadius} 0 1 1 ${cx + headRadius} ${headY}`,
      `M ${cx} ${headY + headRadius} V ${y + height * 0.62}`,
      `M ${x + width * 0.22} ${y + height * 0.4} H ${x + width * 0.78}`,
      `M ${cx} ${y + height * 0.62} L ${x + width * 0.25} ${y + height * 0.95}`,
      `M ${cx} ${y + height * 0.62} L ${x + width * 0.75} ${y + height * 0.95}`,
    ].join(" ");
  }
  const outline = points.map((point) => `${point.x} ${point.y}`).join(" L ");
  if (type === "layered-panel") {
    return `M ${x + width * 0.12} ${y + height * 0.14} H ${x + width} V ${y + height * 0.86} H ${x + width * 0.12} Z M ${x} ${y} H ${x + width * 0.88} V ${y + height * 0.72} H ${x} Z`;
  }
  if (type === "expand-arrow") {
    return `M ${x + width * 0.42} ${y} H ${x + width * 0.58} V ${y + height * 0.35} H ${x + width} V ${y + height * 0.65} H ${x + width * 0.58} V ${y + height} H ${x + width * 0.42} V ${y + height * 0.65} H ${x} V ${y + height * 0.35} H ${x + width * 0.42} Z`;
  }
  if (type === "bent-arrow" || type === "turn-arrow" || type === "return-arrow") {
    const points = type === "return-arrow"
      ? [[0, 0.4], [0.54, 0.4], [0.54, 0], [1, 0.5], [0.54, 1], [0.54, 0.64], [0.16, 0.64], [0.16, 0.92], [0, 0.92]]
      : [[0, 0.58], [0.58, 0.58], [0.58, 0.25], [0.35, 0.25], [0.72, 0], [1, 0.42], [0.82, 0.42], [0.82, 0.82], [0, 0.82]];
    return `${pathFromNormalizedPoints(node, points)} Z`;
  }
  if (type === "callout-arrow") {
    return `M ${x} ${y} H ${x + width * 0.76} V ${y + height * 0.24} H ${x + width * 0.56} L ${x + width * 0.42} ${y + height * 0.5} L ${x + width * 0.4} ${y + height * 0.24} H ${x} Z`;
  }
  if (type === "right-arrow" || type === "left-arrow" || type === "up-arrow" || type === "down-arrow" ||
      type === "block-arrow" || type === "chevron-arrow" || type === "bidirectional-arrow" ||
      type === "notched-arrow" || type === "dashed-arrow-shape" || type === "striped-arrow-shape" ||
      type === "direction-marker" || type === "curved-arrow") {
    return `M ${outline} Z`;
  }
  return `M ${outline} Z`;
}

export function customShapeDetailPath(node: DiagramNode): string | undefined {
  const { x, y, width, height, type } = node;
  if (type === "note") return `M ${x + width * 0.78} ${y} V ${y + height * 0.2} H ${x + width}`;
  if (type === "tape") {
    return `M ${x + width * 0.12} ${y} V ${y + height} M ${x + width * 0.88} ${y} V ${y + height}`;
  }
  if (type === "table") {
    return `M ${x + width / 3} ${y} V ${y + height} M ${x + (2 * width) / 3} ${y} V ${y + height} M ${x} ${y + height / 2} H ${x + width}`;
  }
  if (type === "isometric-box") {
    return `M ${x + width / 2} ${y} V ${y + height / 2} L ${x} ${y + height * 0.25} M ${x + width / 2} ${y + height / 2} L ${x + width} ${y + height * 0.25}`;
  }
  if (type === "split-panel") return `M ${x} ${y + height / 2} H ${x + width}`;
  if (type === "striped-arrow-shape") {
    return `M ${x + width * 0.36} ${y + height * 0.28} V ${y + height * 0.72} M ${x + width * 0.48} ${y + height * 0.28} V ${y + height * 0.72} M ${x + width * 0.6} ${y + height * 0.28} V ${y + height * 0.72}`;
  }
  return undefined;
}

function pathFromNormalizedPoints(node: DiagramNode, points: number[][]): string {
  return points.map(([x, y], index) =>
    `${index === 0 ? "M" : "L"} ${node.x + x * node.width} ${node.y + y * node.height}`,
  ).join(" ");
}

export function customShapeOutlinePoints(node: DiagramNode): DiagramPoint[] {
  const { x, y, width: w, height: h, type } = node;
  const map = (points: [number, number][]) =>
    points.map(([px, py]) => ({ x: x + px * w, y: y + py * h }));
  switch (type) {
    case "rounded-rectangle":
      return roundedRectPoints(x, y, w, h, Math.min(0.14, 14 / Math.max(1, Math.min(w, h))));
    case "note":
      return map([[0, 0], [0.78, 0], [1, 0.2], [1, 1], [0, 1]]);
    case "square":
      return map([[0, 0], [1, 0], [1, 1], [0, 1]]);
    case "circle":
      return ellipsePoints(x + w / 2, y + h / 2, w / 2, h / 2);
    case "pill":
      return roundedRectPoints(x, y, w, h, Math.min(0.5, h / (2 * Math.max(1, w))));
    case "parallelogram":
      return map([[0.2, 0], [1, 0], [0.8, 1], [0, 1]]);
    case "hexagon":
      return map([[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]]);
    case "triangle":
      return map([[0.5, 0], [1, 1], [0, 1]]);
    case "tape":
      return map([[0.12, 0], [0.88, 0], [1, 0.1], [0.88, 0.2], [1, 0.3], [0.88, 0.4], [1, 0.5], [0.88, 0.6], [1, 0.7], [0.88, 0.8], [1, 0.9], [0.88, 1], [0.12, 1], [0, 0.9], [0.12, 0.8], [0, 0.7], [0.12, 0.6], [0, 0.5], [0.12, 0.4], [0, 0.3], [0.12, 0.2], [0, 0.1]]);
    case "table":
    case "split-panel":
      return map([[0, 0], [1, 0], [1, 1], [0, 1]]);
    case "isometric-box":
      return map([[0.5, 0], [1, 0.25], [1, 0.75], [0.5, 1], [0, 0.75], [0, 0.25]]);
    case "chevron":
      return map([[0, 0], [0.72, 0], [1, 0.5], [0.72, 1], [0, 1], [0.28, 0.5]]);
    case "stepped-panel":
      return map([[0, 0.2], [0.2, 0.2], [0.2, 0], [0.8, 0], [0.8, 0.2], [1, 0.2], [1, 0.8], [0.8, 0.8], [0.8, 1], [0.2, 1], [0.2, 0.8], [0, 0.8]]);
    case "wave-panel":
      return wavePanelPoints(node);
    case "folder":
      return map([[0, 0.18], [0.37, 0.18], [0.48, 0.32], [1, 0.32], [0.9, 1], [0.08, 1]]);
    case "callout":
      return map([[0, 0], [1, 0], [1, 0.76], [0.76, 0.76], [0.62, 1], [0.62, 0.76], [0, 0.76]]);
    case "person":
      return map([[0.5, 0], [0.64, 0.15], [0.5, 0.3], [0.36, 0.15], [0.5, 0], [0.5, 0.3], [0.5, 0.65], [0.2, 0.4], [0.8, 0.4], [0.5, 0.65], [0.25, 1], [0.5, 0.65], [0.75, 1]]);
    case "partial-circle":
      return partialCirclePoints(node, 48, 312);
    case "half-circle":
      return map([[0, 0.5], ...Array.from({ length: 17 }, (_, index) => {
        const angle = Math.PI + (Math.PI * index) / 16;
        return [0.5 + 0.5 * Math.cos(angle), 0.5 + 0.5 * Math.sin(angle)] as [number, number];
      })]);
    case "curved-pentagon":
      return map([[0.18, 0], [0.76, 0], [1, 0.5], [0.76, 1], [0.18, 1], ...Array.from({ length: 9 }, (_, index) => {
        const angle = Math.PI / 2 + (Math.PI * index) / 8;
        return [0.18 - 0.18 * Math.cos(angle), 0.5 + 0.5 * Math.sin(angle)] as [number, number];
      })]);
    case "layered-panel":
      return map([[0, 0], [0.88, 0], [0.88, 0.14], [1, 0.14], [1, 0.86], [0.12, 0.86], [0.12, 1], [0, 1]]);
    case "loop-arrow":
      return loopArrowPoints(node);
    case "curved-arrow":
      return map([[0, 0.72], [0.12, 0.5], [0.36, 0.3], [0.62, 0.3], [0.62, 0.08], [1, 0.42], [0.62, 0.72], [0.62, 0.52], [0.38, 0.52], [0.2, 0.72]]);
    case "right-arrow":
    case "dashed-arrow-shape":
    case "striped-arrow-shape":
      return map([[0, 0.3], [0.64, 0.3], [0.64, 0], [1, 0.5], [0.64, 1], [0.64, 0.7], [0, 0.7]]);
    case "left-arrow":
      return map([[1, 0.3], [0.36, 0.3], [0.36, 0], [0, 0.5], [0.36, 1], [0.36, 0.7], [1, 0.7]]);
    case "up-arrow":
      return map([[0.3, 1], [0.3, 0.36], [0, 0.36], [0.5, 0], [1, 0.36], [0.7, 0.36], [0.7, 1]]);
    case "down-arrow":
      return map([[0.3, 0], [0.7, 0], [0.7, 0.64], [1, 0.64], [0.5, 1], [0, 0.64], [0.3, 0.64]]);
    case "block-arrow":
      return map([[0, 0.25], [0.6, 0.25], [0.6, 0], [1, 0.5], [0.6, 1], [0.6, 0.75], [0, 0.75]]);
    case "chevron-arrow":
      return map([[0, 0], [0.55, 0], [1, 0.5], [0.55, 1], [0, 1], [0.45, 0.5]]);
    case "bidirectional-arrow":
      return map([[0, 0.5], [0.32, 0], [0.32, 0.28], [0.68, 0.28], [0.68, 0], [1, 0.5], [0.68, 1], [0.68, 0.72], [0.32, 0.72], [0.32, 1]]);
    case "notched-arrow":
      return map([[0, 0], [0.66, 0], [1, 0.5], [0.66, 1], [0, 1], [0.16, 0.5]]);
    case "bent-arrow":
    case "turn-arrow":
      return map([[0, 0.58], [0.58, 0.58], [0.58, 0.25], [0.35, 0.25], [0.72, 0], [1, 0.42], [0.82, 0.42], [0.82, 0.82], [0, 0.82]]);
    case "callout-arrow":
      return map([[0, 0], [0.76, 0], [0.76, 0.24], [0.56, 0.24], [0.42, 0.5], [0.4, 0.24], [0, 0.24]]);
    case "expand-arrow":
      return map([[0.42, 0], [0.58, 0], [0.58, 0.35], [1, 0.35], [1, 0.65], [0.58, 0.65], [0.58, 1], [0.42, 1], [0.42, 0.65], [0, 0.65], [0, 0.35], [0.42, 0.35]]);
    case "return-arrow":
      return map([[0, 0.4], [0.54, 0.4], [0.54, 0], [1, 0.5], [0.54, 1], [0.54, 0.64], [0.16, 0.64], [0.16, 0.92], [0, 0.92]]);
    case "direction-marker":
      return map([[0, 0], [1, 0.5], [0, 1]]);
    default:
      return [];
  }
}

function roundedRectPoints(x: number, y: number, width: number, height: number, radiusRatio: number): DiagramPoint[] {
  const radius = Math.max(0, Math.min(width, height) * radiusRatio);
  const corners: [number, number, number][] = [
    [x + width - radius, y + radius, -90],
    [x + width - radius, y + height - radius, 0],
    [x + radius, y + height - radius, 90],
    [x + radius, y + radius, 180],
  ];
  return corners.flatMap(([cx, cy, startAngle]) =>
    Array.from({ length: 7 }, (_, index) => {
      const angle = ((startAngle + (90 * index) / 6) * Math.PI) / 180;
      return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
    }),
  );
}

function ellipsePoints(cx: number, cy: number, rx: number, ry: number): DiagramPoint[] {
  return Array.from({ length: 32 }, (_, index) => {
    const angle = (2 * Math.PI * index) / 32;
    return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
  });
}

function wavePanelPoints(node: DiagramNode): DiagramPoint[] {
  const points: DiagramPoint[] = [];
  for (let index = 0; index <= 16; index += 1) {
    const t = index / 16;
    points.push({ x: node.x + t * node.width, y: node.y + node.height * (0.18 + 0.08 * Math.sin(t * Math.PI * 4)) });
  }
  for (let index = 16; index >= 0; index -= 1) {
    const t = index / 16;
    points.push({ x: node.x + t * node.width, y: node.y + node.height * (0.82 + 0.08 * Math.sin(t * Math.PI * 4 + Math.PI)) });
  }
  return points;
}

function partialCirclePoints(node: DiagramNode, startDegrees: number, endDegrees: number): DiagramPoint[] {
  const points: DiagramPoint[] = [{ x: node.x + node.width / 2, y: node.y + node.height / 2 }];
  for (let index = 0; index <= 32; index += 1) {
    const angle = ((startDegrees + ((endDegrees - startDegrees) * index) / 32) * Math.PI) / 180;
    points.push({
      x: node.x + node.width / 2 + (node.width / 2) * Math.cos(angle),
      y: node.y + node.height / 2 + (node.height / 2) * Math.sin(angle),
    });
  }
  return points;
}

function loopArrowPoints(node: DiagramNode): DiagramPoint[] {
  const centerX = node.x + node.width / 2;
  const centerY = node.y + node.height / 2;
  const outerRadiusX = node.width * 0.46;
  const outerRadiusY = node.height * 0.46;
  const innerRadiusX = node.width * 0.25;
  const innerRadiusY = node.height * 0.25;
  const points: DiagramPoint[] = [];
  for (let index = 0; index <= 25; index += 1) {
    const angle = (-35 + (250 * index) / 25) * Math.PI / 180;
    points.push({ x: centerX + outerRadiusX * Math.cos(angle), y: centerY + outerRadiusY * Math.sin(angle) });
  }
  points.push({ x: node.x + node.width * 0.73, y: node.y + node.height * 0.07 });
  points.push({ x: node.x + node.width * 0.76, y: node.y + node.height * 0.36 });
  for (let index = 25; index >= 0; index -= 1) {
    const angle = (-35 + (250 * index) / 25) * Math.PI / 180;
    points.push({ x: centerX + innerRadiusX * Math.cos(angle), y: centerY + innerRadiusY * Math.sin(angle) });
  }
  return points;
}

interface NormalizedPoint {
  x: number;
  y: number;
}

const CLOUD_CURVES: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint][] = [
  [{ x: 0.22, y: 0.78 }, { x: 0.06, y: 0.78 }, { x: 0.04, y: 0.62 }, { x: 0.14, y: 0.55 }],
  [{ x: 0.14, y: 0.55 }, { x: 0.02, y: 0.43 }, { x: 0.1, y: 0.24 }, { x: 0.3, y: 0.29 }],
  [{ x: 0.3, y: 0.29 }, { x: 0.34, y: 0.1 }, { x: 0.56, y: 0.08 }, { x: 0.69, y: 0.28 }],
  [{ x: 0.69, y: 0.28 }, { x: 0.86, y: 0.18 }, { x: 1.01, y: 0.35 }, { x: 0.92, y: 0.53 }],
  [{ x: 0.92, y: 0.53 }, { x: 1.02, y: 0.7 }, { x: 0.9, y: 0.82 }, { x: 0.75, y: 0.77 }],
  [{ x: 0.75, y: 0.77 }, { x: 0.58, y: 0.94 }, { x: 0.4, y: 0.91 }, { x: 0.31, y: 0.77 }],
];

export function cloudPath(node: DiagramNode): string {
  const point = (value: NormalizedPoint) => `${node.x + value.x * node.width} ${node.y + value.y * node.height}`;
  const [first, ...segments] = CLOUD_CURVES;
  const curves = [first, ...segments];
  return `M ${point(first[0])} ${curves.map((segment) => `C ${point(segment[1])} ${point(segment[2])} ${point(segment[3])}`).join(" ")} Z`;
}

function documentFoldSize(node: DiagramNode): number {
  return Math.min(18, node.width * 0.2, node.height * 0.2);
}

function annotationTailSize(node: DiagramNode): number {
  return Math.min(22, node.width * 0.25, node.height * 0.25);
}

function databaseCapHeight(node: DiagramNode): number {
  return Math.min(16, node.height * 0.18);
}

function documentOutlinePoints(node: DiagramNode): DiagramPoint[] {
  const fold = documentFoldSize(node);
  return [
    { x: node.x, y: node.y },
    { x: node.x + node.width - fold, y: node.y },
    { x: node.x + node.width, y: node.y + fold },
    { x: node.x + node.width, y: node.y + node.height },
    { x: node.x, y: node.y + node.height },
  ];
}

function annotationOutlinePoints(node: DiagramNode): DiagramPoint[] {
  const tail = annotationTailSize(node);
  return [
    { x: node.x, y: node.y },
    { x: node.x + node.width, y: node.y },
    { x: node.x + node.width, y: node.y + node.height - tail },
    { x: node.x + tail, y: node.y + node.height - tail },
    { x: node.x + tail * 0.55, y: node.y + node.height },
    { x: node.x + tail * 0.4, y: node.y + node.height - tail },
    { x: node.x, y: node.y + node.height - tail },
  ];
}

function cloudOutlinePoints(node: DiagramNode): DiagramPoint[] {
  const samples: DiagramPoint[] = [];
  for (const [start, control1, control2, end] of CLOUD_CURVES) {
    for (let step = 0; step < 16; step += 1) {
      const t = step / 16;
      const inverse = 1 - t;
      const x =
        inverse ** 3 * start.x +
        3 * inverse ** 2 * t * control1.x +
        3 * inverse * t ** 2 * control2.x +
        t ** 3 * end.x;
      const y =
        inverse ** 3 * start.y +
        3 * inverse ** 2 * t * control1.y +
        3 * inverse * t ** 2 * control2.y +
        t ** 3 * end.y;
      samples.push({ x: node.x + x * node.width, y: node.y + y * node.height });
    }
  }
  return samples;
}

function pointInPolygon(point: DiagramPoint, polygon: DiagramPoint[]): boolean {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const a = polygon[index];
    const b = polygon[previous];
    const cross = (point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x);
    const withinBounds = point.x >= Math.min(a.x, b.x) - 1e-8 &&
      point.x <= Math.max(a.x, b.x) + 1e-8 &&
      point.y >= Math.min(a.y, b.y) - 1e-8 &&
      point.y <= Math.max(a.y, b.y) + 1e-8;
    if (Math.abs(cross) <= 1e-8 && withinBounds) return true;
    const crosses = (a.y > point.y) !== (b.y > point.y) &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function extremeOutlinePoint(node: DiagramNode, dx: number, dy: number): DiagramPoint {
  const outline = customShapeOutlinePoints(node);
  return outline.reduce((best, point) =>
    point.x * dx + point.y * dy > best.x * dx + best.y * dy ? point : best,
  );
}

function rayBoundaryPoint(
  node: DiagramNode,
  center: DiagramPoint,
  dx: number,
  dy: number,
): DiagramPoint {
  if (dx === 0 && dy === 0) dx = 1;
  if (!containsPoint(node, center)) {
    let nearest: { point: DiagramPoint; distance: number } | undefined;
    const outline = customShapeOutlinePoints(node);
    for (let index = 0; index < outline.length; index += 1) {
      const start = outline[index];
      const end = outline[(index + 1) % outline.length];
      const segmentX = end.x - start.x;
      const segmentY = end.y - start.y;
      const denominator = dx * segmentY - dy * segmentX;
      if (Math.abs(denominator) < 1e-10) continue;
      const startX = start.x - center.x;
      const startY = start.y - center.y;
      const distance = (startX * segmentY - startY * segmentX) / denominator;
      const segmentPosition = (startX * dy - startY * dx) / denominator;
      if (distance < 0 || segmentPosition < 0 || segmentPosition > 1) continue;
      if (!nearest || distance > nearest.distance) {
        nearest = {
          point: { x: center.x + dx * distance, y: center.y + dy * distance },
          distance,
        };
      }
    }
    return nearest?.point ?? extremeOutlinePoint(node, dx, dy);
  }
  let inside = 0;
  let outside = 1;
  while (containsPoint(node, { x: center.x + dx * outside, y: center.y + dy * outside })) outside *= 2;
  for (let iteration = 0; iteration < 40; iteration += 1) {
    const middle = (inside + outside) / 2;
    if (containsPoint(node, { x: center.x + dx * middle, y: center.y + dy * middle })) inside = middle;
    else outside = middle;
  }
  return { x: center.x + dx * inside, y: center.y + dy * inside };
}

export function connectorDasharray(lineStyle: "solid" | "dashed" | "dotted" | "dash-dot" | undefined): string | undefined {
  if (lineStyle === "dashed") return "8 5";
  if (lineStyle === "dotted") return "1 5";
  if (lineStyle === "dash-dot") return "10 4 2 4";
  return undefined;
}

export function resolveConnectorPoints(
  nodes: DiagramNode[],
  edge: DiagramEdge,
): { start: DiagramPoint; end: DiagramPoint } {
  const startNode = edge.startAttachment
    ? nodes.find((node) => node.id === edge.startAttachment?.nodeId)
    : undefined;
  const endNode = edge.endAttachment
    ? nodes.find((node) => node.id === edge.endAttachment?.nodeId)
    : undefined;
  if (!startNode && !endNode) return { start: edge.start, end: edge.end };

  let start = edge.start;
  let end = edge.end;
  if (startNode) {
    const toward = endNode ? nodeCenter(endNode) : end;
    start = connectionAnchor(startNode, toward, edge.startAttachment?.pointId);
  }
  if (endNode) {
    const toward = startNode ? nodeCenter(startNode) : start;
    end = connectionAnchor(endNode, toward, edge.endAttachment?.pointId);
  }
  return { start, end };
}

export const CONNECTOR_ROUTE_CLEARANCE = 18;
const CONNECTOR_ENDPOINT_CLEARANCE = 4;
const CONNECTOR_ENDPOINT_STUB = 24;

export interface ConnectorGeometry {
  start: DiagramPoint;
  end: DiagramPoint;
  route: ConnectorRoute;
  waypoints: DiagramPoint[];
  path: string;
  rerouted: boolean;
}

interface RouteBounds {
  nodeId?: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function resolveConnectorGeometry(nodes: DiagramNode[], edge: DiagramEdge): ConnectorGeometry {
  const { start, end } = resolveConnectorPoints(nodes, edge);
  const route = edge.route ?? "straight";
  const rawWaypoints = edge.waypoints ?? [];
  const waypoints =
    route === "elbow" && rawWaypoints.length === 0
      ? (directElbowWaypoints(nodes, edge, start, end) ?? rawWaypoints)
      : rawWaypoints;
  if (!connectorPathIntersectsNodes(nodes, edge, start, end, route, waypoints)) {
    return {
      start,
      end,
      route,
      waypoints,
      path: connectorPath(start, end, route, waypoints, edge.endAttachment?.pointId),
      rerouted: false,
    };
  }

  const routedPoints = routeAroundNodes(nodes, edge, start, end);
  if (!routedPoints) {
    return {
      start,
      end,
      route,
      waypoints,
      path: connectorPath(start, end, route, waypoints, edge.endAttachment?.pointId),
      rerouted: false,
    };
  }

  return {
    start,
    end,
    route: "elbow",
    waypoints: routedPoints.slice(1, -1),
    path: polylinePath(routedPoints),
    rerouted: true,
  };
}

function connectorPathIntersectsNodes(
  nodes: DiagramNode[],
  edge: DiagramEdge,
  start: DiagramPoint,
  end: DiagramPoint,
  route: ConnectorRoute,
  waypoints: DiagramPoint[],
): boolean {
  const samples = sampleConnectorRoute(start, end, route, waypoints);
  for (const node of nodes) {
    for (const point of samples) {
      const startTerminal = node.id === edge.startAttachment?.nodeId &&
        distance(point, start) <= 1.5;
      const endTerminal = node.id === edge.endAttachment?.nodeId &&
        distance(point, end) <= 1.5;
      if (!startTerminal && !endTerminal && containsPoint(node, point)) return true;
    }
  }
  return false;
}

function sampleConnectorRoute(
  start: DiagramPoint,
  end: DiagramPoint,
  route: ConnectorRoute,
  waypoints: DiagramPoint[],
): DiagramPoint[] {
  if (route === "curved") {
    const controls = waypoints.length === 2 ? waypoints : defaultCurveControls(start, end);
    const lengthEstimate = distance(start, controls[0]) + distance(controls[0], controls[1]) + distance(controls[1], end);
    const steps = Math.max(32, Math.ceil(lengthEstimate / 2));
    const samples: DiagramPoint[] = [];
    for (let index = 0; index <= steps; index += 1) {
      const t = index / steps;
      const inverse = 1 - t;
      samples.push({
        x: inverse ** 3 * start.x + 3 * inverse ** 2 * t * controls[0].x +
          3 * inverse * t ** 2 * controls[1].x + t ** 3 * end.x,
        y: inverse ** 3 * start.y + 3 * inverse ** 2 * t * controls[0].y +
          3 * inverse * t ** 2 * controls[1].y + t ** 3 * end.y,
      });
    }
    return samples;
  }
  const points = connectorPolyline(start, end, route, waypoints);
  const samples: DiagramPoint[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const steps = Math.max(1, Math.ceil(distance(from, to) / 2));
    for (let step = index === 1 ? 0 : 1; step <= steps; step += 1) {
      const ratio = step / steps;
      samples.push({
        x: from.x + (to.x - from.x) * ratio,
        y: from.y + (to.y - from.y) * ratio,
      });
    }
  }
  return points.length === 1 ? points : samples;
}

function connectorPolyline(
  start: DiagramPoint,
  end: DiagramPoint,
  route: ConnectorRoute,
  waypoints: DiagramPoint[],
): DiagramPoint[] {
  if (route === "elbow") {
    return orthogonalizePath([start, ...(waypoints.length ? waypoints : defaultElbowWaypoints(start, end)), end]);
  }
  if (route === "straight" && waypoints.length) return [start, ...waypoints, end];
  return [start, end];
}

function routeAroundNodes(
  nodes: DiagramNode[],
  edge: DiagramEdge,
  start: DiagramPoint,
  end: DiagramPoint,
): DiagramPoint[] | undefined {
  const startNode = edge.startAttachment
    ? nodes.find((node) => node.id === edge.startAttachment?.nodeId)
    : undefined;
  const endNode = edge.endAttachment
    ? nodes.find((node) => node.id === edge.endAttachment?.nodeId)
    : undefined;
  const obstacles = nodes.map((node) => {
    const terminalShape = node.id === startNode?.id || node.id === endNode?.id;
    const clearance = terminalShape ? CONNECTOR_ENDPOINT_CLEARANCE : CONNECTOR_ROUTE_CLEARANCE;
    return {
      nodeId: node.id,
      left: node.x - clearance,
      top: node.y - clearance,
      right: node.x + node.width + clearance,
      bottom: node.y + node.height + clearance,
    };
  });
  const startStub = endpointStub(start, startNode, edge.startAttachment?.pointId, obstacles);
  const endStub = endpointStub(end, endNode, edge.endAttachment?.pointId, obstacles);
  const route = orthogonalVisibilityRoute(startStub, endStub, obstacles);
  if (!route) return undefined;
  return simplifyPolyline([start, ...route, end]);
}

function endpointStub(
  point: DiagramPoint,
  node: DiagramNode | undefined,
  pointId: string | undefined,
  obstacles: RouteBounds[],
): DiagramPoint {
  if (!node) return point;
  let dx = point.x - (node.x + node.width / 2);
  let dy = point.y - (node.y + node.height / 2);
  if (pointId) {
    dx = pointId.includes("left") ? -1 : pointId.includes("right") ? 1 : 0;
    dy = pointId.includes("top") ? -1 : pointId.includes("bottom") ? 1 : 0;
  }
  if (dx === 0 && dy === 0) dx = 1;
  const directionX = Math.sign(dx);
  const directionY = Math.sign(dy);
  let offset = CONNECTOR_ENDPOINT_STUB;
  for (const bounds of obstacles) {
    if (bounds.nodeId === node.id) continue;
    let distanceToObstacle = Number.POSITIVE_INFINITY;
    if (directionX !== 0 && directionY === 0 && point.y >= bounds.top && point.y <= bounds.bottom) {
      distanceToObstacle = directionX > 0 ? bounds.left - point.x : point.x - bounds.right;
    } else if (directionY !== 0 && directionX === 0 && point.x >= bounds.left && point.x <= bounds.right) {
      distanceToObstacle = directionY > 0 ? bounds.top - point.y : point.y - bounds.bottom;
    }
    if (distanceToObstacle > 0) offset = Math.min(offset, distanceToObstacle - 1);
  }
  offset = Math.max(CONNECTOR_ENDPOINT_CLEARANCE, offset);
  return {
    x: point.x + directionX * offset,
    y: point.y + directionY * offset,
  };
}

function orthogonalVisibilityRoute(
  start: DiagramPoint,
  end: DiagramPoint,
  obstacles: RouteBounds[],
): DiagramPoint[] | undefined {
  const xValues = [start.x, end.x];
  const yValues = [start.y, end.y];
  for (const bounds of obstacles) {
    xValues.push(bounds.left, bounds.right);
    yValues.push(bounds.top, bounds.bottom);
  }
  const margin = CONNECTOR_ROUTE_CLEARANCE + 8;
  const allLeft = obstacles.length ? Math.min(...obstacles.map(({ left }) => left)) : Math.min(start.x, end.x);
  const allRight = obstacles.length ? Math.max(...obstacles.map(({ right }) => right)) : Math.max(start.x, end.x);
  const allTop = obstacles.length ? Math.min(...obstacles.map(({ top }) => top)) : Math.min(start.y, end.y);
  const allBottom = obstacles.length ? Math.max(...obstacles.map(({ bottom }) => bottom)) : Math.max(start.y, end.y);
  xValues.push(allLeft - margin, allRight + margin);
  yValues.push(allTop - margin, allBottom + margin);
  const xs = [...new Set(xValues)].sort((a, b) => a - b);
  const ys = [...new Set(yValues)].sort((a, b) => a - b);
  const startX = xs.indexOf(start.x);
  const startY = ys.indexOf(start.y);
  const endX = xs.indexOf(end.x);
  const endY = ys.indexOf(end.y);
  const width = xs.length;
  const pointIndex = (x: number, y: number) => y * width + x;
  const startIndex = pointIndex(startX, startY);
  const endIndex = pointIndex(endX, endY);
  const stateCount = width * ys.length * 3;
  const distances = new Array<number>(stateCount).fill(Number.POSITIVE_INFINITY);
  const previous = new Array<number>(stateCount).fill(-1);
  const queue = new RoutePriorityQueue();
  const initialState = startIndex * 3;
  distances[initialState] = 0;
  queue.push({ state: initialState, priority: 0 });

  let finalState = -1;
  while (queue.size > 0) {
    const current = queue.pop();
    if (!current || current.priority !== distances[current.state]) continue;
    const currentPointIndex = Math.floor(current.state / 3);
    if (currentPointIndex === endIndex) {
      finalState = current.state;
      break;
    }
    const direction = current.state % 3;
    const xIndex = currentPointIndex % width;
    const yIndex = Math.floor(currentPointIndex / width);
    const neighbors = [
      xIndex > 0 ? { x: xIndex - 1, y: yIndex, direction: 1 } : undefined,
      xIndex + 1 < width ? { x: xIndex + 1, y: yIndex, direction: 1 } : undefined,
      yIndex > 0 ? { x: xIndex, y: yIndex - 1, direction: 2 } : undefined,
      yIndex + 1 < ys.length ? { x: xIndex, y: yIndex + 1, direction: 2 } : undefined,
    ].filter((neighbor): neighbor is { x: number; y: number; direction: number } => Boolean(neighbor));
    for (const neighbor of neighbors) {
      const from = { x: xs[xIndex], y: ys[yIndex] };
      const to = { x: xs[neighbor.x], y: ys[neighbor.y] };
      if (routePointBlocked(to, obstacles) || !routeSegmentClear(from, to, obstacles)) continue;
      const nextState = pointIndex(neighbor.x, neighbor.y) * 3 + neighbor.direction;
      const nextCost = distances[current.state] + distance(from, to) +
        (direction !== 0 && direction !== neighbor.direction ? 20 : 0);
      if (nextCost >= distances[nextState]) continue;
      distances[nextState] = nextCost;
      previous[nextState] = current.state;
      queue.push({ state: nextState, priority: nextCost });
    }
  }
  if (finalState < 0) return undefined;

  const route: DiagramPoint[] = [];
  for (let state = finalState; state >= 0; state = previous[state]) {
    const index = Math.floor(state / 3);
    route.push({ x: xs[index % width], y: ys[Math.floor(index / width)] });
    if (state === initialState) break;
  }
  return simplifyPolyline(route.reverse());
}

function routePointBlocked(point: DiagramPoint, obstacles: RouteBounds[]): boolean {
  return obstacles.some((bounds) =>
    point.x > bounds.left && point.x < bounds.right &&
    point.y > bounds.top && point.y < bounds.bottom,
  );
}

function routeSegmentClear(start: DiagramPoint, end: DiagramPoint, obstacles: RouteBounds[]): boolean {
  if (start.y === end.y) {
    const left = Math.min(start.x, end.x);
    const right = Math.max(start.x, end.x);
    return !obstacles.some((bounds) =>
      start.y > bounds.top && start.y < bounds.bottom &&
      right > bounds.left && left < bounds.right,
    );
  }
  if (start.x === end.x) {
    const top = Math.min(start.y, end.y);
    const bottom = Math.max(start.y, end.y);
    return !obstacles.some((bounds) =>
      start.x > bounds.left && start.x < bounds.right &&
      bottom > bounds.top && top < bounds.bottom,
    );
  }
  return false;
}

function simplifyPolyline(points: DiagramPoint[]): DiagramPoint[] {
  const simplified: DiagramPoint[] = [];
  for (const point of points) {
    const previous = simplified[simplified.length - 1];
    if (previous && previous.x === point.x && previous.y === point.y) continue;
    const beforePrevious = simplified[simplified.length - 2];
    if (
      beforePrevious && previous &&
      ((beforePrevious.x === previous.x && previous.x === point.x) ||
        (beforePrevious.y === previous.y && previous.y === point.y))
    ) {
      simplified[simplified.length - 1] = point;
    } else {
      simplified.push(point);
    }
  }
  return simplified;
}

function polylinePath(points: DiagramPoint[]): string {
  return `M ${points[0].x} ${points[0].y} ${points.slice(1).map((point) => `L ${point.x} ${point.y}`).join(" ")}`;
}

function distance(first: DiagramPoint, second: DiagramPoint): number {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

class RoutePriorityQueue {
  private readonly items: { state: number; priority: number }[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: { state: number; priority: number }): void {
    this.items.push(item);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.items[parent].priority <= item.priority) break;
      this.items[index] = this.items[parent];
      index = parent;
    }
    this.items[index] = item;
  }

  pop(): { state: number; priority: number } | undefined {
    const first = this.items[0];
    const last = this.items.pop();
    if (!first || !last || this.items.length === 0) return first;
    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= this.items.length) break;
      const child = right < this.items.length && this.items[right].priority < this.items[left].priority
        ? right
        : left;
      if (this.items[child].priority >= last.priority) break;
      this.items[index] = this.items[child];
      index = child;
    }
    this.items[index] = last;
    return first;
  }
}

export function attachEdgeEndpoint(
  nodes: DiagramNode[],
  edge: DiagramEdge,
  handle: "start" | "end",
  point: DiagramPoint,
  snapDistance = 10,
): DiagramEdge {
  const oppositeAttachment = handle === "start"
    ? edge.endAttachment
    : edge.startAttachment;
  const otherNodeId = oppositeAttachment?.nodeId;
  const target = [...nodes].reverse().find((node) =>
    node.id !== otherNodeId && containsPoint(node, point),
  );

  if (!target) {
    return handle === "start"
      ? { ...edge, start: point, startAttachment: undefined }
      : { ...edge, end: point, endAttachment: undefined };
  }

  const oppositeNode = otherNodeId
    ? nodes.find((node) => node.id === otherNodeId)
    : undefined;
  const oppositePoint = oppositeNode
    ? nodeCenter(oppositeNode)
    : handle === "start"
      ? resolveConnectorPoints(nodes, edge).end
      : resolveConnectorPoints(nodes, edge).start;
  const nearest = nearestConnectionPoint(target, point, snapDistance);
  const snapped = connectionAnchor(target, oppositePoint, nearest?.id);
  return handle === "start"
    ? { ...edge, start: snapped, startAttachment: { nodeId: target.id, pointId: nearest?.id } }
    : { ...edge, end: snapped, endAttachment: { nodeId: target.id, pointId: nearest?.id } };
}

export function clearAttachmentPointHints(edges: DiagramEdge[], nodeId: string): DiagramEdge[] {
  return edges.map((edge) => ({
    ...edge,
    startAttachment: edge.startAttachment?.nodeId === nodeId
      ? { nodeId }
      : edge.startAttachment,
    endAttachment: edge.endAttachment?.nodeId === nodeId
      ? { nodeId }
      : edge.endAttachment,
  }));
}

export function moveConnectorBody(
  edge: DiagramEdge,
  origin: DiagramEdge,
  dx: number,
  dy: number,
): DiagramEdge {
  return {
    ...edge,
    waypoints: moveConnectorWaypoints(origin.waypoints, dx, dy),
    start: edge.startAttachment
      ? edge.start
      : { x: origin.start.x + dx, y: origin.start.y + dy },
    end: edge.endAttachment
      ? edge.end
      : { x: origin.end.x + dx, y: origin.end.y + dy },
  };
}

export function nodeCenter(node: DiagramNode): DiagramPoint {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

export function connectorPath(
  start: DiagramPoint,
  end: DiagramPoint,
  route: ConnectorRoute = "straight",
  waypoints: DiagramPoint[] = [],
  endPointId?: string,
): string {
  if (route === "straight" && waypoints.length > 0) {
    return `M ${start.x} ${start.y} ${[...waypoints, end].map((point) => `L ${point.x} ${point.y}`).join(" ")}`;
  }
  if (route === "elbow") {
    const bends = waypoints.length ? waypoints : defaultElbowWaypoints(start, end);
    const pathPoints = orthogonalizePath([start, ...bends, end], endPointId);
    return `M ${start.x} ${start.y} ${pathPoints.slice(1).map((point) => `L ${point.x} ${point.y}`).join(" ")}`;
  }
  if (route === "curved") {
    const controls = waypoints.length === 2 ? waypoints : defaultCurveControls(start, end);
    return `M ${start.x} ${start.y} C ${controls[0].x} ${controls[0].y}, ${controls[1].x} ${controls[1].y}, ${end.x} ${end.y}`;
  }
  return `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
}

function directElbowWaypoints(
  nodes: DiagramNode[],
  edge: DiagramEdge,
  start: DiagramPoint,
  end: DiagramPoint,
): DiagramPoint[] | undefined {
  if (Math.abs(end.x - start.x) < 1 || Math.abs(end.y - start.y) < 1) return [];
  const startNode = edge.startAttachment ? nodes.find((n) => n.id === edge.startAttachment?.nodeId) : undefined;
  const endNode = edge.endAttachment ? nodes.find((n) => n.id === edge.endAttachment?.nodeId) : undefined;
  if (!startNode || !endNode) return undefined;

  const axisDir = (point: DiagramPoint, node: DiagramNode, pointId?: string): { dx: number; dy: number } => {
    if (pointId) {
      const dx = pointId.includes("left") ? -1 : pointId.includes("right") ? 1 : 0;
      const dy = pointId.includes("top") ? -1 : pointId.includes("bottom") ? 1 : 0;
      return { dx, dy };
    }
    const dx = point.x - (node.x + node.width / 2);
    const dy = point.y - (node.y + node.height / 2);
    if (Math.abs(dx / Math.max(1, node.width)) >= Math.abs(dy / Math.max(1, node.height))) {
      return { dx: Math.sign(dx) || 1, dy: 0 };
    }
    return { dx: 0, dy: Math.sign(dy) || 1 };
  };

  const sDir = axisDir(start, startNode, edge.startAttachment?.pointId);
  const eDir = axisDir(end, endNode, edge.endAttachment?.pointId);

  // Horizontal exit -> vertical entry: single clean 90° corner at (end.x, start.y)
  if (sDir.dx !== 0 && sDir.dy === 0 && eDir.dy !== 0 && eDir.dx === 0) {
    const forwardOut = Math.sign(end.x - start.x) === sDir.dx;
    const forwardIn = Math.sign(start.y - end.y) === eDir.dy;
    if (forwardOut && forwardIn) {
      return [{ x: end.x, y: start.y }];
    }
  }
  // Vertical exit -> horizontal entry: single clean 90° corner at (start.x, end.y)
  if (sDir.dy !== 0 && sDir.dx === 0 && eDir.dx !== 0 && eDir.dy === 0) {
    const forwardOut = Math.sign(end.y - start.y) === sDir.dy;
    const forwardIn = Math.sign(start.x - end.x) === eDir.dx;
    if (forwardOut && forwardIn) {
      return [{ x: start.x, y: end.y }];
    }
  }
  // Same horizontal side (left->left or right->right): route cleanly outside both edges
  if (sDir.dx !== 0 && sDir.dy === 0 && eDir.dx === sDir.dx && eDir.dy === 0 && Math.abs(end.y - start.y) >= 1) {
    const stub = 28;
    const routeX = (sDir.dx > 0 ? Math.max(start.x, end.x) : Math.min(start.x, end.x)) + sDir.dx * stub;
    return [{ x: routeX, y: start.y }, { x: routeX, y: end.y }];
  }
  // Opposing horizontal sides with tight/reversed gap: exit outward by 28px and cross at midY
  if (sDir.dx !== 0 && sDir.dy === 0 && eDir.dx === -sDir.dx && eDir.dy === 0 && (end.x - start.x) * sDir.dx < 24 && Math.abs(end.y - start.y) >= 1) {
    const stub = 28;
    const sx = start.x + sDir.dx * stub;
    const ex = end.x + eDir.dx * stub;
    const midY = (start.y + end.y) / 2;
    return [{ x: sx, y: start.y }, { x: sx, y: midY }, { x: ex, y: midY }, { x: ex, y: end.y }];
  }
  // Same vertical side (top->top or bottom->bottom): route cleanly outside both edges
  if (sDir.dy !== 0 && sDir.dx === 0 && eDir.dy === sDir.dy && eDir.dx === 0 && Math.abs(end.x - start.x) >= 1) {
    const stub = 28;
    const routeY = (sDir.dy > 0 ? Math.max(start.y, end.y) : Math.min(start.y, end.y)) + sDir.dy * stub;
    return [{ x: start.x, y: routeY }, { x: end.x, y: routeY }];
  }
  // Opposing vertical sides with tight/reversed gap: exit outward by 28px and cross at midX
  if (sDir.dy !== 0 && sDir.dx === 0 && eDir.dy === -sDir.dy && eDir.dx === 0 && (end.y - start.y) * sDir.dy < 24 && Math.abs(end.x - start.x) >= 1) {
    const stub = 28;
    const sy = start.y + sDir.dy * stub;
    const ey = end.y + eDir.dy * stub;
    const midX = (start.x + end.x) / 2;
    return [{ x: start.x, y: sy }, { x: midX, y: sy }, { x: midX, y: ey }, { x: end.x, y: ey }];
  }
  return undefined;
}

function defaultElbowWaypoints(start: DiagramPoint, end: DiagramPoint): DiagramPoint[] {
  if (Math.abs(end.x - start.x) >= Math.abs(end.y - start.y)) {
    const middleX = (start.x + end.x) / 2;
    return [{ x: middleX, y: start.y }, { x: middleX, y: end.y }];
  }
  const middleY = (start.y + end.y) / 2;
  return [{ x: start.x, y: middleY }, { x: end.x, y: middleY }];
}

function defaultCurveControls(start: DiagramPoint, end: DiagramPoint): DiagramPoint[] {
  if (Math.abs(end.x - start.x) >= Math.abs(end.y - start.y)) {
    const middleX = (start.x + end.x) / 2;
    return [{ x: middleX, y: start.y }, { x: middleX, y: end.y }];
  }
  const middleY = (start.y + end.y) / 2;
  return [{ x: start.x, y: middleY }, { x: end.x, y: middleY }];
}

function orthogonalizePath(points: DiagramPoint[], endPointId?: string): DiagramPoint[] {
  const result = [points[0]];
  const enterHorizontally = endPointId === "left" || endPointId === "right";
  for (let i = 1; i < points.length; i += 1) {
    const point = points[i];
    const previous = result[result.length - 1];
    const isLastSegment = i === points.length - 1;
    if (previous.x !== point.x && previous.y !== point.y) {
      if (isLastSegment && enterHorizontally) {
        result.push({ x: previous.x, y: point.y });
      } else {
        result.push({ x: point.x, y: previous.y });
      }
    }
    result.push(point);
  }
  return simplifyPolyline(result);
}

export function connectorWaypointHandles(
  start: DiagramPoint,
  end: DiagramPoint,
  route: ConnectorRoute,
  waypoints: DiagramPoint[] = [],
): DiagramPoint[] {
  if (route === "straight" && waypoints.length > 0) return waypoints;
  if (route === "elbow" && waypoints.length > 0) return waypoints;
  if (route === "curved" && waypoints.length === 2) return waypoints;
  if (route === "straight") {
    return [{ x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }];
  }
  return route === "elbow"
    ? defaultElbowWaypoints(start, end)
    : defaultCurveControls(start, end);
}

export function editConnectorWaypoint(
  start: DiagramPoint,
  end: DiagramPoint,
  route: ConnectorRoute,
  waypoints: DiagramPoint[] | undefined,
  index: number,
  point: DiagramPoint,
): DiagramPoint[] {
  const current = connectorWaypointHandles(start, end, route, waypoints);
  if (index < 0 || index >= current.length) return current;
  return current.map((waypoint, waypointIndex) =>
    waypointIndex === index ? point : waypoint,
  );
}

export function updateConnectorWaypoint(
  nodes: DiagramNode[],
  edge: DiagramEdge,
  index: number,
  point: DiagramPoint,
): DiagramEdge {
  const resolved = resolveConnectorGeometry(nodes, edge);
  const handles = connectorWaypointHandles(
    resolved.start,
    resolved.end,
    resolved.route,
    resolved.waypoints,
  );
  return {
    ...edge,
    route: resolved.route,
    waypoints: editConnectorWaypoint(
      resolved.start,
      resolved.end,
      resolved.route,
      handles,
      index,
      point,
    ),
  };
}

export function moveConnectorWaypoints(
  waypoints: DiagramPoint[] | undefined,
  dx: number,
  dy: number,
): DiagramPoint[] | undefined {
  return waypoints?.map((point) => ({ x: point.x + dx, y: point.y + dy }));
}
