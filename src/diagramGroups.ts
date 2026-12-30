import {
  selectedItemIds,
  selectionContains,
  type Selection,
  type SelectionKind,
} from "./selectionModel";
import type { Diagram, DiagramGroup } from "./types";

export interface DiagramGroupChange {
  diagram: Diagram;
  selection: Selection;
}

export function selectionForItemDrag(
  diagram: Diagram,
  selection: Selection,
  kind: SelectionKind,
  id: string,
): Selection {
  const liveNodeIds = new Set(diagram.nodes.map((node) => node.id));
  const liveEdgeIds = new Set(diagram.edges.map((edge) => edge.id));
  const selected = selectedItemIds(selection);
  const nodeIds = new Set(
    selectionContains(selection, kind, id)
      ? selected.nodeIds.filter((nodeId) => liveNodeIds.has(nodeId))
      : kind === "node" && liveNodeIds.has(id) ? [id] : [],
  );
  const edgeIds = new Set(
    selectionContains(selection, kind, id)
      ? selected.edgeIds.filter((edgeId) => liveEdgeIds.has(edgeId))
      : kind === "edge" && liveEdgeIds.has(id) ? [id] : [],
  );
  let changed = true;
  while (changed) {
    changed = false;
    for (const group of diagram.groups ?? []) {
      if (!group.nodeIds.some((nodeId) => nodeIds.has(nodeId)) &&
          !group.edgeIds.some((edgeId) => edgeIds.has(edgeId))) continue;
      for (const nodeId of group.nodeIds) {
        if (liveNodeIds.has(nodeId) && !nodeIds.has(nodeId)) {
          nodeIds.add(nodeId);
          changed = true;
        }
      }
      for (const edgeId of group.edgeIds) {
        if (liveEdgeIds.has(edgeId) && !edgeIds.has(edgeId)) {
          edgeIds.add(edgeId);
          changed = true;
        }
      }
    }
  }
  return makeSelection([...nodeIds], [...edgeIds]);
}

export function canGroupSelection(diagram: Diagram, selection: Selection): boolean {
  const { nodeIds, edgeIds } = selectedItemIds(selection);
  const selectedNodeIds = [...new Set(nodeIds)];
  const selectedEdgeIds = [...new Set(edgeIds)];
  if (selectedNodeIds.length + selectedEdgeIds.length < 2) return false;
  return !(diagram.groups ?? []).some((group) =>
    sameMembers(group.nodeIds, selectedNodeIds) &&
    sameMembers(group.edgeIds, selectedEdgeIds),
  );
}

export function canUngroupSelection(diagram: Diagram, selection: Selection): boolean {
  const selected = selectedItemIds(selection);
  return (diagram.groups ?? []).some((group) =>
    group.nodeIds.some((id) => selected.nodeIds.includes(id)) ||
    group.edgeIds.some((id) => selected.edgeIds.includes(id)),
  );
}

export function groupSelection(
  diagram: Diagram,
  selection: Selection,
  makeId: () => string,
): DiagramGroupChange | null {
  if (!canGroupSelection(diagram, selection)) return null;
  const initial = selectedItemIds(selection);
  const nodeIds = new Set(initial.nodeIds);
  const edgeIds = new Set(initial.edgeIds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const group of diagram.groups ?? []) {
      if (!group.nodeIds.some((id) => nodeIds.has(id)) &&
          !group.edgeIds.some((id) => edgeIds.has(id))) continue;
      for (const id of group.nodeIds) {
        if (!nodeIds.has(id)) {
          nodeIds.add(id);
          changed = true;
        }
      }
      for (const id of group.edgeIds) {
        if (!edgeIds.has(id)) {
          edgeIds.add(id);
          changed = true;
        }
      }
    }
  }
  const group: DiagramGroup = {
    id: makeId(),
    nodeIds: [...nodeIds],
    edgeIds: [...edgeIds],
  };
  const oldGroups = diagram.groups ?? [];
  if (oldGroups.some((existing) =>
    sameMembers(existing.nodeIds, group.nodeIds) && sameMembers(existing.edgeIds, group.edgeIds),
  )) return null;
  const diagramGroups = oldGroups.filter((existing) =>
    !existing.nodeIds.some((id) => nodeIds.has(id)) &&
    !existing.edgeIds.some((id) => edgeIds.has(id)),
  );
  return {
    diagram: { ...diagram, groups: [...diagramGroups, group] },
    selection: makeSelection(group.nodeIds, group.edgeIds),
  };
}

export function ungroupSelection(diagram: Diagram, selection: Selection): DiagramGroupChange | null {
  if (!canUngroupSelection(diagram, selection)) return null;
  const selected = selectedItemIds(selection);
  const groups = diagram.groups ?? [];
  return {
    diagram: {
      ...diagram,
      groups: groups.filter((group) =>
        !group.nodeIds.some((id) => selected.nodeIds.includes(id)) &&
        !group.edgeIds.some((id) => selected.edgeIds.includes(id)),
      ),
    },
    selection,
  };
}

export function groupingKeyboardAction(input: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  canvasFocused: boolean;
  editableTarget: boolean;
  canGroup: boolean;
  canUngroup: boolean;
}): "group" | "ungroup" | undefined {
  if (
    input.key.toLowerCase() !== "g" ||
    (!input.ctrlKey && !input.metaKey) ||
    !input.canvasFocused ||
    input.editableTarget
  ) return undefined;
  if (input.shiftKey) return input.canUngroup ? "ungroup" : undefined;
  return input.canGroup ? "group" : undefined;
}

function makeSelection(nodeIds: string[], edgeIds: string[]): Selection {
  if (nodeIds.length + edgeIds.length === 0) return null;
  if (nodeIds.length + edgeIds.length === 1) {
    return nodeIds.length
      ? { kind: "node", id: nodeIds[0] }
      : { kind: "edge", id: edgeIds[0] };
  }
  return { kind: "multiple", nodeIds, edgeIds };
}

function sameMembers(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((id) => right.includes(id));
}
