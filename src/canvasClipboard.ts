import { resolveConnectorPoints } from "./diagram";
import { selectedItemIds, type Selection } from "./selectionModel";
import type { Diagram, DiagramEdge, DiagramGroup, DiagramNode } from "./types";

export interface CanvasClipboard {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  groups: DiagramGroup[];
}

export interface PastedCanvasSelection extends CanvasClipboard {
  selection: Selection;
}

export type CanvasClipboardAction = "copy" | "paste";

export function canvasClipboardAction(input: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  canvasFocused: boolean;
  editableTarget: boolean;
  hasSelection: boolean;
  hasClipboard: boolean;
}): CanvasClipboardAction | undefined {
  if ((!input.ctrlKey && !input.metaKey) || !input.canvasFocused || input.editableTarget) return undefined;
  const key = input.key.toLowerCase();
  if (key === "c" && input.hasSelection) return "copy";
  if (key === "v" && input.hasClipboard) return "paste";
  return undefined;
}

export function copyCanvasSelection(diagram: Diagram, selection: Selection): CanvasClipboard | null {
  if (!selection) return null;
  const selected = selectedItemIds(selection);
  const selectedNodeIds = new Set(selected.nodeIds);
  const selectedEdgeIds = new Set(selected.edgeIds);
  const nodes = diagram.nodes.filter((node) => selectedNodeIds.has(node.id));
  const copiedNodeIds = new Set(nodes.map((node) => node.id));
  const edges = diagram.edges.filter((edge) =>
    selectedEdgeIds.has(edge.id) ||
    (edge.startAttachment && edge.endAttachment &&
      copiedNodeIds.has(edge.startAttachment.nodeId) &&
      copiedNodeIds.has(edge.endAttachment.nodeId)),
  );
  if (nodes.length === 0 && edges.length === 0) return null;
  const copiedEdgeIds = new Set(edges.map((edge) => edge.id));
  const groups = (diagram.groups ?? [])
    .filter((group) =>
      group.nodeIds.every((id) => copiedNodeIds.has(id)) &&
      group.edgeIds.every((id) => copiedEdgeIds.has(id)),
    )
    .map((group) => ({ ...group, nodeIds: [...group.nodeIds], edgeIds: [...group.edgeIds] }));

  return {
    nodes: nodes.map((node) => ({ ...node })),
    groups,
    edges: edges.map((edge) => {
      const points = resolveConnectorPoints(diagram.nodes, edge);
      return {
        ...edge,
        start: { ...points.start },
        end: { ...points.end },
        startAttachment: edge.startAttachment ? { ...edge.startAttachment } : undefined,
        endAttachment: edge.endAttachment ? { ...edge.endAttachment } : undefined,
        waypoints: edge.waypoints?.map((point) => ({ ...point })),
      };
    }),
  };
}

export function pasteCanvasSelection(
  clipboard: CanvasClipboard,
  makeId: () => string,
  offset: number,
): PastedCanvasSelection {
  const nodeIdMap = new Map<string, string>();
  const nodes = clipboard.nodes.map((node) => {
    const id = makeId();
    nodeIdMap.set(node.id, id);
    return { ...node, id, x: node.x + offset, y: node.y + offset };
  });
  const edges = clipboard.edges.map((edge) => {
    const id = makeId();
    const startNodeId = edge.startAttachment
      ? nodeIdMap.get(edge.startAttachment.nodeId)
      : undefined;
    const endNodeId = edge.endAttachment
      ? nodeIdMap.get(edge.endAttachment.nodeId)
      : undefined;
    const startAttachment = edge.startAttachment && startNodeId
      ? { ...edge.startAttachment, nodeId: startNodeId }
      : undefined;
    const endAttachment = edge.endAttachment && endNodeId
      ? { ...edge.endAttachment, nodeId: endNodeId }
      : undefined;
    return {
      ...edge,
      id,
      start: { x: edge.start.x + offset, y: edge.start.y + offset },
      end: { x: edge.end.x + offset, y: edge.end.y + offset },
      startAttachment,
      endAttachment,
      waypoints: edge.waypoints?.map((point) => ({
        x: point.x + offset,
        y: point.y + offset,
      })),
    };
  });
  const edgeIdMap = new Map(clipboard.edges.map((edge, index) => [edge.id, edges[index].id]));
  const groups = clipboard.groups.map((group) => ({
    id: makeId(),
    nodeIds: group.nodeIds.flatMap((id) => nodeIdMap.get(id) ?? []),
    edgeIds: group.edgeIds.flatMap((id) => edgeIdMap.get(id) ?? []),
  })).filter((group) => group.nodeIds.length + group.edgeIds.length >= 2);
  const nodeIds = nodes.map((node) => node.id);
  const edgeIds = edges.map((edge) => edge.id);
  return { nodes, edges, groups, selection: makeSelection(nodeIds, edgeIds) };
}

function makeSelection(nodeIds: string[], edgeIds: string[]): Selection {
  const count = nodeIds.length + edgeIds.length;
  if (count === 0) return null;
  if (count === 1) {
    return nodeIds.length === 1
      ? { kind: "node", id: nodeIds[0] }
      : { kind: "edge", id: edgeIds[0] };
  }
  return { kind: "multiple", nodeIds, edgeIds };
}
