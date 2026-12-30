import { resolveConnectorGeometry } from "./diagram";
import type { Diagram, DiagramNode, DiagramPoint } from "./types";
import type { Selection } from "./selectionModel";

export type AlignmentAction = "left" | "center" | "right" | "middle" | "distribute-h" | "distribute-v";

export interface MarqueeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function normalizeMarqueeRect(origin: DiagramPoint, current: DiagramPoint): MarqueeRect {
  return {
    x: Math.min(origin.x, current.x),
    y: Math.min(origin.y, current.y),
    width: Math.abs(current.x - origin.x),
    height: Math.abs(current.y - origin.y),
  };
}

function rectsIntersect(a: MarqueeRect, b: MarqueeRect): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

export function selectItemsInMarquee(diagram: Diagram, rect: MarqueeRect): Selection {
  const nodeIds = diagram.nodes
    .filter((node) =>
      rectsIntersect(rect, { x: node.x, y: node.y, width: node.width, height: node.height }),
    )
    .map((node) => node.id);

  const edgeIds = diagram.edges
    .filter((edge) => {
      const geometry = resolveConnectorGeometry(diagram.nodes, edge);
      const pts = [geometry.start, ...geometry.waypoints, geometry.end];
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      return rectsIntersect(rect, { x: minX, y: minY, width: maxX - minX, height: maxY - minY });
    })
    .map((edge) => edge.id);

  if (nodeIds.length === 0 && edgeIds.length === 0) return null;
  if (nodeIds.length === 1 && edgeIds.length === 0) return { kind: "node", id: nodeIds[0] };
  if (nodeIds.length === 0 && edgeIds.length === 1) return { kind: "edge", id: edgeIds[0] };
  return { kind: "multiple", nodeIds, edgeIds };
}

export function alignOrDistributeNodes(
  nodes: DiagramNode[],
  targetIds: Set<string>,
  action: AlignmentAction,
): { nodes: DiagramNode[]; movedIds: string[] } {
  const targets = nodes.filter((node) => targetIds.has(node.id));
  if (targets.length < 2) return { nodes, movedIds: [] };

  const nextPositions = new Map<string, { x: number; y: number }>();

  if (action === "left") {
    const minX = Math.min(...targets.map((node) => node.x));
    for (const node of targets) nextPositions.set(node.id, { x: minX, y: node.y });
  } else if (action === "right") {
    const maxRight = Math.max(...targets.map((node) => node.x + node.width));
    for (const node of targets) nextPositions.set(node.id, { x: maxRight - node.width, y: node.y });
  } else if (action === "center") {
    const minX = Math.min(...targets.map((node) => node.x));
    const maxRight = Math.max(...targets.map((node) => node.x + node.width));
    const centerX = (minX + maxRight) / 2;
    for (const node of targets) nextPositions.set(node.id, { x: centerX - node.width / 2, y: node.y });
  } else if (action === "middle") {
    const minY = Math.min(...targets.map((node) => node.y));
    const maxBottom = Math.max(...targets.map((node) => node.y + node.height));
    const centerY = (minY + maxBottom) / 2;
    for (const node of targets) nextPositions.set(node.id, { x: node.x, y: centerY - node.height / 2 });
  } else if (action === "distribute-h" && targets.length >= 3) {
    const sorted = [...targets].sort((a, b) => (a.x + a.width / 2) - (b.x + b.width / 2));
    const minX = Math.min(...sorted.map((node) => node.x));
    const maxRight = Math.max(...sorted.map((node) => node.x + node.width));
    const totalWidth = sorted.reduce((sum, node) => sum + node.width, 0);
    const gap = (maxRight - minX - totalWidth) / (sorted.length - 1);
    let cursor = minX;
    for (const node of sorted) {
      nextPositions.set(node.id, { x: cursor, y: node.y });
      cursor += node.width + gap;
    }
  } else if (action === "distribute-v" && targets.length >= 3) {
    const sorted = [...targets].sort((a, b) => (a.y + a.height / 2) - (b.y + b.height / 2));
    const minY = Math.min(...sorted.map((node) => node.y));
    const maxBottom = Math.max(...sorted.map((node) => node.y + node.height));
    const totalHeight = sorted.reduce((sum, node) => sum + node.height, 0);
    const gap = (maxBottom - minY - totalHeight) / (sorted.length - 1);
    let cursor = minY;
    for (const node of sorted) {
      nextPositions.set(node.id, { x: node.x, y: cursor });
      cursor += node.height + gap;
    }
  }

  if (nextPositions.size === 0) return { nodes, movedIds: [] };

  const movedIds: string[] = [];
  const updated = nodes.map((node) => {
    const pos = nextPositions.get(node.id);
    if (!pos) return node;
    if (pos.x !== node.x || pos.y !== node.y) movedIds.push(node.id);
    return { ...node, x: pos.x, y: pos.y };
  });

  return { nodes: updated, movedIds };
}
