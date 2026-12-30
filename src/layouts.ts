import type {
  Diagram,
  DiagramEdge,
  DiagramNode,
  DiagramPoint,
  HierarchyLayout,
  HierarchyNodeRole,
  NodeType,
} from "./types.ts";

export type { HierarchyLayout } from "./types.ts";

interface LayoutTree {
  id: string;
  children: LayoutTree[];
}

type LayoutDirection = "down" | "left" | "right";

interface TemplateNodeSpec {
  label: string;
  role: HierarchyNodeRole;
  parentIndex: number | null;
  offset?: DiagramPoint;
}

export interface HierarchyTemplateResult {
  diagram: Diagram;
  rootId: string;
}

export interface HierarchyActionResult {
  diagram: Diagram;
  nodeId: string;
}

const templateNodes: Record<HierarchyLayout, TemplateNodeSpec[]> = {
  classic: [
    { label: "Product launch", role: "topic", parentIndex: null },
    { label: "Audience", role: "branch", parentIndex: 0 },
    { label: "Value proposition", role: "branch", parentIndex: 0 },
    { label: "Customer needs", role: "detail", parentIndex: 1 },
    { label: "Channels", role: "detail", parentIndex: 1 },
    { label: "Key message", role: "detail", parentIndex: 2 },
    { label: "Launch goals", role: "detail", parentIndex: 2 },
  ],
  "free-position": [
    { label: "Campaign plan", role: "topic", parentIndex: null, offset: { x: 0, y: 0 } },
    { label: "Audience", role: "branch", parentIndex: 0, offset: { x: -250, y: -115 } },
    { label: "Channels", role: "branch", parentIndex: 0, offset: { x: 235, y: -100 } },
    { label: "Key message", role: "branch", parentIndex: 0, offset: { x: -245, y: 155 } },
    { label: "Customer groups", role: "detail", parentIndex: 1, offset: { x: -420, y: -155 } },
    { label: "Launch goals", role: "detail", parentIndex: 2, offset: { x: 400, y: -125 } },
  ],
  tree: [
    { label: "Project plan", role: "topic", parentIndex: null },
    { label: "Research", role: "branch", parentIndex: 0 },
    { label: "Design", role: "branch", parentIndex: 0 },
    { label: "User interviews", role: "detail", parentIndex: 1 },
    { label: "Prototype", role: "detail", parentIndex: 2 },
  ],
  "org-chart": [
    { label: "Chief Executive", role: "topic", parentIndex: null },
    { label: "Engineering Director", role: "role", parentIndex: 0 },
    { label: "Operations Director", role: "role", parentIndex: 0 },
    { label: "Product Manager", role: "role", parentIndex: 1 },
    { label: "Platform Manager", role: "role", parentIndex: 1 },
    { label: "People Lead", role: "role", parentIndex: 2 },
  ],
  timeline: [
    { label: "Onboarding roadmap", role: "topic", parentIndex: null },
    { label: "Before day one", role: "stage", parentIndex: 0 },
    { label: "First week", role: "stage", parentIndex: 0 },
    { label: "First month", role: "stage", parentIndex: 0 },
    { label: "Prepare equipment", role: "task", parentIndex: 1 },
    { label: "Share welcome pack", role: "task", parentIndex: 1 },
    { label: "Meet the team", role: "task", parentIndex: 2 },
    { label: "Set first goals", role: "task", parentIndex: 2 },
    { label: "Review progress", role: "task", parentIndex: 3 },
  ],
  "left-tree": [
    { label: "Product team", role: "topic", parentIndex: null },
    { label: "Engineering", role: "branch", parentIndex: 0 },
    { label: "Design", role: "branch", parentIndex: 0 },
    { label: "Platform", role: "detail", parentIndex: 1 },
    { label: "Research", role: "detail", parentIndex: 2 },
  ],
  "right-tree": [
    { label: "Product team", role: "topic", parentIndex: null },
    { label: "Engineering", role: "branch", parentIndex: 0 },
    { label: "Design", role: "branch", parentIndex: 0 },
    { label: "Platform", role: "detail", parentIndex: 1 },
    { label: "Research", role: "detail", parentIndex: 2 },
  ],
  fishbone: [
    { label: "Improve retention", role: "topic", parentIndex: null },
    { label: "Product", role: "cause", parentIndex: 0 },
    { label: "Support", role: "cause", parentIndex: 0 },
    { label: "Pricing", role: "cause", parentIndex: 0 },
    { label: "Onboarding friction", role: "cause", parentIndex: 1 },
    { label: "Slow response", role: "cause", parentIndex: 2 },
    { label: "Plan confusion", role: "cause", parentIndex: 3 },
  ],
  "left-bracket": [
    { label: "Strategy", role: "topic", parentIndex: null },
    { label: "People", role: "branch", parentIndex: 0 },
    { label: "Process", role: "branch", parentIndex: 0 },
    { label: "Hiring", role: "detail", parentIndex: 1 },
    { label: "Review cycle", role: "detail", parentIndex: 2 },
  ],
  "right-bracket": [
    { label: "Strategy", role: "topic", parentIndex: null },
    { label: "People", role: "branch", parentIndex: 0 },
    { label: "Process", role: "branch", parentIndex: 0 },
    { label: "Hiring", role: "detail", parentIndex: 1 },
    { label: "Review cycle", role: "detail", parentIndex: 2 },
  ],
};

const hierarchyStyle = (
  layout: HierarchyLayout,
  role: HierarchyNodeRole,
): { type: NodeType; width: number; height: number; fill: string; stroke: string; textColor: string } => {
  if (layout === "timeline" && role === "stage") {
    return { type: "diamond", width: 148, height: 92, fill: "#fff5e7", stroke: "#d99b42", textColor: "#4b3b24" };
  }
  if (layout === "timeline" && role === "task") {
    return { type: "rectangle", width: 156, height: 68, fill: "#ffffff", stroke: "#8b99ae", textColor: "#283445" };
  }
  if (layout === "org-chart") {
    return role !== "topic"
      ? { type: "rectangle", width: 176, height: 76, fill: "#edf3fc", stroke: "#6685bf", textColor: "#283445" }
      : { type: "rectangle", width: 196, height: 84, fill: "#355f9c", stroke: "#284d82", textColor: "#ffffff" };
  }
  if (role === "topic") {
    return { type: "ellipse", width: 184, height: 84, fill: "#eaf3ff", stroke: "#4b82cf", textColor: "#283445" };
  }
  if (layout === "classic" || layout === "free-position") {
    return role === "branch"
      ? { type: "cloud", width: 154, height: 84, fill: "#f0f6ff", stroke: "#789bd0", textColor: "#283445" }
      : { type: "rectangle", width: 152, height: 70, fill: "#ffffff", stroke: "#8b99ae", textColor: "#283445" };
  }
  if (role === "cause") {
    return { type: "rectangle", width: 150, height: 68, fill: "#fff5e7", stroke: "#d99b42", textColor: "#4b3b24" };
  }
  return { type: "rectangle", width: 160, height: 72, fill: "#ffffff", stroke: "#8b99ae", textColor: "#283445" };
};

function createHierarchyNode(
  id: string,
  layout: HierarchyLayout,
  role: HierarchyNodeRole,
  text: string,
  center: DiagramPoint,
): DiagramNode {
  const style = hierarchyStyle(layout, role);
  return {
    id,
    type: style.type,
    x: center.x - style.width / 2,
    y: center.y - style.height / 2,
    width: style.width,
    height: style.height,
    text,
    fill: style.fill,
    stroke: style.stroke,
    strokeWidth: 1.5,
    fontSize: 15,
    fontFamily: "Inter",
    fontWeight: role === "topic" || role === "role" ? "bold" : "normal",
    textColor: style.textColor,
    hierarchyLayout: layout,
    hierarchyRole: role,
  };
}

function createHierarchyEdge(id: string, parentId: string, childId: string): DiagramEdge {
  return {
    id,
    type: "connector",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 0 },
    stroke: "#8894a8",
    strokeWidth: 1.5,
    route: "straight",
    endArrow: true,
    startAttachment: { nodeId: parentId },
    endAttachment: { nodeId: childId },
  };
}

function connectedTree(diagram: Diagram, rootId: string): LayoutTree | null {
  const nodeIds = new Set(diagram.nodes.map((node) => node.id));
  if (!nodeIds.has(rootId)) return null;

  const neighbors = new Map<string, Set<string>>();
  for (const id of nodeIds) neighbors.set(id, new Set());
  for (const edge of diagram.edges) {
    const startId = edge.startAttachment?.nodeId;
    const endId = edge.endAttachment?.nodeId;
    if (!startId || !endId || startId === endId || !nodeIds.has(startId) || !nodeIds.has(endId)) continue;
    neighbors.get(startId)?.add(endId);
    neighbors.get(endId)?.add(startId);
  }

  const children = new Map<string, string[]>();
  const visited = new Set([rootId]);
  const queue = [rootId];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    for (const neighbor of neighbors.get(current) ?? []) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      queue.push(neighbor);
      const currentChildren = children.get(current) ?? [];
      currentChildren.push(neighbor);
      children.set(current, currentChildren);
    }
  }

  if (visited.size < 2) return null;
  const build = (id: string): LayoutTree => ({
    id,
    children: (children.get(id) ?? []).map(build),
  });
  return build(rootId);
}

function nodeCenter(node: DiagramNode): DiagramPoint {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

function nodeAtCenter(node: DiagramNode, center: DiagramPoint): DiagramNode {
  return { ...node, x: center.x - node.width / 2, y: center.y - node.height / 2 };
}

function layoutTree(
  root: LayoutTree,
  nodes: Map<string, DiagramNode>,
  rootCenter: DiagramPoint,
  direction: LayoutDirection,
  primaryGap: number,
  crossGap: number,
): Map<string, DiagramPoint> {
  const horizontal = direction !== "down";
  const sign = direction === "left" ? -1 : 1;
  const primarySize = (node: DiagramNode) => horizontal ? node.width : node.height;
  const crossSize = (node: DiagramNode) => horizontal ? node.height : node.width;
  const depthSizes: number[] = [];

  const collectDepthSizes = (tree: LayoutTree, depth: number) => {
    const node = nodes.get(tree.id);
    if (!node) return;
    depthSizes[depth] = Math.max(depthSizes[depth] ?? 0, primarySize(node));
    for (const child of tree.children) collectDepthSizes(child, depth + 1);
  };
  collectDepthSizes(root, 0);

  const primaryCenters = [horizontal ? rootCenter.x : rootCenter.y];
  for (let depth = 1; depth < depthSizes.length; depth += 1) {
    primaryCenters[depth] = primaryCenters[depth - 1] +
      sign * ((depthSizes[depth - 1] + depthSizes[depth]) / 2 + primaryGap);
  }

  const spans = new Map<LayoutTree, number>();
  const measure = (tree: LayoutTree): number => {
    const node = nodes.get(tree.id);
    if (!node) return 0;
    const childSpan = tree.children.reduce((sum, child) => sum + measure(child), 0) +
      Math.max(0, tree.children.length - 1) * crossGap;
    const span = Math.max(crossSize(node), childSpan);
    spans.set(tree, span);
    return span;
  };
  measure(root);

  const positions = new Map<string, DiagramPoint>();
  const place = (tree: LayoutTree, depth: number, crossCenter: number) => {
    const node = nodes.get(tree.id);
    if (!node) return;
    const primaryCenter = primaryCenters[depth];
    positions.set(tree.id, horizontal
      ? { x: primaryCenter, y: crossCenter }
      : { x: crossCenter, y: primaryCenter });

    const totalChildrenSpan = tree.children.reduce((sum, child) => sum + (spans.get(child) ?? 0), 0) +
      Math.max(0, tree.children.length - 1) * crossGap;
    let crossCursor = crossCenter - totalChildrenSpan / 2;
    for (const child of tree.children) {
      const childSpan = spans.get(child) ?? 0;
      place(child, depth + 1, crossCursor + childSpan / 2);
      crossCursor += childSpan + crossGap;
    }
  };
  place(root, 0, horizontal ? rootCenter.y : rootCenter.x);
  return positions;
}

function treeSpan(tree: LayoutTree, nodes: Map<string, DiagramNode>, gap: number): number {
  const node = nodes.get(tree.id);
  if (!node) return 0;
  const childSpan = tree.children.reduce((sum, child) => sum + treeSpan(child, nodes, gap), 0) +
    Math.max(0, tree.children.length - 1) * gap;
  return Math.max(node.height, childSpan);
}

function classicMindMap(
  root: LayoutTree,
  nodes: Map<string, DiagramNode>,
  rootCenter: DiagramPoint,
): Map<string, DiagramPoint> {
  const positions = new Map<string, DiagramPoint>([[root.id, rootCenter]]);
  const rootNode = nodes.get(root.id);
  if (!rootNode) return positions;
  const sides: { direction: "left" | "right"; branches: LayoutTree[] }[] = [
    { direction: "right", branches: [] },
    { direction: "left", branches: [] },
  ];
  root.children.forEach((branch, index) => sides[index % 2].branches.push(branch));

  for (const { direction, branches } of sides) {
    const gap = 48;
    const totalSpan = branches.reduce((sum, branch) => sum + treeSpan(branch, nodes, gap), 0) +
      Math.max(0, branches.length - 1) * gap;
    let cursor = rootCenter.y - totalSpan / 2;
    for (const branch of branches) {
      const span = treeSpan(branch, nodes, gap);
      const node = nodes.get(branch.id);
      if (!node) continue;
      const branchCenter = {
        x: rootCenter.x + (direction === "right" ? 1 : -1) * (rootNode.width / 2 + 110 + node.width / 2),
        y: cursor + span / 2,
      };
      for (const [id, point] of layoutTree(branch, nodes, branchCenter, direction, 105, gap)) {
        positions.set(id, point);
      }
      cursor += span + gap;
    }
  }
  return positions;
}

function fishboneLayout(root: LayoutTree, nodes: Map<string, DiagramNode>, rootCenter: DiagramPoint): Map<string, DiagramPoint> {
  const rootNode = nodes.get(root.id);
  if (!rootNode) return new Map();
  const positions = new Map<string, DiagramPoint>([[root.id, rootCenter]]);
  const mainGap = 118;
  let spineX = rootCenter.x - rootNode.width / 2 - mainGap;

  const placeRibs = (branch: LayoutTree, center: DiagramPoint, side: number, depth: number) => {
    const node = nodes.get(branch.id);
    if (!node) return;
    positions.set(branch.id, center);
    branch.children.forEach((child, index) => {
      const childNode = nodes.get(child.id);
      if (!childNode) return;
      const childSide = index % 2 === 0 ? side : -side;
      const childCenter = {
        x: center.x - node.width / 2 - 82 - childNode.width / 2,
        y: center.y + childSide * (node.height / 2 + childNode.height / 2 + 54 + depth * 20),
      };
      placeRibs(child, childCenter, childSide, depth + 1);
    });
  };

  root.children.forEach((branch, index) => {
    const node = nodes.get(branch.id);
    if (!node) return;
    const center = { x: spineX - node.width / 2, y: rootCenter.y };
    placeRibs(branch, center, index % 2 === 0 ? -1 : 1, 0);
    spineX = center.x - node.width / 2 - mainGap;
  });
  return positions;
}

export function layoutConnectedHierarchy(
  diagram: Diagram,
  rootId: string,
  layout: HierarchyLayout,
): Diagram | null {
  if (layout === "free-position") return null;
  const tree = connectedTree(diagram, rootId);
  if (!tree) return null;
  const nodes = new Map(diagram.nodes.map((node) => [node.id, node]));
  const rootNode = nodes.get(rootId);
  if (!rootNode) return null;
  const rootCenter = nodeCenter(rootNode);
  let positions: Map<string, DiagramPoint>;

  switch (layout) {
    case "classic":
      positions = classicMindMap(tree, nodes, rootCenter);
      break;
    case "tree":
      positions = layoutTree(tree, nodes, rootCenter, "down", 105, 72);
      break;
    case "org-chart":
      positions = layoutTree(tree, nodes, rootCenter, "down", 145, 105);
      break;
    case "timeline":
      positions = layoutTree(tree, nodes, rootCenter, "right", 205, 92);
      break;
    case "left-tree":
      positions = layoutTree(tree, nodes, rootCenter, "left", 115, 82);
      break;
    case "right-tree":
      positions = layoutTree(tree, nodes, rootCenter, "right", 115, 82);
      break;
    case "fishbone":
      positions = fishboneLayout(tree, nodes, rootCenter);
      break;
    case "left-bracket":
      positions = layoutTree(tree, nodes, rootCenter, "left", 175, 112);
      break;
    case "right-bracket":
      positions = layoutTree(tree, nodes, rootCenter, "right", 175, 112);
      break;
    default:
      return null;
  }

  return {
    ...diagram,
    nodes: diagram.nodes.map((node) => {
      const center = positions.get(node.id);
      return center ? nodeAtCenter(node, center) : node;
    }),
  };
}

export function createHierarchyTemplate(
  layout: HierarchyLayout,
  makeId: () => string,
  center: DiagramPoint,
): HierarchyTemplateResult {
  const specs = templateNodes[layout];
  const nodes = specs.map((spec) => {
    const offset = spec.offset ?? { x: 0, y: 0 };
    return createHierarchyNode(makeId(), layout, spec.role, spec.label, {
      x: center.x + offset.x,
      y: center.y + offset.y,
    });
  });
  const edges = specs.flatMap((spec, index) =>
    spec.parentIndex === null ? [] : [createHierarchyEdge(makeId(), nodes[spec.parentIndex].id, nodes[index].id)],
  );
  const rootId = nodes[0].id;
  const diagram: Diagram = { version: 1, nodes, edges };
  const arranged = layout === "free-position" ? null : layoutConnectedHierarchy(diagram, rootId, layout);
  return { diagram: arranged ?? diagram, rootId };
}

function parentNodeId(diagram: Diagram, nodeId: string): string | undefined {
  return diagram.edges.find((edge) =>
    edge.startAttachment?.nodeId &&
    edge.endAttachment?.nodeId === nodeId &&
    edge.startAttachment.nodeId !== nodeId,
  )?.startAttachment?.nodeId;
}

function hierarchyRootId(diagram: Diagram, nodeId: string): string {
  let current = nodeId;
  const visited = new Set<string>();
  while (!visited.has(current)) {
    visited.add(current);
    const parentId = parentNodeId(diagram, current);
    if (!parentId || !diagram.nodes.some((node) => node.id === parentId)) break;
    current = parentId;
  }
  return current;
}

function childRole(layout: HierarchyLayout, parentRole: HierarchyNodeRole): HierarchyNodeRole {
  if (layout === "org-chart") return "role";
  if (layout === "timeline") return parentRole === "topic" ? "stage" : "task";
  if (layout === "fishbone") return "cause";
  return parentRole === "topic" ? "branch" : "detail";
}

function defaultChildLabel(layout: HierarchyLayout, role: HierarchyNodeRole): string {
  if (layout === "timeline") return role === "stage" ? "New stage" : "New task";
  if (layout === "org-chart") return "New role";
  if (layout === "fishbone") return "New cause";
  if (role === "branch") return "New topic";
  if (role === "detail") return "Supporting idea";
  return "New topic";
}

function arrangeAfterGrowth(diagram: Diagram, rootId: string, layout: HierarchyLayout): Diagram {
  if (layout === "free-position") return diagram;
  return layoutConnectedHierarchy(diagram, rootId, layout) ?? diagram;
}

export function addHierarchyChild(
  diagram: Diagram,
  parentId: string,
  makeId: () => string,
): HierarchyActionResult | null {
  const parent = diagram.nodes.find((node) => node.id === parentId);
  const layout = parent?.hierarchyLayout;
  const parentRole = parent?.hierarchyRole;
  if (!parent || !layout || !parentRole) return null;

  const role = childRole(layout, parentRole);
  const child = createHierarchyNode(makeId(), layout, role, defaultChildLabel(layout, role), {
    x: parent.x + parent.width + 90,
    y: parent.y + parent.height / 2,
  });
  child.fontFamily = parent.fontFamily ?? child.fontFamily;
  const rootId = hierarchyRootId(diagram, parentId);
  const next = {
    ...diagram,
    nodes: [...diagram.nodes, child],
    edges: [...diagram.edges, createHierarchyEdge(makeId(), parentId, child.id)],
  };
  return { diagram: arrangeAfterGrowth(next, rootId, layout), nodeId: child.id };
}

export function addHierarchyPeer(
  diagram: Diagram,
  selectedId: string,
  makeId: () => string,
): HierarchyActionResult | null {
  const selected = diagram.nodes.find((node) => node.id === selectedId);
  const parentId = parentNodeId(diagram, selectedId);
  const layout = selected?.hierarchyLayout;
  if (!selected || !parentId || !layout || !selected.hierarchyRole) return null;
  const peer = {
    ...selected,
    id: makeId(),
    x: selected.x + selected.width + 64,
    text: defaultChildLabel(layout, selected.hierarchyRole),
  };
  const rootId = hierarchyRootId(diagram, selectedId);
  const next = {
    ...diagram,
    nodes: [...diagram.nodes, peer],
    edges: [...diagram.edges, createHierarchyEdge(makeId(), parentId, peer.id)],
  };
  return { diagram: arrangeAfterGrowth(next, rootId, layout), nodeId: peer.id };
}
