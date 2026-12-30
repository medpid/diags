import {
  clearAttachmentPointHints,
  connectorWaypointHandles,
  moveConnectorBody,
  resolveConnectorGeometry,
} from "./diagram";
import { selectedItemIds, type Selection } from "./selectionModel";
import type { Diagram } from "./types";

export interface SelectionMovement {
  dx: number;
  dy: number;
}

export function selectionArrowNudge(input: {
  key: string;
  shiftKey: boolean;
  canvasFocused: boolean;
  editableTarget: boolean;
  hasSelection: boolean;
}): SelectionMovement | undefined {
  if (!input.canvasFocused || input.editableTarget || !input.hasSelection) return undefined;
  const step = input.shiftKey ? 10 : 1;
  switch (input.key) {
    case "ArrowLeft":
      return { dx: -step, dy: 0 };
    case "ArrowRight":
      return { dx: step, dy: 0 };
    case "ArrowUp":
      return { dx: 0, dy: -step };
    case "ArrowDown":
      return { dx: 0, dy: step };
    default:
      return undefined;
  }
}

export function translateSelection(
  diagram: Diagram,
  selection: Selection,
  dx: number,
  dy: number,
): Diagram {
  if (!selection || (dx === 0 && dy === 0)) return diagram;
  const selectedIds = selectedItemIds(selection);
  const nodeIds = new Set(selectedIds.nodeIds);
  const edgeIds = new Set(selectedIds.edgeIds);
  const nodes = diagram.nodes.map((node) =>
    nodeIds.has(node.id) ? { ...node, x: node.x + dx, y: node.y + dy } : node,
  );
  let edges = diagram.edges;
  for (const nodeId of nodeIds) edges = clearAttachmentPointHints(edges, nodeId);
  edges = edges.map((edge) => {
    if (!edgeIds.has(edge.id)) return edge;
    const geometry = resolveConnectorGeometry(diagram.nodes, edge);
    const route = geometry.route;
    const attached = Boolean(edge.startAttachment || edge.endAttachment);
    const waypoints = geometry.rerouted
      ? geometry.waypoints
      : edge.waypoints?.length
        ? edge.waypoints
        : attached
          ? connectorWaypointHandles(geometry.start, geometry.end, route, geometry.waypoints)
          : edge.waypoints;
    const prepared = {
      ...edge,
      start: geometry.start,
      end: geometry.end,
      route,
      waypoints,
    };
    return moveConnectorBody(prepared, prepared, dx, dy);
  });
  return { ...diagram, nodes, edges };
}
