import type { Diagram } from "./types";

export type SelectionItem =
  | { kind: "node"; id: string }
  | { kind: "edge"; id: string };

export interface MultipleSelection {
  kind: "multiple";
  nodeIds: string[];
  edgeIds: string[];
}

export type Selection = SelectionItem | MultipleSelection | null;
export type SelectionKind = "node" | "edge";

export interface SelectedItemIds {
  nodeIds: string[];
  edgeIds: string[];
}

export function selectedItemIds(selection: Selection): SelectedItemIds {
  if (!selection) return { nodeIds: [], edgeIds: [] };
  if (selection.kind === "node") return { nodeIds: [selection.id], edgeIds: [] };
  if (selection.kind === "edge") return { nodeIds: [], edgeIds: [selection.id] };
  return { nodeIds: selection.nodeIds, edgeIds: selection.edgeIds };
}

export function selectionContains(selection: Selection, kind: SelectionKind, id: string): boolean {
  if (!selection) return false;
  if (selection.kind === "multiple") {
    return (kind === "node" ? selection.nodeIds : selection.edgeIds).includes(id);
  }
  return selection.kind === kind && selection.id === id;
}

export function toggleSelectionItem(selection: Selection, kind: SelectionKind, id: string): Selection {
  const { nodeIds, edgeIds } = selectedItemIds(selection);
  const ids = kind === "node" ? nodeIds : edgeIds;
  const nextIds = ids.includes(id) ? ids.filter((itemId) => itemId !== id) : [...ids, id];
  const next = kind === "node" ? { nodeIds: nextIds, edgeIds } : { nodeIds, edgeIds: nextIds };
  return makeSelection(next.nodeIds, next.edgeIds);
}

export function selectionForItemClick(
  selection: Selection,
  kind: SelectionKind,
  id: string,
  modifiers: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean },
): Selection {
  if (modifiers.ctrlKey || modifiers.metaKey || modifiers.shiftKey) {
    return toggleSelectionItem(selection, kind, id);
  }
  return kind === "node" ? { kind: "node", id } : { kind: "edge", id };
}

export function selectAllCanvasItems(diagram: Diagram): Selection {
  const nodeIds = diagram.nodes.map((node) => node.id);
  const edgeIds = diagram.edges.map((edge) => edge.id);
  return makeSelection(nodeIds, edgeIds);
}

export function shouldSelectAllOnCanvas(input: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  canvasFocused: boolean;
  editableTarget: boolean;
}): boolean {
  return input.key.toLowerCase() === "a" &&
    (input.ctrlKey || input.metaKey) &&
    input.canvasFocused &&
    !input.editableTarget;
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
