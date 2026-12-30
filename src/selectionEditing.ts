import { clearAttachmentPointHints } from "./diagram";
import { selectedItemIds, type Selection } from "./selectionModel";
import type { Diagram, DiagramNode } from "./types";

export type BatchSelectionPatch = Partial<Pick<
  DiagramNode,
  "stroke" | "strokeWidth" | "fill" | "width" | "height" |
  "fontSize" | "fontFamily" | "fontWeight" | "fontStyle" | "textDecoration" | "textColor"
>>;

function bounded(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function applySelectionPropertyPatch(
  diagram: Diagram,
  selection: Selection,
  patch: BatchSelectionPatch,
): Diagram {
  const { nodeIds, edgeIds } = selectedItemIds(selection);
  const selectedNodes = new Set(nodeIds);
  const selectedEdges = new Set(edgeIds);
  const hasStrokeEdit = "stroke" in patch || "strokeWidth" in patch;
  const hasGeometryEdit = "width" in patch || "height" in patch;

  const nodes = diagram.nodes.map((node) => {
    if (!selectedNodes.has(node.id)) return node;
    const updated: DiagramNode = { ...node };
    if (patch.stroke !== undefined) updated.stroke = patch.stroke;
    if (patch.strokeWidth !== undefined) updated.strokeWidth = bounded(patch.strokeWidth, 0.5, 12);
    if (patch.fill !== undefined && node.type !== "icon") updated.fill = patch.fill;
    if (patch.width !== undefined) updated.width = bounded(patch.width, 24, Number.MAX_SAFE_INTEGER);
    if (patch.height !== undefined) updated.height = bounded(patch.height, 24, Number.MAX_SAFE_INTEGER);
    if (patch.fontSize !== undefined) updated.fontSize = bounded(patch.fontSize, 10, 36);
    if (patch.fontFamily !== undefined) updated.fontFamily = patch.fontFamily;
    if (patch.fontWeight !== undefined) updated.fontWeight = patch.fontWeight;
    if (patch.fontStyle !== undefined) updated.fontStyle = patch.fontStyle;
    if (patch.textDecoration !== undefined) updated.textDecoration = patch.textDecoration;
    if (patch.textColor !== undefined) updated.textColor = patch.textColor;
    if (node.type === "icon" && hasStrokeEdit) updated.strokeEnabled = true;
    return updated;
  });

  let edges = diagram.edges.map((edge) => {
    if (!selectedEdges.has(edge.id)) return edge;
    return {
      ...edge,
      ...(patch.stroke === undefined ? {} : { stroke: patch.stroke }),
      ...(patch.strokeWidth === undefined ? {} : { strokeWidth: bounded(patch.strokeWidth, 0.5, 12) }),
    };
  });
  if (hasGeometryEdit) {
    for (const nodeId of nodeIds) edges = clearAttachmentPointHints(edges, nodeId);
  }
  return { ...diagram, nodes, edges };
}
