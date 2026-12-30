import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, PointerEvent as ReactPointerEvent } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  CalendarRange,
  Check,
  ChevronDown,
  Circle,
  Cloud as CloudIcon,
  CornerDownRight,
  Database as DatabaseIcon,
  Diamond,
  FileText,
  FileImage,
  HardDrive,
  Hand,
  Layers,
  Minus,
  MousePointer2,
  MoveRight,
  Network,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Plus,
  Redo2,
  Save,
  Search,
  Shapes,
  Sparkles,
  Square,
  Spline,
  StickyNote,
  Type,
  Undo2,
  Upload,
  Workflow,
  X,
} from "lucide-react";
import {
  attachEdgeEndpoint,
  clearAttachmentPointHints,
  cloudPath,
  connectionPointById,
  connectorDasharray,
  connectorWaypointHandles,
  customShapeDetailPath,
  customShapePath,
  databasePath,
  documentPath,
  annotationPath,
  resolveConnectorGeometry,
  iconBorderStyle,
  iconArtworkLayout,
  isCustomShape,
  type NodeResizeHandle,
  NODE_BORDER_RADIUS,
  moveConnectorBody,
  nodeResizePoints,
  resizeNode,
  resolveConnectorPoints,
  shapeConnectionPoints,
  strokeWidthToSvgUnits,
  updateConnectorWaypoint,
} from "./diagram";
import type {
  ArrowDirection,
  ConnectionPointId,
  ConnectorRoute,
  ConnectorLineStyle,
  ConnectorType,
  Diagram,
  DiagramEdge,
  DiagramNode,
  DiagramThemeId,
  HierarchyNodeRole,
  NodeType,
  DiagramPage,
  NodeAttachment,
  PageOrientation,
  PageSizeId,
} from "./types";
import { IconCatalogPanel } from "./IconCatalogPanel";
import { IconBorderControls, IconCaptionField, IconCropControls } from "./IconInspectorControls";
import {
  createIconNode,
  groupAssetsByPack,
  groupCustomIconsByCategory,
  loadCustomIcons,
  loadImportedAssets,
  safeExternalUrl,
  saveCustomIconAsset,
  type CustomIconAsset,
  type IconAsset,
} from "./iconCatalog";
import { sanitizeSvg, svgDataUri } from "./svgSanitizer";
import { popUndoSnapshot, pushUndoSnapshot } from "./diagramHistory";
import {
  canvasClipboardAction,
  copyCanvasSelection,
  pasteCanvasSelection,
  type CanvasClipboard,
} from "./canvasClipboard";
import { MultiSelectionInspector, type AlignmentAction } from "./MultiSelectionInspector";
import {
  alignOrDistributeNodes,
  normalizeMarqueeRect,
  selectItemsInMarquee,
  type MarqueeRect,
} from "./selectionAlignment";
import { applySelectionPropertyPatch, type BatchSelectionPatch } from "./selectionEditing";
import { ShapeCellControls } from "./ShapeCellControls";
import { fitTextToShapeCell, getNodeTextCells, getShapeTextCellLayout, updateNodeTextCell } from "./shapeTextCells";
import { PageThemeControls } from "./PageThemeControls";
import {
  applyDiagramTheme,
  applyEdgeTheme,
  applyNodeTheme,
  applyThemeToNewDiagramElements,
  diagramFontStack,
  fontOptions,
  getDiagramTheme,
  isDiagramTheme,
  isFontChoice,
} from "./diagramThemes";
import {
  selectAllCanvasItems,
  selectionContains,
  selectionForItemClick,
  selectedItemIds,
  shouldSelectAllOnCanvas,
  type MultipleSelection,
  type Selection,
} from "./selectionModel";
import { selectionArrowNudge, translateSelection } from "./selectionMovement";
import {
  canGroupSelection,
  canUngroupSelection,
  groupSelection,
  groupingKeyboardAction,
  selectionForItemDrag,
  ungroupSelection,
} from "./diagramGroups";
import {
  addHierarchyChild,
  addHierarchyPeer,
  createHierarchyTemplate,
  type HierarchyLayout,
} from "./layouts";

type Tool = "select" | "hand" | NodeType | "connector";
type Point = { x: number; y: number };
type Interaction =
  | { kind: "draw-node"; id: string; type: NodeType; origin: Point; original: Diagram }
  | {
      kind: "draw-edge";
      id: string;
      origin: Point;
      startAttachment?: NodeAttachment;
      original: Diagram;
    }
  | { kind: "move-node"; id: string; origin: Point; node: DiagramNode; original: Diagram }
  | { kind: "move-selection"; origin: Point; selection: MultipleSelection; original: Diagram }
  | { kind: "resize-node"; id: string; handle: NodeResizeHandle; origin: Point; node: DiagramNode; original: Diagram }
  | { kind: "move-edge"; id: string; origin: Point; edge: DiagramEdge; original: Diagram }
  | { kind: "move-edge-end"; id: string; handle: "start" | "end"; origin: Point; edge: DiagramEdge; original: Diagram }
  | { kind: "move-edge-waypoint"; id: string; index: number; origin: Point; original: Diagram }
  | { kind: "marquee"; origin: Point }
  | { kind: "pan"; pointer: Point; center: Point };

const initialDiagram: Diagram = {
  version: 1,
  nodes: [
    {
      id: "node-start",
      type: "ellipse",
      x: 290,
      y: 310,
      width: 172,
      height: 72,
      text: "Start here",
      fill: "#eaf3ff",
      stroke: "#4b82cf",
      strokeWidth: 1.5,
      fontSize: 16,
    },
    {
      id: "node-step",
      type: "rectangle",
      x: 610,
      y: 284,
      width: 210,
      height: 124,
      text: "Add your first step",
      fill: "#ffffff",
      stroke: "#77849a",
      strokeWidth: 1.5,
      fontSize: 16,
    },
    {
      id: "node-decision",
      type: "diamond",
      x: 966,
      y: 278,
      width: 152,
      height: 136,
      text: "Ready?",
      fill: "#fff5e7",
      stroke: "#d99b42",
      strokeWidth: 1.5,
      fontSize: 16,
    },
  ],
  edges: [
    {
      id: "edge-start-step",
      type: "connector",
      start: { x: 462, y: 346 },
      end: { x: 610, y: 346 },
      stroke: "#8894a8",
      strokeWidth: 1.5,
      endArrow: true,
      route: "straight",
      startAttachment: { nodeId: "node-start" },
      endAttachment: { nodeId: "node-step" },
    },
    {
      id: "edge-step-decision",
      type: "connector",
      start: { x: 820, y: 346 },
      end: { x: 966, y: 346 },
      stroke: "#8894a8",
      strokeWidth: 1.5,
      endArrow: true,
      route: "straight",
      startAttachment: { nodeId: "node-step" },
      endAttachment: { nodeId: "node-decision" },
    },
  ],
};

const cloneDiagram = (diagram: Diagram): Diagram => JSON.parse(JSON.stringify(diagram)) as Diagram;
const makeId = () => `item-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
const NODE_TYPES: NodeType[] = [
  "rectangle", "ellipse", "diamond", "document", "database", "data-store", "cloud",
  "annotation", "text", "icon", "rounded-rectangle", "note", "square", "circle",
  "pill", "parallelogram", "hexagon", "triangle", "tape", "table", "isometric-box",
  "chevron", "stepped-panel", "wave-panel", "folder", "callout", "person",
  "partial-circle", "half-circle", "curved-pentagon", "split-panel", "layered-panel",
  "loop-arrow", "curved-arrow", "right-arrow", "left-arrow", "up-arrow", "down-arrow",
  "block-arrow", "chevron-arrow", "bidirectional-arrow", "notched-arrow", "bent-arrow",
  "turn-arrow", "callout-arrow", "expand-arrow", "return-arrow", "dashed-arrow-shape",
  "striped-arrow-shape", "direction-marker",
];
const isNodeType = (value: string): value is NodeType => NODE_TYPES.some((type) => type === value);
const isConnectorRoute = (value: string): value is ConnectorRoute =>
  value === "straight" || value === "elbow" || value === "curved";
const isConnectorLineStyle = (value: string): value is ConnectorLineStyle =>
  value === "solid" || value === "dashed" || value === "dotted" || value === "dash-dot";
const isConnectionPointId = (value: string | undefined): value is ConnectionPointId =>
  value === "top-left" ||
  value === "top" ||
  value === "top-right" ||
  value === "right" ||
  value === "bottom-right" ||
  value === "bottom" ||
  value === "bottom-left" ||
  value === "left";
const isNodeResizeHandle = (value: string | undefined): value is NodeResizeHandle =>
  value === "nw" || value === "n" || value === "ne" || value === "e" ||
  value === "se" || value === "s" || value === "sw" || value === "w";
interface ShapeTool {
  id: NodeType;
  label: string;
  defaultText: string;
  shortcut?: string;
  icon?: typeof Square;
}
const shapeCategories: { label: string; open?: boolean; tools: ShapeTool[] }[] = [
  {
    label: "General shapes",
    tools: [
      { id: "rectangle", label: "Rectangle", defaultText: "New step", shortcut: "R", icon: Square },
      { id: "rounded-rectangle", label: "Rounded rectangle", defaultText: "Rounded rectangle" },
      { id: "text", label: "Text", defaultText: "Add a label", shortcut: "T", icon: Type },
      { id: "note", label: "Note card", defaultText: "Add a note" },
      { id: "ellipse", label: "Ellipse", defaultText: "New topic", shortcut: "O", icon: Circle },
      { id: "square", label: "Square", defaultText: "Square" },
      { id: "circle", label: "Circle", defaultText: "Circle" },
      { id: "pill", label: "Pill panel", defaultText: "Pill panel" },
      { id: "diamond", label: "Diamond", defaultText: "Decision", shortcut: "D", icon: Diamond },
      { id: "parallelogram", label: "Parallelogram", defaultText: "Parallelogram" },
      { id: "hexagon", label: "Hexagon", defaultText: "Hexagon" },
      { id: "triangle", label: "Triangle", defaultText: "Triangle" },
      { id: "database", label: "Cylinder", defaultText: "Cylinder", icon: DatabaseIcon },
      { id: "cloud", label: "Cloud", defaultText: "Cloud", shortcut: "C", icon: CloudIcon },
      { id: "tape", label: "Tape / paper", defaultText: "Tape / paper" },
      { id: "table", label: "Grid / table", defaultText: "Table" },
      { id: "isometric-box", label: "Isometric box", defaultText: "Box" },
      { id: "chevron", label: "Chevron / flag", defaultText: "Flag" },
      { id: "stepped-panel", label: "Stepped panel", defaultText: "Stepped panel" },
      { id: "wave-panel", label: "Wavy panel", defaultText: "Wavy panel" },
      { id: "document", label: "Document", defaultText: "Document", shortcut: "F", icon: FileText },
      { id: "folder", label: "Folder", defaultText: "Folder" },
      { id: "callout", label: "Speech / callout", defaultText: "Say something" },
      { id: "person", label: "Person", defaultText: "Person" },
      { id: "partial-circle", label: "Partial circle", defaultText: "Partial circle" },
      { id: "half-circle", label: "Half circle", defaultText: "Half circle" },
      { id: "curved-pentagon", label: "Curved pentagon", defaultText: "Curved pentagon" },
      { id: "split-panel", label: "Split panel", defaultText: "Top / bottom" },
      { id: "layered-panel", label: "Layered panel", defaultText: "Layered panel" },
      { id: "loop-arrow", label: "Loop arrow", defaultText: "Loop" },
      { id: "curved-arrow", label: "Curved arrow shape", defaultText: "Continue" },
    ],
  },
  {
    label: "Flowchart",
    tools: [
      { id: "rectangle", label: "Process", defaultText: "Process", icon: Square },
      { id: "diamond", label: "Decision", defaultText: "Decision", shortcut: "D", icon: Diamond },
      { id: "pill", label: "Start / End", defaultText: "Start" },
      { id: "parallelogram", label: "Input / Output", defaultText: "Input / Output" },
      { id: "split-panel", label: "Subprocess", defaultText: "Subprocess" },
      { id: "document", label: "Document", defaultText: "Document", shortcut: "F", icon: FileText },
      { id: "layered-panel", label: "Multi-document", defaultText: "Documents" },
      { id: "hexagon", label: "Preparation", defaultText: "Setup" },
      { id: "tape", label: "Stored data", defaultText: "Stored data" },
      { id: "stepped-panel", label: "Display / Step", defaultText: "Step" },
      { id: "circle", label: "Connector node", defaultText: "A" },
    ],
  },
  {
    label: "Drawings",
    tools: [
      { id: "annotation", label: "Annotation", defaultText: "Add a note", shortcut: "N", icon: StickyNote },
      { id: "note", label: "Note card", defaultText: "Add a note" },
      { id: "callout", label: "Speech / callout", defaultText: "Say something" },
      { id: "text", label: "Free text", defaultText: "Add a label", icon: Type },
      { id: "wave-panel", label: "Wave panel", defaultText: "Banner" },
      { id: "curved-pentagon", label: "Curved pentagon", defaultText: "Shape" },
      { id: "partial-circle", label: "Partial circle", defaultText: "Arc" },
      { id: "half-circle", label: "Half circle", defaultText: "Half" },
      { id: "folder", label: "Folder", defaultText: "Folder" },
    ],
  },
  {
    label: "Architectural",
    tools: [
      { id: "cloud", label: "Cloud", defaultText: "Cloud", shortcut: "C", icon: CloudIcon },
      { id: "rounded-rectangle", label: "Service", defaultText: "Service" },
      { id: "layered-panel", label: "Cluster / Module", defaultText: "Cluster" },
      { id: "data-store", label: "Data store", defaultText: "Data store", shortcut: "S", icon: HardDrive },
      { id: "database", label: "Database", defaultText: "Database", icon: DatabaseIcon },
      { id: "isometric-box", label: "Server / Node", defaultText: "Server" },
      { id: "person", label: "User / Actor", defaultText: "User" },
      { id: "hexagon", label: "Gateway", defaultText: "Gateway" },
      { id: "stepped-panel", label: "Zone / Tier", defaultText: "Zone" },
    ],
  },
  {
    label: "Planning",
    tools: [
      { id: "rectangle", label: "Task", defaultText: "Task", icon: Square },
      { id: "diamond", label: "Milestone", defaultText: "Milestone", icon: Diamond },
      { id: "document", label: "Brief", defaultText: "Project brief", icon: FileText },
      { id: "chevron", label: "Phase / Stage", defaultText: "Phase" },
      { id: "note", label: "Action note", defaultText: "Action item" },
      { id: "pill", label: "Goal / Badge", defaultText: "Goal" },
      { id: "table", label: "Matrix / Table", defaultText: "Plan" },
      { id: "person", label: "Owner / Role", defaultText: "Owner" },
      { id: "folder", label: "Workstream", defaultText: "Workstream" },
    ],
  },
  {
    label: "Mind maps",
    tools: [],
  },
  {
    label: "Data & Database",
    tools: [
      { id: "database", label: "Database", defaultText: "Database", shortcut: "B", icon: DatabaseIcon },
      { id: "data-store", label: "Data store", defaultText: "Data store", icon: HardDrive },
      { id: "table", label: "Table / Schema", defaultText: "Table" },
      { id: "split-panel", label: "Split record", defaultText: "Key / Value" },
      { id: "parallelogram", label: "Data I/O", defaultText: "Data flow" },
      { id: "document", label: "Payload / Doc", defaultText: "Document", icon: FileText },
      { id: "tape", label: "Stream / Log", defaultText: "Stream" },
      { id: "layered-panel", label: "Replica / Shard", defaultText: "Replicas" },
    ],
  },
  {
    label: "Arrows",
    tools: [
      { id: "right-arrow", label: "Right arrow", defaultText: "Right" },
      { id: "left-arrow", label: "Left arrow", defaultText: "Left" },
      { id: "up-arrow", label: "Up arrow", defaultText: "Up" },
      { id: "down-arrow", label: "Down arrow", defaultText: "Down" },
      { id: "block-arrow", label: "Block arrow", defaultText: "Block arrow" },
      { id: "chevron-arrow", label: "Chevron arrow", defaultText: "Next" },
      { id: "bidirectional-arrow", label: "Bidirectional arrow", defaultText: "Both ways" },
      { id: "notched-arrow", label: "Notched arrow", defaultText: "Notched arrow" },
      { id: "bent-arrow", label: "Bent arrow", defaultText: "Turn" },
      { id: "turn-arrow", label: "Turn arrow", defaultText: "Turn" },
      { id: "callout-arrow", label: "Callout arrow", defaultText: "Callout" },
      { id: "expand-arrow", label: "Expansion arrows", defaultText: "Expand" },
      { id: "curved-arrow", label: "Curved arrow", defaultText: "Continue" },
      { id: "loop-arrow", label: "Return / loop arrow", defaultText: "Repeat" },
      { id: "return-arrow", label: "Return arrow", defaultText: "Return" },
      { id: "dashed-arrow-shape", label: "Dashed arrow", defaultText: "Dashed" },
      { id: "striped-arrow-shape", label: "Striped arrow", defaultText: "Striped" },
      { id: "direction-marker", label: "Direction marker", defaultText: "Direction" },
    ],
  },
];
const shapeTools = shapeCategories.flatMap(({ label: category, tools }) =>
  tools.map((item) => ({ ...item, key: `${category}:${item.label}` })),
);
const nodeTypeOptions = [...new Map(shapeTools.map((item) => [item.id, item])).values()];
const hierarchyLayoutOptions: {
  id: HierarchyLayout;
  label: string;
  detail: string;
  icon: typeof Square;
}[] = [
  { id: "classic", label: "Classic mind map", detail: "Branches around a central topic", icon: Circle },
  { id: "free-position", label: "Free position", detail: "Start loose and place ideas freely", icon: MousePointer2 },
  { id: "tree", label: "Tree", detail: "Build a top-down hierarchy", icon: CornerDownRight },
  { id: "org-chart", label: "Org chart", detail: "Roles, teams, and reporting lines", icon: Square },
  { id: "timeline", label: "Timeline", detail: "Milestones with child tasks", icon: ArrowRight },
  { id: "left-tree", label: "Left tree", detail: "Grow the hierarchy to the left", icon: ArrowLeftRight },
  { id: "right-tree", label: "Right tree", detail: "Grow the hierarchy to the right", icon: ArrowRight },
  { id: "fishbone", label: "Fishbone", detail: "Trace causes back to an outcome", icon: Spline },
  { id: "left-bracket", label: "Left bracket", detail: "Compact left-facing branches", icon: CornerDownRight },
  { id: "right-bracket", label: "Right bracket", detail: "Compact right-facing branches", icon: ArrowRight },
];
const isHierarchyLayout = (value: string): value is HierarchyLayout =>
  hierarchyLayoutOptions.some(({ id }) => id === value);
const isHierarchyNodeRole = (value: string): value is HierarchyNodeRole =>
  value === "topic" || value === "branch" || value === "detail" || value === "role" ||
  value === "stage" || value === "task" || value === "cause";
const connectorTools: {
  id: ConnectorType;
  label: string;
  detail: string;
  route: ConnectorRoute;
  arrows: ArrowDirection;
  lineStyle: ConnectorLineStyle;
  strokeWidth?: number;
  startDot?: boolean;
  endDot?: boolean;
  shortcut?: string;
  icon: typeof Square;
}[] = [
  { id: "arrow", label: "Arrow", detail: "Straight · arrowhead", route: "straight", arrows: "end", lineStyle: "solid", shortcut: "L", icon: ArrowRight },
  { id: "line", label: "Straight line", detail: "Straight · no arrowhead", route: "straight", arrows: "none", lineStyle: "solid", icon: Minus },
  { id: "elbow", label: "Elbow connector", detail: "Right-angle · arrowhead", route: "elbow", arrows: "end", lineStyle: "solid", icon: CornerDownRight },
  { id: "curved", label: "Curved connector", detail: "Smooth curve · arrowhead", route: "curved", arrows: "end", lineStyle: "solid", icon: Spline },
  { id: "double-arrow", label: "Double arrow", detail: "Straight · both ends", route: "straight", arrows: "both", lineStyle: "solid", icon: ArrowLeftRight },
  { id: "dashed-arrow", label: "Dashed arrow", detail: "Dashed · arrowhead", route: "straight", arrows: "end", lineStyle: "dashed", icon: ArrowRight },
  { id: "dashed-line", label: "Dashed line", detail: "Dashed · no arrowhead", route: "straight", arrows: "none", lineStyle: "dashed", icon: Minus },
  { id: "dotted-line", label: "Dotted line", detail: "Dotted · no arrowhead", route: "straight", arrows: "none", lineStyle: "dotted", icon: Minus },
  { id: "thick-line", label: "Thick line", detail: "Heavy · no arrowhead", route: "straight", arrows: "none", lineStyle: "solid", strokeWidth: 4, icon: Minus },
  { id: "line-endpoints", label: "Line with endpoints", detail: "Solid · round endpoints", route: "straight", arrows: "none", lineStyle: "solid", startDot: true, endDot: true, icon: ArrowLeftRight },
  { id: "curved-double-arrow", label: "Curved bidirectional", detail: "Curved · both arrowheads", route: "curved", arrows: "both", lineStyle: "solid", icon: Spline },
];
const GRID_SIZE = 24;

function snapCoord(value: number, enabled: boolean): number {
  return enabled ? Math.round(value / GRID_SIZE) * GRID_SIZE : value;
}

const PAGE_SIZES: Record<PageSizeId, { label: string; width: number; height: number; rotatable: boolean }> = {
  infinite: { label: "Infinite canvas", width: 0, height: 0, rotatable: false },
  a4: { label: "A4 (210 × 297 mm)", width: 794, height: 1123, rotatable: true },
  a3: { label: "A3 (297 × 420 mm)", width: 1123, height: 1587, rotatable: true },
  a5: { label: "A5 (148 × 210 mm)", width: 559, height: 794, rotatable: true },
  letter: { label: "Letter (8.5 × 11 in)", width: 816, height: 1056, rotatable: true },
  legal: { label: "Legal (8.5 × 14 in)", width: 816, height: 1344, rotatable: true },
  "slide-16-9": { label: "16:9 Slide", width: 1280, height: 720, rotatable: false },
};

function getPageDimensions(pageSize: PageSizeId = "infinite", orientation: PageOrientation = "portrait") {
  const spec = PAGE_SIZES[pageSize] ?? PAGE_SIZES.infinite;
  if (pageSize === "infinite") return null;
  if (spec.rotatable && orientation === "landscape") {
    return { width: spec.height, height: spec.width, label: spec.label };
  }
  return { width: spec.width, height: spec.height, label: spec.label };
}

const selectionTools: { id: "select" | "hand"; label: string; shortcut: string; icon: typeof Square }[] = [
  { id: "select", label: "Select", shortcut: "V", icon: MousePointer2 },
  { id: "hand", label: "Pan canvas", shortcut: "H", icon: Hand },
];
function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadFile(filename: string, content: string, mimeType: string) {
  downloadBlob(filename, new Blob([content], { type: mimeType }));
}

function ShapePalettePreview({ type }: { type: NodeType }) {
  const node: DiagramNode = {
    id: `preview-${type}`,
    type,
    x: 2,
    y: 3,
    width: 26,
    height: 18,
    text: "",
    fill: "#f4f7fb",
    stroke: "#7a8798",
    strokeWidth: 1.5,
    fontSize: 8,
  };
  const path = isCustomShape(type)
    ? customShapePath(node)
    : type === "document"
      ? documentPath(node)
      : type === "annotation"
        ? annotationPath(node)
        : type === "database"
          ? databasePath(node)
          : type === "cloud"
            ? cloudPath(node)
            : type === "diamond"
              ? `M ${node.x + node.width / 2} ${node.y} L ${node.x + node.width} ${node.y + node.height / 2} L ${node.x + node.width / 2} ${node.y + node.height} L ${node.x} ${node.y + node.height / 2} Z`
              : `M ${node.x} ${node.y} H ${node.x + node.width} V ${node.y + node.height} H ${node.x} Z`;
  const detail = isCustomShape(type) ? customShapeDetailPath(node) : undefined;
  return (
    <svg className="shape-palette-preview" viewBox="0 0 30 24" aria-hidden="true">
      {type === "ellipse" ? (
        <ellipse cx={15} cy={12} rx={13} ry={9} fill="#f4f7fb" stroke="#7a8798" strokeWidth="1.5" />
      ) : type === "text" ? (
        <text x="15" y="16" textAnchor="middle" fill="#66758b" fontSize="13" fontWeight="600">T</text>
      ) : (
        <>
          <path
            d={path}
            fill={type === "person" ? "none" : "#f4f7fb"}
            stroke="#7a8798"
            strokeWidth={type === "person" ? 1.4 : 1.5}
            strokeDasharray={type === "dashed-arrow-shape" ? "3 2" : undefined}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {detail && <path d={detail} fill="none" stroke="#7a8798" strokeWidth="1" strokeLinejoin="round" />}
        </>
      )}
    </svg>
  );
}

function ConnectorPalettePreview({
  route,
  arrows,
  lineStyle,
  strokeWidth = 1.6,
  startDot,
  endDot,
}: {
  route: ConnectorRoute;
  arrows: ArrowDirection;
  lineStyle: ConnectorLineStyle;
  strokeWidth?: number;
  startDot?: boolean;
  endDot?: boolean;
}) {
  const path = route === "curved"
    ? "M 3 12 C 8 2, 20 22, 27 12"
    : route === "elbow"
      ? "M 3 18 H 15 V 6 H 27"
      : "M 3 12 H 27";
  const dasharray = lineStyle === "dashed" ? "4 2.5" : lineStyle === "dotted" ? "1 3" : undefined;
  return (
    <svg className="connector-palette-preview" viewBox="0 0 30 24" aria-hidden="true">
      <path d={path} fill="none" stroke="#718095" strokeWidth={strokeWidth} strokeDasharray={dasharray} strokeLinecap="round" strokeLinejoin="round" />
      {arrows === "both" && (
        <path
          d={route === "elbow" ? "M 6 15 L 2 18 L 6 21 Z" : "M 6 9 L 2 12 L 6 15 Z"}
          fill="#718095"
        />
      )}
      {arrows !== "none" && (
        <path
          d={route === "elbow" ? "M 24 3 L 28 6 L 24 9 Z" : "M 24 9 L 28 12 L 24 15 Z"}
          fill="#718095"
        />
      )}
      {startDot && <circle cx="3" cy="12" r="2" fill="#fff" stroke="#718095" strokeWidth="1.4" />}
      {endDot && <circle cx="27" cy="12" r="2" fill="#fff" stroke="#718095" strokeWidth="1.4" />}
    </svg>
  );
}

function isDiagram(value: unknown): value is Diagram {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Diagram>;
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.nodes) &&
    Array.isArray(candidate.edges) &&
    (candidate.theme === undefined || isDiagramTheme(candidate.theme)) &&
    (candidate.groups === undefined ||
      (Array.isArray(candidate.groups) &&
        candidate.groups.every((group) =>
          group &&
          typeof group.id === "string" &&
          Array.isArray(group.nodeIds) &&
          group.nodeIds.every((id) => typeof id === "string") &&
          Array.isArray(group.edgeIds) &&
          group.edgeIds.every((id) => typeof id === "string") &&
          group.nodeIds.length + group.edgeIds.length >= 2))) &&
    candidate.nodes.every(
      (node) =>
        node &&
        typeof node.id === "string" &&
        typeof node.type === "string" &&
        isNodeType(node.type) &&
        [node.x, node.y, node.width, node.height, node.fontSize, node.strokeWidth].every(Number.isFinite) &&
        node.strokeWidth >= 0.5 &&
        (node.strokeEnabled === undefined || typeof node.strokeEnabled === "boolean") &&
        typeof node.text === "string" &&
        (node.cellTexts === undefined ||
          (Array.isArray(node.cellTexts) &&
            node.cellTexts.length <= 6 &&
            node.cellTexts.every((text) => typeof text === "string"))) &&
        typeof node.fill === "string" &&
        typeof node.stroke === "string" &&
        (node.fontFamily === undefined || isFontChoice(node.fontFamily)) &&
        (node.hierarchyLayout === undefined || isHierarchyLayout(node.hierarchyLayout)) &&
        (node.hierarchyRole === undefined || isHierarchyNodeRole(node.hierarchyRole)) &&
        (node.fontWeight === undefined || node.fontWeight === "normal" || node.fontWeight === "bold") &&
        (node.fontStyle === undefined || node.fontStyle === "normal" || node.fontStyle === "italic") &&
        (node.textDecoration === undefined || node.textDecoration === "none" || node.textDecoration === "underline") &&
        (node.textColor === undefined || typeof node.textColor === "string") &&
        (node.type !== "icon" ||
          (typeof node.iconSvg === "string" &&
            typeof node.iconPack === "string" &&
            typeof node.iconLicense === "string" &&
            typeof node.iconAttribution === "string" &&
            typeof node.iconSource === "string" &&
            (node.iconLicenseSource === undefined || typeof node.iconLicenseSource === "string") &&
            (node.iconAuthorUrl === undefined || typeof node.iconAuthorUrl === "string"))),
    ) &&
    candidate.edges.every(
      (edge) =>
        edge &&
        typeof edge.id === "string" &&
        edge.type === "connector" &&
        [edge.start?.x, edge.start?.y, edge.end?.x, edge.end?.y, edge.strokeWidth].every(Number.isFinite) &&
        edge.strokeWidth >= 0.5 &&
        typeof edge.stroke === "string" &&
        (edge.route === undefined || isConnectorRoute(edge.route)) &&
        (edge.lineStyle === undefined || isConnectorLineStyle(edge.lineStyle)) &&
        (edge.startArrow === undefined || typeof edge.startArrow === "boolean") &&
        (edge.endArrow === undefined || typeof edge.endArrow === "boolean") &&
        (edge.startDot === undefined || typeof edge.startDot === "boolean") &&
        (edge.endDot === undefined || typeof edge.endDot === "boolean") &&
        (edge.waypoints === undefined ||
          (Array.isArray(edge.waypoints) &&
            edge.waypoints.every((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y)))) &&
        (edge.startAttachment === undefined ||
          (typeof edge.startAttachment === "object" &&
            edge.startAttachment !== null &&
            typeof edge.startAttachment.nodeId === "string" &&
            (edge.startAttachment.pointId === undefined || isConnectionPointId(edge.startAttachment.pointId)))) &&
        (edge.endAttachment === undefined ||
          (typeof edge.endAttachment === "object" &&
            edge.endAttachment !== null &&
            typeof edge.endAttachment.nodeId === "string" &&
            (edge.endAttachment.pointId === undefined || isConnectionPointId(edge.endAttachment.pointId)))),
    )
  );
}

function normalizeDiagram(diagram: Diagram): Diagram {
  const nodeIds = new Set(diagram.nodes.map((node) => node.id));
  const edgeIds = new Set(diagram.edges.map((edge) => edge.id));
  return {
    ...diagram,
    groups: diagram.groups?.map((group) => ({
      ...group,
      nodeIds: [...new Set(group.nodeIds.filter((id) => nodeIds.has(id)))],
      edgeIds: [...new Set(group.edgeIds.filter((id) => edgeIds.has(id)))],
    })).filter((group) => group.nodeIds.length + group.edgeIds.length >= 2),
    nodes: diagram.nodes.map((node) => ({
      ...node,
      fontFamily: node.fontFamily ?? "Inter",
      fontWeight: node.fontWeight ?? "normal",
      fontStyle: node.fontStyle ?? "normal",
      textDecoration: node.textDecoration ?? "none",
      textColor: node.textColor ?? "#283445",
    })),
    edges: diagram.edges.map((edge) => ({
      ...edge,
      route: edge.route ?? "straight",
      lineStyle: edge.lineStyle ?? "solid",
      startArrow: edge.startArrow ?? false,
      endArrow: edge.endArrow ?? true,
    })),
  };
}

function App() {
  const [diagram, setDiagram] = useState<Diagram>(() => cloneDiagram(initialDiagram));
  const [pages, setPages] = useState<DiagramPage[]>(() => [
    {
      id: "page-1",
      name: "Page 1",
      nodes: cloneDiagram(initialDiagram).nodes,
      edges: cloneDiagram(initialDiagram).edges,
      groups: cloneDiagram(initialDiagram).groups,
      theme: initialDiagram.theme,
    },
  ]);
  const [activePageId, setActivePageId] = useState("page-1");
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [editingPageName, setEditingPageName] = useState("");
  const pageHistoryRef = useRef<Record<string, { undo: Diagram[]; redo: Diagram[] }>>({});
  const [tool, setTool] = useState<Tool>("select");
  const [nextShapeText, setNextShapeText] = useState("");
  const [activeShapeTool, setActiveShapeTool] = useState("General shapes:Rectangle");
  const [toolRailWidth, setToolRailWidth] = useState(196);
  const [toolRailCollapsed, setToolRailCollapsed] = useState(false);
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});
  const categoryIcons: Record<string, typeof Shapes> = {
    "General shapes": Shapes,
    Flowchart: Workflow,
    Drawings: PenTool,
    Architectural: Layers,
    Planning: CalendarRange,
    "Mind maps": Network,
    "Data & Database": DatabaseIcon,
    Arrows: MoveRight,
    Connectors: Spline,
  };
  const [shapeTooltip, setShapeTooltip] = useState<{
    key: string;
    text: string;
    left: number;
    top: number;
  } | null>(null);
  const [connectorType, setConnectorType] = useState<ConnectorType>("arrow");
  const [selection, setSelection] = useState<Selection>(null);
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);
  const [smartGuides, setSmartGuides] = useState<{ x?: number; y?: number }>({});
  const [zoom, setZoom] = useState(0.9);
  const [center, setCenter] = useState<Point>({ x: 704, y: 346 });
  const [viewport, setViewport] = useState({ width: 1200, height: 760 });
  const [saved, setSaved] = useState(false);
  const [diagramFilename, setDiagramFilename] = useState("Untitled.json");
  const [notice, setNotice] = useState("");
  const [catalogMode, setCatalogMode] = useState<"search" | "import" | null>(null);
  const [importedAssets, setImportedAssets] = useState<IconAsset[]>(() => loadImportedAssets(window.localStorage).assets);
  const [customIcons, setCustomIcons] = useState<CustomIconAsset[]>(() => loadCustomIcons(window.localStorage));
  const importedPackGroups = useMemo(() => groupAssetsByPack(importedAssets), [importedAssets]);
  const customCategoryGroups = useMemo(() => groupCustomIconsByCategory(customIcons), [customIcons]);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveNameDraft, setSaveNameDraft] = useState("my-diagram");

  useEffect(() => {
    function handleShortcutHelp(event: KeyboardEvent) {
      const target = event.target;
      const isEditable = target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if (event.key === "Escape" && (shortcutsOpen || saveDialogOpen)) {
        setShortcutsOpen(false);
        setSaveDialogOpen(false);
        return;
      }
      if (!isEditable && event.key === "?") {
        event.preventDefault();
        setShortcutsOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", handleShortcutHelp);
    return () => window.removeEventListener("keydown", handleShortcutHelp);
  }, [shortcutsOpen, saveDialogOpen]);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!exportMenuRef.current?.contains(event.target as Node)) setExportMenuOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setExportMenuOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [exportMenuOpen]);
  const svgRef = useRef<SVGSVGElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const clipboardRef = useRef<CanvasClipboard | null>(null);
  const pasteCountRef = useRef(0);
  const interactionRef = useRef<Interaction | null>(null);
  const undoRef = useRef<Diagram[]>([]);
  const redoRef = useRef<Diagram[]>([]);

  const selectedNode = selection?.kind === "node" ? diagram.nodes.find((node) => node.id === selection.id) : undefined;
  const selectedEdge = selection?.kind === "edge" ? diagram.edges.find((edge) => edge.id === selection.id) : undefined;
  const selectedIds = selectedItemIds(selection);
  const selectedNodes = diagram.nodes.filter((node) => selectedIds.nodeIds.includes(node.id));
  const selectedEdges = diagram.edges.filter((edge) => selectedIds.edgeIds.includes(edge.id));
  const multiSelectionCount = selectedNodes.length + selectedEdges.length;
  const selectedNodeHasHierarchyParent = Boolean(selectedNode && diagram.edges.some((edge) =>
    edge.endAttachment?.nodeId === selectedNode.id && edge.startAttachment?.nodeId,
  ));
  const bounds = useMemo(() => {
    const width = viewport.width / zoom;
    const height = viewport.height / zoom;
    return { x: center.x - width / 2, y: center.y - height / 2, width, height };
  }, [center, viewport, zoom]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => {
      setViewport({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 2600);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  function pushHistory(snapshot: Diagram) {
    undoRef.current = pushUndoSnapshot(undoRef.current, snapshot);
    redoRef.current = [];
  }

  function editDiagram(update: (current: Diagram) => Diagram) {
    pushHistory(diagram);
    setDiagram(update(diagram));
    setSaved(false);
  }

  function pointerWorld(event: ReactPointerEvent<SVGSVGElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: bounds.x + ((event.clientX - rect.left) / rect.width) * bounds.width,
      y: bounds.y + ((event.clientY - rect.top) / rect.height) * bounds.height,
    };
  }

  function handlePointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0 && event.button !== 1) return;
    event.currentTarget.focus({ preventScroll: true });
    event.preventDefault();
    const point = pointerWorld(event);
    const target = event.target instanceof Element ? event.target.closest<SVGElement>("[data-id]") : null;
    const edgeEndHandle = event.target instanceof Element
      ? event.target.closest<SVGElement>("[data-edge-end]")
      : null;
    const waypointHandle = event.target instanceof Element
      ? event.target.closest<SVGElement>("[data-waypoint-index]")
      : null;
    const waypointInsertHandle = event.target instanceof Element
      ? event.target.closest<SVGElement>("[data-waypoint-insert-index]")
      : null;
    const connectionHandle = event.target instanceof Element
      ? event.target.closest<SVGElement>("[data-connection-point]")
      : null;
    const resizeHandle = event.target instanceof Element
      ? event.target.closest<SVGElement>("[data-node-resize]")
      : null;
    const connectionPointId = isConnectionPointId(connectionHandle?.dataset.connectionPoint)
      ? connectionHandle.dataset.connectionPoint
      : undefined;
    const id = target?.dataset.id;
    const targetNode = id ? diagram.nodes.find((item) => item.id === id) : undefined;
    const edge = id ? diagram.edges.find((item) => item.id === id) : undefined;
    event.currentTarget.setPointerCapture(event.pointerId);

    if (tool === "hand" || event.button === 1) {
      interactionRef.current = { kind: "pan", pointer: { x: event.clientX, y: event.clientY }, center };
      return;
    }
    if (tool === "select") {
      if (
        (event.ctrlKey || event.metaKey || event.shiftKey) &&
        !edgeEndHandle &&
        !waypointHandle &&
        !waypointInsertHandle &&
        !resizeHandle &&
        (targetNode || edge)
      ) {
        const selectedKind = targetNode ? "node" : "edge";
        const selectedId = targetNode?.id ?? edge?.id;
        if (selectedId) {
          setSelection((current) => selectionForItemClick(current, selectedKind, selectedId, event));
        }
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
        return;
      }
      const insertIndex = Number(waypointInsertHandle?.dataset.waypointInsertIndex);
      if (edge && Number.isInteger(insertIndex) && insertIndex >= 0) {
        const currentGeometry = resolveConnectorGeometry(diagram.nodes, edge);
        const baseWaypoints = connectorWaypointHandles(
          currentGeometry.start,
          currentGeometry.end,
          currentGeometry.route,
          edge.waypoints ?? currentGeometry.waypoints,
        );
        const nextWaypoints = [
          ...baseWaypoints.slice(0, insertIndex),
          point,
          ...baseWaypoints.slice(insertIndex),
        ];
        const original = cloneDiagram(diagram);
        setSelection({ kind: "edge", id: edge.id });
        setDiagram((current) => ({
          ...current,
          edges: current.edges.map((item) =>
            item.id === edge.id ? { ...item, waypoints: nextWaypoints } : item,
          ),
        }));
        interactionRef.current = {
          kind: "move-edge-waypoint",
          id: edge.id,
          index: insertIndex,
          origin: point,
          original,
        };
        return;
      }
      const waypointIndex = Number(waypointHandle?.dataset.waypointIndex);
      if (edge && Number.isInteger(waypointIndex) && waypointIndex >= 0) {
        setSelection({ kind: "edge", id: edge.id });
        interactionRef.current = {
          kind: "move-edge-waypoint",
          id: edge.id,
          index: waypointIndex,
          origin: point,
          original: cloneDiagram(diagram),
        };
      } else if (edge && edgeEndHandle?.dataset.edgeEnd === "start") {
        setSelection({ kind: "edge", id: edge.id });
        interactionRef.current = {
          kind: "move-edge-end",
          id: edge.id,
          handle: "start",
          origin: point,
          edge,
          original: cloneDiagram(diagram),
        };
      } else if (edge && edgeEndHandle?.dataset.edgeEnd === "end") {
        setSelection({ kind: "edge", id: edge.id });
        interactionRef.current = {
          kind: "move-edge-end",
          id: edge.id,
          handle: "end",
          origin: point,
          edge,
          original: cloneDiagram(diagram),
        };
      } else if (targetNode) {
        const dragSelection = selectionForItemDrag(diagram, selection, "node", targetNode.id);
        setSelection(dragSelection);
        if (dragSelection?.kind === "multiple") {
          interactionRef.current = {
            kind: "move-selection",
            origin: point,
            selection: dragSelection,
            original: cloneDiagram(diagram),
          };
        } else if (isNodeResizeHandle(resizeHandle?.dataset.nodeResize)) {
          setSelection({ kind: "node", id: targetNode.id });
          interactionRef.current = {
            kind: "resize-node",
            id: targetNode.id,
            handle: resizeHandle.dataset.nodeResize,
            origin: point,
            node: targetNode,
            original: cloneDiagram(diagram),
          };
        } else {
          interactionRef.current = {
            kind: "move-node",
            id: targetNode.id,
            origin: point,
            node: targetNode,
            original: cloneDiagram(diagram),
          };
        }
      } else if (edge) {
        const dragSelection = selectionForItemDrag(diagram, selection, "edge", edge.id);
        setSelection(dragSelection);
        if (dragSelection?.kind === "multiple") {
          interactionRef.current = {
            kind: "move-selection",
            origin: point,
            selection: dragSelection,
            original: cloneDiagram(diagram),
          };
        } else {
          setSelection({ kind: "edge", id: edge.id });
          const resolved = resolveConnectorGeometry(diagram.nodes, edge);
          const route = resolved.route;
          interactionRef.current = {
            kind: "move-edge",
            id: edge.id,
            origin: point,
            edge: {
              ...edge,
              start: resolved.start,
              end: resolved.end,
              route,
              waypoints: resolved.rerouted
                ? resolved.waypoints
                : edge.waypoints ??
                (resolved.waypoints.length > 0
                  ? resolved.waypoints
                  : edge.startAttachment && edge.endAttachment && route !== "straight"
                  ? connectorWaypointHandles(resolved.start, resolved.end, route)
                  : undefined),
            },
            original: cloneDiagram(diagram),
          };
        }
      } else {
        setSelection(null);
        setMarqueeRect({ x: point.x, y: point.y, width: 0, height: 0 });
        interactionRef.current = { kind: "marquee", origin: point };
      }
      return;
    }

    const original = cloneDiagram(diagram);
    const newId = makeId();
    if (tool === "connector") {
      const preset = connectorTools.find((item) => item.id === connectorType) ?? connectorTools[0];
      const startAttachment = targetNode
        ? { nodeId: targetNode.id, pointId: connectionPointId }
        : undefined;
      const origin = targetNode && connectionPointId
        ? connectionPointById(targetNode, connectionPointId) ?? point
        : point;
      const newEdge: DiagramEdge = {
        id: newId,
        type: "connector",
        start: origin,
        end: origin,
        stroke: "#66758b",
        strokeWidth: preset.strokeWidth ?? 1.5,
        route: preset.route,
        lineStyle: preset.lineStyle,
        startArrow: preset.arrows === "both",
        endArrow: preset.arrows !== "none",
        startDot: preset.startDot,
        endDot: preset.endDot,
        startAttachment,
      };
      const insertedEdge = diagram.theme ? applyEdgeTheme(newEdge, diagram.theme) : newEdge;
      setDiagram({ ...diagram, edges: [...diagram.edges, insertedEdge] });
      setSelection({ kind: "edge", id: newId });
      interactionRef.current = { kind: "draw-edge", id: newId, origin, startAttachment, original };
      return;
    }

    const type = tool;
    const defaultText = shapeTools.find((item) => item.key === activeShapeTool)?.defaultText ?? "Shape";
    const node: DiagramNode = {
      id: newId,
      type,
      x: snapCoord(point.x, Boolean(diagram.snapToGrid)),
      y: snapCoord(point.y, Boolean(diagram.snapToGrid)),
      width: type === "text" ? 180 : type === "square" || type === "circle" ? 96 : 160,
      height: type === "text" ? 52 : type === "square" || type === "circle" ? 96 : 96,
      text: nextShapeText || defaultText,
      fill: type === "diamond" || type === "triangle" ? "#fff5e7"
        : type === "ellipse" || type === "cloud" || type === "circle" ? "#eaf3ff"
          : type === "database" ? "#edf7f3"
            : type === "annotation" ? "#fff8df"
              : "#ffffff",
      stroke: type === "diamond" ? "#d99b42" : type === "ellipse" || type === "cloud" ? "#4b82cf" : "#77849a",
      strokeWidth: 1.5,
      fontSize: 16,
      fontFamily: "Inter",
      fontWeight: "normal",
      fontStyle: "normal",
      textColor: "#283445",
    };
    const insertedNode = diagram.theme ? applyNodeTheme(node, diagram.theme) : node;
    setDiagram({ ...diagram, nodes: [...diagram.nodes, insertedNode] });
    setSelection({ kind: "node", id: newId });
    interactionRef.current = { kind: "draw-node", id: newId, type, origin: point, original };
  }

  function handlePointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const interaction = interactionRef.current;
    if (!interaction) return;
    if (interaction.kind === "pan") {
      setCenter({
        x: interaction.center.x - (event.clientX - interaction.pointer.x) / zoom,
        y: interaction.center.y - (event.clientY - interaction.pointer.y) / zoom,
      });
      return;
    }
    if (interaction.kind === "marquee") {
      const point = pointerWorld(event);
      setMarqueeRect(normalizeMarqueeRect(interaction.origin, point));
      return;
    }

    const point = pointerWorld(event);
    const dx = point.x - interaction.origin.x;
    const dy = point.y - interaction.origin.y;
    const snap = Boolean(diagram.snapToGrid);
    if (interaction.kind === "draw-node") {
      if (Math.hypot(dx, dy) < 8) return;
      const x = snapCoord(Math.min(point.x, interaction.origin.x), snap);
      const y = snapCoord(Math.min(point.y, interaction.origin.y), snap);
      const width = Math.max(24, snap ? Math.round(Math.abs(dx) / GRID_SIZE) * GRID_SIZE : Math.abs(dx));
      const height = Math.max(24, snap ? Math.round(Math.abs(dy) / GRID_SIZE) * GRID_SIZE : Math.abs(dy));
      setDiagram((current) => ({
        ...current,
        nodes: current.nodes.map((node) =>
          node.id === interaction.id
            ? {
                ...node,
                x: interaction.type === "text" ? snapCoord(interaction.origin.x, snap) : x,
                y: interaction.type === "text" ? snapCoord(interaction.origin.y, snap) : y,
                width: interaction.type === "text" ? Math.max(120, width) : width,
                height: interaction.type === "text" ? 52 : height,
              }
            : node,
        ),
      }));
    } else if (interaction.kind === "draw-edge") {
      setDiagram((current) => ({
        ...current,
        edges: current.edges.map((edge) =>
          edge.id === interaction.id
            ? attachEdgeEndpoint(current.nodes, edge, "end", point, 10 / zoom)
            : edge,
        ),
      }));
    } else if (interaction.kind === "move-selection") {
      if (Math.hypot(dx, dy) < 2) return;
      const snappedDx = snapCoord(dx, snap);
      const snappedDy = snapCoord(dy, snap);
      setDiagram(() => translateSelection(interaction.original, interaction.selection, snappedDx, snappedDy));
    } else if (interaction.kind === "move-node") {
      if (Math.hypot(dx, dy) < 2) return;
      let nextX = snapCoord(interaction.node.x + dx, snap);
      let nextY = snapCoord(interaction.node.y + dy, snap);
      const guideThreshold = 6 / zoom;
      let guideX: number | undefined;
      let guideY: number | undefined;
      const w = interaction.node.width;
      const h = interaction.node.height;
      for (const other of diagram.nodes) {
        if (other.id === interaction.id) continue;
        if (guideX === undefined) {
          const xCandidates: [number, number][] = [
            [other.x, nextX],
            [other.x + other.width / 2, nextX + w / 2],
            [other.x + other.width, nextX + w],
          ];
          for (const [target, current] of xCandidates) {
            if (Math.abs(target - current) <= guideThreshold) {
              nextX += target - current;
              guideX = target;
              break;
            }
          }
        }
        if (guideY === undefined) {
          const yCandidates: [number, number][] = [
            [other.y, nextY],
            [other.y + other.height / 2, nextY + h / 2],
            [other.y + other.height, nextY + h],
          ];
          for (const [target, current] of yCandidates) {
            if (Math.abs(target - current) <= guideThreshold) {
              nextY += target - current;
              guideY = target;
              break;
            }
          }
        }
        if (guideX !== undefined && guideY !== undefined) break;
      }
      setSmartGuides({ x: guideX, y: guideY });
      setDiagram((current) => ({
        ...current,
        edges: clearAttachmentPointHints(current.edges, interaction.id),
        nodes: current.nodes.map((node) =>
          node.id === interaction.id
            ? { ...node, x: nextX, y: nextY }
            : node,
        ),
      }));
    } else if (interaction.kind === "resize-node") {
      if (Math.hypot(dx, dy) < 2) return;
      const left = interaction.handle.includes("w");
      const right = interaction.handle.includes("e");
      const top = interaction.handle.includes("n");
      const bottom = interaction.handle.includes("s");
      const guideThreshold = 6 / zoom;
      let guideX: number | undefined;
      let guideY: number | undefined;
      let rx = left
        ? snapCoord(interaction.node.x + dx, snap)
        : right
          ? snapCoord(interaction.node.x + interaction.node.width + dx, snap)
          : interaction.node.x + interaction.node.width / 2;
      let ry = top
        ? snapCoord(interaction.node.y + dy, snap)
        : bottom
          ? snapCoord(interaction.node.y + interaction.node.height + dy, snap)
          : interaction.node.y + interaction.node.height / 2;
      for (const other of diagram.nodes) {
        if (other.id === interaction.id) continue;
        if ((left || right) && guideX === undefined) {
          for (const target of [other.x, other.x + other.width / 2, other.x + other.width]) {
            if (Math.abs(target - rx) <= guideThreshold) {
              rx = target;
              guideX = target;
              break;
            }
          }
        }
        if ((top || bottom) && guideY === undefined) {
          for (const target of [other.y, other.y + other.height / 2, other.y + other.height]) {
            if (Math.abs(target - ry) <= guideThreshold) {
              ry = target;
              guideY = target;
              break;
            }
          }
        }
        if ((!(left || right) || guideX !== undefined) && (!(top || bottom) || guideY !== undefined)) break;
      }
      setSmartGuides({ x: guideX, y: guideY });
      const resizePoint = { x: rx, y: ry };
      const resized = resizeNode(interaction.node, interaction.handle, resizePoint, event.shiftKey);
      setDiagram((current) => ({
        ...current,
        edges: clearAttachmentPointHints(current.edges, interaction.id),
        nodes: current.nodes.map((node) => node.id === interaction.id ? resized : node),
      }));
    } else if (interaction.kind === "move-edge") {
      if (Math.hypot(dx, dy) < 2) return;
      if (
        interaction.edge.startAttachment &&
        interaction.edge.endAttachment &&
        !interaction.edge.waypoints?.length
      ) return;
      setDiagram((current) => ({
        ...current,
        edges: current.edges.map((edge) =>
          edge.id === interaction.id
            ? moveConnectorBody(edge, interaction.edge, dx, dy)
            : edge,
        ),
      }));
    } else if (interaction.kind === "move-edge-waypoint") {
      if (Math.hypot(dx, dy) < 2) return;
      setDiagram((current) => ({
        ...current,
        edges: current.edges.map((edge) => {
          if (edge.id !== interaction.id) return edge;
          const geom = resolveConnectorGeometry(current.nodes, edge);
          const allPts = [geom.start, ...(edge.waypoints ?? geom.waypoints), geom.end];
          let snapX = point.x;
          let snapY = point.y;
          const threshold = 8 / zoom;
          for (let i = 0; i < allPts.length; i += 1) {
            if (i === interaction.index + 1) continue;
            if (Math.abs(allPts[i].x - snapX) <= threshold) snapX = allPts[i].x;
            if (Math.abs(allPts[i].y - snapY) <= threshold) snapY = allPts[i].y;
          }
          return updateConnectorWaypoint(current.nodes, edge, interaction.index, { x: snapX, y: snapY });
        }),
      }));
    } else if (interaction.kind === "move-edge-end") {
      if (Math.hypot(dx, dy) < 2) return;
      setDiagram((current) => ({
        ...current,
        edges: current.edges.map((edge) =>
          edge.id === interaction.id
            ? attachEdgeEndpoint(current.nodes, { ...edge, waypoints: undefined }, interaction.handle, point, 10 / zoom)
            : edge,
        ),
      }));
    }
  }

  function handlePointerUp(event: ReactPointerEvent<SVGSVGElement>) {
    const interaction = interactionRef.current;
    if (!interaction) return;
    setSmartGuides({});
    if (interaction.kind === "marquee") {
      const releasePoint = pointerWorld(event);
      const rect = normalizeMarqueeRect(interaction.origin, releasePoint);
      if (rect.width >= 3 || rect.height >= 3) {
        setSelection(selectItemsInMarquee(diagram, rect));
      } else {
        setSelection(null);
      }
      setMarqueeRect(null);
      interactionRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      return;
    }
    if (interaction.kind === "draw-edge") {
      const releasePoint = pointerWorld(event);
      const clickedWithoutDragging =
        Math.hypot(releasePoint.x - interaction.origin.x, releasePoint.y - interaction.origin.y) < 8;
      setDiagram((current) => ({
        ...current,
        edges: current.edges.map((edge) => {
          if (edge.id !== interaction.id) return edge;
          if (clickedWithoutDragging) {
            return {
              ...edge,
              end: { x: interaction.origin.x + 140, y: interaction.origin.y },
              endAttachment: undefined,
            };
          }
          return attachEdgeEndpoint(current.nodes, edge, "end", releasePoint, 10 / zoom);
        }),
      }));
    } else if (interaction.kind === "move-edge-end") {
      const releasePoint = pointerWorld(event);
      setDiagram((current) => ({
        ...current,
        edges: current.edges.map((edge) =>
          edge.id === interaction.id
            ? attachEdgeEndpoint(current.nodes, { ...edge, waypoints: undefined }, interaction.handle, releasePoint, 10 / zoom)
            : edge,
        ),
      }));
    } else if (interaction.kind === "move-edge-waypoint") {
      const releasePoint = pointerWorld(event);
      if (Math.hypot(releasePoint.x - interaction.origin.x, releasePoint.y - interaction.origin.y) > 0) {
        setDiagram((current) => ({
            ...current,
            edges: current.edges.map((edge) =>
              edge.id === interaction.id
                ? updateConnectorWaypoint(current.nodes, edge, interaction.index, releasePoint)
                : edge,
            ),
        }));
      }
    }
    const changed =
      interaction.kind === "draw-node" ||
      interaction.kind === "draw-edge" ||
      (interaction.kind === "move-node" &&
        Math.hypot(pointerWorld(event).x - interaction.origin.x, pointerWorld(event).y - interaction.origin.y) >= 2) ||
      (interaction.kind === "move-selection" &&
        Math.hypot(pointerWorld(event).x - interaction.origin.x, pointerWorld(event).y - interaction.origin.y) >= 2) ||
      (interaction.kind === "resize-node" &&
        Math.hypot(pointerWorld(event).x - interaction.origin.x, pointerWorld(event).y - interaction.origin.y) >= 2) ||
      (interaction.kind === "move-edge-end" &&
        Math.hypot(pointerWorld(event).x - interaction.origin.x, pointerWorld(event).y - interaction.origin.y) > 0) ||
      (interaction.kind === "move-edge-waypoint" &&
        Math.hypot(pointerWorld(event).x - interaction.origin.x, pointerWorld(event).y - interaction.origin.y) > 0) ||
      (interaction.kind === "move-edge" &&
        (!interaction.edge.startAttachment ||
          !interaction.edge.endAttachment ||
          Boolean(interaction.edge.waypoints?.length)) &&
        Math.hypot(pointerWorld(event).x - interaction.origin.x, pointerWorld(event).y - interaction.origin.y) >= 2);
    if (changed) {
      undoRef.current = pushUndoSnapshot(undoRef.current, interaction.original);
      redoRef.current = [];
      setSaved(false);
    }
    if (interaction.kind === "draw-node" || interaction.kind === "draw-edge") {
      setTool("select");
      if (interaction.kind === "draw-node") setNextShapeText("");
    }
    interactionRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function undo() {
    const previous = popUndoSnapshot(undoRef.current);
    if (!previous) return;
    undoRef.current = previous.remaining;
    redoRef.current = pushUndoSnapshot(redoRef.current, diagram);
    setDiagram(previous.snapshot);
    setSaved(false);
  }

  function redo() {
    const next = popUndoSnapshot(redoRef.current);
    if (!next) return;
    redoRef.current = next.remaining;
    undoRef.current = pushUndoSnapshot(undoRef.current, diagram);
    setDiagram(next.snapshot);
    setSaved(false);
  }

  function deleteSelection() {
    if (!selection) return;
    const ids = selectedItemIds(selection);
    const selectedNodeIds = new Set(ids.nodeIds);
    const selectedEdgeIds = new Set(ids.edgeIds);
    editDiagram((current) => ({
      ...current,
      nodes: current.nodes.filter((node) => !selectedNodeIds.has(node.id)),
      edges: current.edges.filter((edge) => !selectedEdgeIds.has(edge.id)),
      groups: current.groups?.map((group) => ({
        ...group,
        nodeIds: group.nodeIds.filter((id) => !selectedNodeIds.has(id)),
        edgeIds: group.edgeIds.filter((id) => !selectedEdgeIds.has(id)),
      })).filter((group) => group.nodeIds.length + group.edgeIds.length >= 2),
    }));
    setSelection(null);
  }

  function groupCurrentSelection() {
    const change = groupSelection(diagram, selection, makeId);
    if (!change) {
      setNotice("Select at least two ungrouped items to create a group.");
      return;
    }
    editDiagram(() => change.diagram);
    setSelection(change.selection);
    setNotice("Items grouped.");
  }

  function ungroupCurrentSelection() {
    const change = ungroupSelection(diagram, selection);
    if (!change) {
      setNotice("The selection is not part of a group.");
      return;
    }
    editDiagram(() => change.diagram);
    setSelection(change.selection);
    setNotice("Group dissolved.");
  }

  function updateSelectedNode(patch: Partial<DiagramNode>) {
    if (!selectedNode) return;
    editDiagram((current) => ({
      ...current,
      edges: ["x", "y", "width", "height"].some((key) => key in patch)
        ? clearAttachmentPointHints(current.edges, selectedNode.id)
        : current.edges,
      nodes: current.nodes.map((node) => (node.id === selectedNode.id ? { ...node, ...patch } : node)),
    }));
  }

  function alignSelectedNodes(action: AlignmentAction) {
    if (selectedNodes.length < 2) return;
    const nodeIdSet = new Set(selectedNodes.map((node) => node.id));
    editDiagram((current) => {
      const { nodes, movedIds } = alignOrDistributeNodes(current.nodes, nodeIdSet, action);
      if (movedIds.length === 0) return current;
      return {
        ...current,
        nodes,
        edges: movedIds.reduce((edges, id) => clearAttachmentPointHints(edges, id), current.edges),
      };
    });
  }

  function applyPageTheme(themeId: DiagramThemeId) {
    editDiagram((current) => applyDiagramTheme(current, themeId));
    setNotice(`${getDiagramTheme(themeId).label} theme applied to the page.`);
  }

  function updateSelectedEdge(patch: Partial<DiagramEdge>) {
    if (!selectedEdge) return;
    editDiagram((current) => ({
      ...current,
      edges: current.edges.map((edge) => (edge.id === selectedEdge.id ? { ...edge, ...patch } : edge)),
    }));
  }

  function updateSelectionProperties(patch: BatchSelectionPatch) {
    const currentSelection = selection;
    if (currentSelection?.kind !== "multiple") return;
    editDiagram((current) => applySelectionPropertyPatch(current, currentSelection, patch));
  }

  function insertHierarchyTemplate(layout: HierarchyLayout) {
    const existingBottom = diagram.nodes.length
      ? Math.max(center.y, ...diagram.nodes.map((node) => node.y + node.height))
      : center.y;
    const templateCenter = { x: center.x, y: Math.max(center.y + 600, existingBottom + 520) };
    const template = createHierarchyTemplate(layout, makeId, templateCenter);
    const templateDiagram = diagram.theme
      ? applyDiagramTheme(template.diagram, diagram.theme)
      : template.diagram;
    const nodeLeft = Math.min(...template.diagram.nodes.map((node) => node.x));
    const nodeTop = Math.min(...template.diagram.nodes.map((node) => node.y));
    const nodeRight = Math.max(...template.diagram.nodes.map((node) => node.x + node.width));
    const nodeBottom = Math.max(...template.diagram.nodes.map((node) => node.y + node.height));
    const templateWidth = nodeRight - nodeLeft;
    const templateHeight = nodeBottom - nodeTop;
    const fitZoom = Math.min(
      0.9,
      (viewport.width - 72) / (templateWidth + 120),
      (viewport.height - 72) / (templateHeight + 120),
    );
    editDiagram((current) => ({
      ...current,
      nodes: [...current.nodes, ...templateDiagram.nodes],
      edges: [...current.edges, ...templateDiagram.edges],
    }));
    setCenter({ x: nodeLeft + templateWidth / 2, y: nodeTop + templateHeight / 2 });
    setZoom((current) => Math.max(0.45, Math.min(current, fitZoom)));
    setSelection({ kind: "node", id: template.rootId });
    setTool("select");
    const label = hierarchyLayoutOptions.find((option) => option.id === layout)?.label ?? "Hierarchy";
    setNotice(`${label} template added.`);
  }

  function growSelectedHierarchy(kind: "child" | "peer") {
    if (!selectedNode) return;
    const result = kind === "child"
      ? addHierarchyChild(diagram, selectedNode.id, makeId)
      : addHierarchyPeer(diagram, selectedNode.id, makeId);
    if (!result) {
      setNotice(kind === "peer" ? "A root node has no peer at its level." : "This shape is not part of a hierarchy template.");
      return;
    }
    editDiagram(() => applyThemeToNewDiagramElements(diagram, result.diagram));
    setSelection({ kind: "node", id: result.nodeId });
    setNotice(`${kind === "child" ? "Child" : "Peer"} added and connected.`);
  }

  function duplicateSelection() {
    if (!selection || selection.kind === "multiple") return;
    if (selection.kind === "node" && selectedNode) {
      const copy = { ...selectedNode, id: makeId(), x: selectedNode.x + 28, y: selectedNode.y + 28 };
      editDiagram((current) => ({ ...current, nodes: [...current.nodes, copy] }));
      setSelection({ kind: "node", id: copy.id });
    } else if (selection.kind === "edge" && selectedEdge) {
      const points = resolveConnectorPoints(diagram.nodes, selectedEdge);
      const copy = {
        ...selectedEdge,
        id: makeId(),
        start: { x: points.start.x + 24, y: points.start.y + 24 },
        end: { x: points.end.x + 24, y: points.end.y + 24 },
        startAttachment: undefined,
        endAttachment: undefined,
      };
      editDiagram((current) => ({ ...current, edges: [...current.edges, copy] }));
      setSelection({ kind: "edge", id: copy.id });
    }
  }

  function copySelectionToClipboard() {
    const copied = copyCanvasSelection(diagram, selection);
    if (!copied) return;
    clipboardRef.current = copied;
    pasteCountRef.current = 0;
  }

  function pasteClipboardContents() {
    const clipboard = clipboardRef.current;
    if (!clipboard) return;
    const nextPasteCount = pasteCountRef.current + 1;
    const pasted = pasteCanvasSelection(clipboard, makeId, nextPasteCount * 28);
    editDiagram((current) => ({
      ...current,
      nodes: [...current.nodes, ...pasted.nodes],
      edges: [...current.edges, ...pasted.edges],
      groups: [...(current.groups ?? []), ...pasted.groups],
    }));
    pasteCountRef.current = nextPasteCount;
    setSelection(pasted.selection);
    setTool("select");
  }

  function snapshotCurrentPages(): DiagramPage[] {
    const snap = cloneDiagram(diagram);
    return pages.map((page) =>
      page.id === activePageId
        ? {
            id: page.id,
            name: page.name,
            nodes: snap.nodes,
            edges: snap.edges,
            groups: snap.groups,
            theme: snap.theme,
            pageSize: snap.pageSize,
            pageOrientation: snap.pageOrientation,
            showGrid: snap.showGrid,
            snapToGrid: snap.snapToGrid,
          }
        : page,
    );
  }

  function switchToPage(targetId: string) {
    if (targetId === activePageId) return;
    const updatedPages = snapshotCurrentPages();
    const target = updatedPages.find((page) => page.id === targetId);
    if (!target) return;
    pageHistoryRef.current[activePageId] = { undo: [...undoRef.current], redo: [...redoRef.current] };
    const nextHistory = pageHistoryRef.current[targetId] ?? { undo: [], redo: [] };
    undoRef.current = nextHistory.undo;
    redoRef.current = nextHistory.redo;
    setPages(updatedPages);
    setActivePageId(targetId);
    setDiagram(cloneDiagram({
      version: 1,
      nodes: target.nodes,
      edges: target.edges,
      groups: target.groups,
      theme: target.theme,
      pageSize: target.pageSize,
      pageOrientation: target.pageOrientation,
      showGrid: target.showGrid,
      snapToGrid: target.snapToGrid,
    }));
    setSelection(null);
    setEditingPageId(null);
  }

  function addPage() {
    const updatedPages = snapshotCurrentPages();
    let index = updatedPages.length + 1;
    while (updatedPages.some((page) => page.name === `Page ${index}`)) index += 1;
    const newPage: DiagramPage = {
      id: `page-${makeId()}`,
      name: `Page ${index}`,
      nodes: [],
      edges: [],
      theme: diagram.theme,
    };
    pageHistoryRef.current[activePageId] = { undo: [...undoRef.current], redo: [...redoRef.current] };
    undoRef.current = [];
    redoRef.current = [];
    setPages([...updatedPages, newPage]);
    setActivePageId(newPage.id);
    setDiagram({ version: 1, nodes: [], edges: [], theme: newPage.theme });
    setSelection(null);
    setEditingPageId(null);
    setSaved(false);
    setNotice(`Added ${newPage.name}`);
  }

  function deletePage(targetId: string) {
    if (pages.length <= 1) return;
    const updatedPages = snapshotCurrentPages();
    const idx = updatedPages.findIndex((page) => page.id === targetId);
    if (idx === -1) return;
    const remaining = updatedPages.filter((page) => page.id !== targetId);
    delete pageHistoryRef.current[targetId];
    setPages(remaining);
    if (targetId === activePageId) {
      const next = remaining[Math.max(0, idx - 1)];
      const nextHistory = pageHistoryRef.current[next.id] ?? { undo: [], redo: [] };
      undoRef.current = nextHistory.undo;
      redoRef.current = nextHistory.redo;
      setActivePageId(next.id);
      setDiagram(cloneDiagram({ version: 1, nodes: next.nodes, edges: next.edges, groups: next.groups, theme: next.theme }));
      setSelection(null);
    }
    setEditingPageId(null);
    setSaved(false);
  }

  function commitPageRename() {
    if (!editingPageId) return;
    const trimmed = editingPageName.trim();
    if (trimmed) {
      setPages((current) => current.map((page) => (page.id === editingPageId ? { ...page, name: trimmed } : page)));
      setSaved(false);
    }
    setEditingPageId(null);
  }

  function performSave(targetName: string) {
    const updatedPages = snapshotCurrentPages();
    const payload: Diagram = { ...diagram, pages: updatedPages, activePageId };
    downloadFile(targetName, JSON.stringify(payload, null, 2), "application/json");
    setPages(updatedPages);
    setSaved(true);
    setNotice(`Saved ${targetName}`);
  }

  function saveDiagram() {
    if (diagramFilename === "Untitled.json") {
      setSaveNameDraft("my-diagram");
      setSaveDialogOpen(true);
      return;
    }
    performSave(diagramFilename);
  }

  function confirmSaveAs() {
    const cleaned = saveNameDraft.trim().replace(/[<>:"/\\|?*]+/g, "-").replace(/\.json$/i, "").trim();
    const targetName = `${cleaned || "Untitled"}.json`;
    setDiagramFilename(targetName);
    setSaveDialogOpen(false);
    performSave(targetName);
  }

  function serializeExportSvg(): string | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", "1600");
    copy.setAttribute("height", "1000");
    copy.setAttribute("viewBox", "0 0 1600 1000");
    copy.querySelectorAll(".selection-outline, .shape-connection-points, .node-resize-handles, .connector-waypoint-handles, [data-edge-end]").forEach((item) => item.remove());
    return new XMLSerializer().serializeToString(copy);
  }

  function exportSvg() {
    const source = serializeExportSvg();
    if (!source) return;
    downloadFile("diagram-studio.svg", source, "image/svg+xml");
    setNotice("Diagram exported as SVG");
  }

  async function exportRaster(format: "png" | "jpeg") {
    const source = serializeExportSvg();
    if (!source) return;
    const svgUrl = URL.createObjectURL(new Blob([source], { type: "image/svg+xml;charset=utf-8" }));
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Could not render diagram SVG."));
        img.src = svgUrl;
      });
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = 1600 * scale;
      canvas.height = 1000 * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas export is unavailable.");
      ctx.fillStyle = getDiagramTheme(diagram.theme).canvas;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const mimeType = format === "jpeg" ? "image/jpeg" : "image/png";
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, mimeType, format === "jpeg" ? 0.92 : undefined),
      );
      if (!blob) throw new Error("Could not encode exported image.");
      downloadBlob(format === "jpeg" ? "diagram-studio.jpg" : "diagram-studio.png", blob);
      setNotice(`Diagram exported as ${format.toUpperCase()}`);
    } catch {
      setNotice(`Could not export diagram as ${format.toUpperCase()}`);
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  }

  async function loadDiagram(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isDiagram(parsed)) throw new Error("This file is not a supported Diagram Studio document.");
      pushHistory(diagram);
      const normalized = normalizeDiagram(parsed);
      const sanitizeNodes = (nodes: DiagramNode[]) =>
        nodes.map((node) => (node.type === "icon" ? { ...node, iconSvg: sanitizeSvg(node.iconSvg ?? "") } : node));
      const rawPages = Array.isArray(parsed.pages) && parsed.pages.length > 0 ? parsed.pages : null;
      if (rawPages) {
        const loadedPages: DiagramPage[] = rawPages.map((page, index) => {
          const pageNorm = normalizeDiagram({
            version: 1,
            nodes: Array.isArray(page.nodes) ? page.nodes : [],
            edges: Array.isArray(page.edges) ? page.edges : [],
            groups: Array.isArray(page.groups) ? page.groups : undefined,
            theme: page.theme,
          });
          return {
            id: typeof page.id === "string" && page.id ? page.id : `page-${index + 1}`,
            name: typeof page.name === "string" && page.name.trim() ? page.name.trim() : `Page ${index + 1}`,
            nodes: sanitizeNodes(pageNorm.nodes),
            edges: pageNorm.edges,
            groups: pageNorm.groups,
            theme: pageNorm.theme,
          };
        });
        const nextActive = loadedPages.find((page) => page.id === parsed.activePageId) ?? loadedPages[0];
        pageHistoryRef.current = {};
        undoRef.current = [];
        redoRef.current = [];
        setPages(loadedPages);
        setActivePageId(nextActive.id);
        setDiagram({
          version: 1,
          nodes: nextActive.nodes,
          edges: nextActive.edges,
          groups: nextActive.groups,
          theme: nextActive.theme,
        });
      } else {
        const sanitized = { ...normalized, nodes: sanitizeNodes(normalized.nodes) };
        pageHistoryRef.current = {};
        setPages([
          {
            id: "page-1",
            name: "Page 1",
            nodes: sanitized.nodes,
            edges: sanitized.edges,
            groups: sanitized.groups,
            theme: sanitized.theme,
          },
        ]);
        setActivePageId("page-1");
        setDiagram(sanitized);
      }
      setSelection(null);
      setDiagramFilename(file.name);
      setSaved(true);
      setNotice("Diagram opened");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not open this diagram.");
    } finally {
      event.target.value = "";
    }

  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      const clipboardCommand = canvasClipboardAction({
        key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        canvasFocused: target === svgRef.current,
        editableTarget: false,
        hasSelection: Boolean(selection),
        hasClipboard: Boolean(clipboardRef.current),
      });
      if (clipboardCommand === "copy") {
        event.preventDefault();
        copySelectionToClipboard();
      } else if (clipboardCommand === "paste") {
        event.preventDefault();
        pasteClipboardContents();
      } else if (shouldSelectAllOnCanvas({
        key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        canvasFocused: target === svgRef.current,
        editableTarget: false,
      })) {
        event.preventDefault();
        setSelection(selectAllCanvasItems(diagram));
      } else {
        const groupAction = groupingKeyboardAction({
          key: event.key,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
          canvasFocused: target === svgRef.current,
          editableTarget: false,
          canGroup: canGroupSelection(diagram, selection),
          canUngroup: canUngroupSelection(diagram, selection),
        });
        if (groupAction) {
          event.preventDefault();
          if (groupAction === "group") groupCurrentSelection();
          else ungroupCurrentSelection();
          return;
        }
        const nudge = selectionArrowNudge({
          key: event.key,
          shiftKey: event.shiftKey,
          canvasFocused: target === svgRef.current,
          editableTarget: false,
          hasSelection: Boolean(selection),
        });
        if (nudge) {
          event.preventDefault();
          editDiagram((current) => translateSelection(current, selection, nudge.dx, nudge.dy));
        } else if ((event.ctrlKey || event.metaKey) && key === "z") {
          event.preventDefault();
          if (event.shiftKey) redo();
          else undo();
        } else if ((event.ctrlKey || event.metaKey) && key === "y") {
          event.preventDefault();
          redo();
        } else if ((event.ctrlKey || event.metaKey) && key === "d") {
          event.preventDefault();
          duplicateSelection();
        } else if ((event.key === "Delete" || event.key === "Backspace") && selection) {
          event.preventDefault();
          deleteSelection();
        } else if (event.key === "Escape") {
          setSelection(null);
          setTool("select");
        } else {
          const matched = selectionTools.find((item) => item.shortcut.toLowerCase() === key);
          if (matched) setTool(matched.id);
          const matchedShape = shapeTools.find((item) => item.shortcut?.toLowerCase() === key);
          if (matchedShape) {
            setTool(matchedShape.id);
            setNextShapeText(matchedShape.defaultText);
            setActiveShapeTool(matchedShape.key);
          }
          const matchedConnector = connectorTools.find((item) => item.shortcut?.toLowerCase() === key);
          if (matchedConnector) {
            setConnectorType(matchedConnector.id);
            setTool("connector");
          }
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function insertCatalogIcon(node: DiagramNode) {
    const insertedNode = diagram.theme ? applyNodeTheme(node, diagram.theme) : node;
    pushHistory(diagram);
    setDiagram((current) => ({ ...current, nodes: [...current.nodes, insertedNode] }));
    setSelection({ kind: "node", id: insertedNode.id });
    setSaved(false);
    setNotice(`Added ${insertedNode.text}`);
  }

  function saveIconToCustomCategory(asset: IconAsset, categoryName: string) {
    const nextCategory = categoryName.trim() || "Custom";
    const standardNames = new Set(shapeCategories.map((c) => c.label.toLowerCase()));
    const importedNames = new Set(importedPackGroups.map((g) => g.pack.toLowerCase()));
    const safeCategory =
      standardNames.has(nextCategory.toLowerCase()) || importedNames.has(nextCategory.toLowerCase()) || nextCategory.toLowerCase() === "connectors"
        ? `${nextCategory} (Custom)`
        : nextCategory;
    setCustomIcons(saveCustomIconAsset(window.localStorage, asset, safeCategory));
    setNotice(`Saved ${asset.name} to ${safeCategory}`);
  }

  function renderNode(node: DiagramNode) {
    const selected = selectionContains(selection, "node", node.id);
    const editingSelected = selection?.kind === "node" && selection.id === node.id;
    const textCells = getNodeTextCells(node);
    const textLines = node.text.split("\n");
    const iconLayout = node.type === "icon" ? iconArtworkLayout(node) : undefined;
    const iconBorder = node.type === "icon" ? iconBorderStyle(node, selected) : undefined;
    const fontFamily = diagramFontStack(node.fontFamily);
    const text = textCells.length ? (
      textCells.map((cell) => {
        const cellText = fitTextToShapeCell(cell.text, cell.width, cell.height, node.fontSize);
        const centerX = cell.x + cell.width / 2;
        return (
          <text
            key={`${node.id}-cell-${cell.index}`}
            x={centerX}
            y={cell.y + cell.height / 2}
            textAnchor="middle"
            dominantBaseline="middle"
            fontFamily={fontFamily}
            fontSize={cellText.fontSize}
            fontWeight={node.fontWeight === "bold" ? 700 : 500}
            fontStyle={node.fontStyle ?? "normal"}
            textDecoration={node.textDecoration ?? "none"}
            fill={node.textColor ?? "#283445"}
            pointerEvents="none"
          >
            {cellText.lines.map((line, index) => (
              <tspan
                key={`${node.id}-cell-${cell.index}-${index}`}
                x={centerX}
                textLength={line.length > cellText.maxCharacters ? Math.max(1, cell.width - 8) : undefined}
                lengthAdjust="spacingAndGlyphs"
                dy={index === 0 ? `${-(cellText.lines.length - 1) * 0.55}em` : "1.1em"}
              >
                {line}
              </tspan>
            ))}
          </text>
        );
      })
    ) : (
      <text
        x={node.x + node.width / 2}
        y={iconLayout?.labelY ?? node.y + node.height / 2}
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily={fontFamily}
        fontSize={iconLayout?.labelFontSize ?? node.fontSize}
        fontWeight={node.fontWeight === "bold" ? 700 : 500}
        fontStyle={node.fontStyle ?? "normal"}
            textDecoration={node.textDecoration ?? "none"}
        fill={node.textColor ?? "#283445"}
        pointerEvents="none"
      >
        {textLines.map((line, index) => (
        <tspan key={`${node.id}-${index}`} x={node.x + node.width / 2} dy={node.type === "icon" ? (index === 0 ? 0 : "1.1em") : (index === 0 ? `${-(textLines.length - 1) * 0.62}em` : "1.24em")}>
            {line}
          </tspan>
        ))}
      </text>
    );

    return (
      <g key={node.id} data-id={node.id}>
        {node.type === "icon" ? (
          <>
            <rect
              x={node.x}
              y={node.y}
              width={node.width}
              height={node.height}
              rx={NODE_BORDER_RADIUS}
              fill={diagram.theme ? node.fill : "transparent"}
              stroke={iconBorder?.stroke ?? "none"}
              strokeWidth={iconBorder?.strokeWidth}
              vectorEffect="non-scaling-stroke"
            />
            <image
              x={iconLayout?.imageX}
              y={iconLayout?.imageY}
              width={iconLayout?.imageWidth}
              height={iconLayout?.imageHeight}
              href={svgDataUri(node.iconSvg ?? "")}
              preserveAspectRatio="xMidYMid meet"
              pointerEvents="none"
            />
          </>
        ) : node.type === "document" ? (
          <path
            d={documentPath(node)}
            fill={node.fill}
            stroke={selected ? "#356fd3" : node.stroke}
            strokeWidth={strokeWidthToSvgUnits(node.strokeWidth + (selected ? 0.75 : 0))}
            strokeDasharray={connectorDasharray(node.strokeStyle)}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : node.type === "annotation" ? (
          <path
            d={annotationPath(node)}
            fill={node.fill}
            stroke={selected ? "#356fd3" : node.stroke}
            strokeWidth={strokeWidthToSvgUnits(node.strokeWidth + (selected ? 0.75 : 0))}
            strokeDasharray={connectorDasharray(node.strokeStyle)}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : node.type === "database" ? (
          <path
            d={databasePath(node)}
            fill={node.fill}
            stroke={selected ? "#356fd3" : node.stroke}
            strokeWidth={strokeWidthToSvgUnits(node.strokeWidth + (selected ? 0.75 : 0))}
            strokeDasharray={connectorDasharray(node.strokeStyle)}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : node.type === "cloud" ? (
          <path
            d={cloudPath(node)}
            fill={node.fill}
            stroke={selected ? "#356fd3" : node.stroke}
            strokeWidth={strokeWidthToSvgUnits(node.strokeWidth + (selected ? 0.75 : 0))}
            strokeDasharray={connectorDasharray(node.strokeStyle)}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : node.type === "data-store" ? (
          <g>
            <rect
              x={node.x}
              y={node.y}
              width={node.width}
              height={node.height}
              fill={node.fill}
              stroke={selected ? "#356fd3" : node.stroke}
              strokeWidth={strokeWidthToSvgUnits(node.strokeWidth + (selected ? 0.75 : 0))}
              strokeDasharray={connectorDasharray(node.strokeStyle)}
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={`M ${node.x + node.width * 0.12} ${node.y} V ${node.y + node.height} M ${node.x + node.width * 0.88} ${node.y} V ${node.y + node.height}`}
              fill="none"
              stroke={selected ? "#356fd3" : node.stroke}
              strokeWidth={strokeWidthToSvgUnits(node.strokeWidth)}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          </g>
        ) : isCustomShape(node.type) ? (
          <g>
            {node.type === "person" && (
              <rect
                x={node.x}
                y={node.y}
                width={node.width}
                height={node.height}
                fill="transparent"
              />
            )}
            <path
              d={customShapePath(node)}
              fill={node.type === "person" ? "none" : node.fill}
              stroke={selected ? "#356fd3" : node.stroke}
              strokeWidth={strokeWidthToSvgUnits(node.strokeWidth + (selected ? 0.75 : 0))}
              strokeDasharray={node.strokeStyle ? connectorDasharray(node.strokeStyle) : (node.type === "dashed-arrow-shape" ? "8 5" : undefined)}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            {customShapeDetailPath(node) && (
              <path
                d={customShapeDetailPath(node)}
                fill="none"
                stroke={selected ? "#356fd3" : node.stroke}
                strokeWidth={strokeWidthToSvgUnits(node.strokeWidth)}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            )}
          </g>
        ) : node.type === "ellipse" ? (
          <ellipse
            cx={node.x + node.width / 2}
            cy={node.y + node.height / 2}
            rx={node.width / 2}
            ry={node.height / 2}
            fill={node.fill}
            stroke={selected ? "#356fd3" : node.stroke}
            strokeWidth={strokeWidthToSvgUnits(node.strokeWidth + (selected ? 0.75 : 0))}
            strokeDasharray={connectorDasharray(node.strokeStyle)}
            vectorEffect="non-scaling-stroke"
          />
        ) : node.type === "diamond" ? (
          <polygon
            points={`${node.x + node.width / 2},${node.y} ${node.x + node.width},${node.y + node.height / 2} ${node.x + node.width / 2},${node.y + node.height} ${node.x},${node.y + node.height / 2}`}
            fill={node.fill}
            stroke={selected ? "#356fd3" : node.stroke}
            strokeWidth={strokeWidthToSvgUnits(node.strokeWidth + (selected ? 0.75 : 0))}
            strokeDasharray={connectorDasharray(node.strokeStyle)}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : node.type === "text" ? (
          <rect x={node.x} y={node.y} width={node.width} height={node.height} fill="transparent" />
        ) : (
          <rect
            x={node.x}
            y={node.y}
            width={node.width}
            height={node.height}
            rx={NODE_BORDER_RADIUS}
            fill={node.fill}
            stroke={selected ? "#356fd3" : node.stroke}
            strokeWidth={strokeWidthToSvgUnits(node.strokeWidth + (selected ? 0.75 : 0))}
            strokeDasharray={connectorDasharray(node.strokeStyle)}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {text}
        {selected && (
          <rect
            className="selection-outline"
            x={node.x - 5}
            y={node.y - 5}
            width={node.width + 10}
            height={node.height + 10}
            rx={node.type === "ellipse" || node.type === "circle" ? (node.width + 10) / 2 : 5}
            fill="none"
            stroke="#3478e5"
            strokeDasharray="4 4"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        )}
        {editingSelected && (
          <g className="shape-connection-points">
            {shapeConnectionPoints(node).map(({ id, point }) => (
              <g key={`${node.id}-${id}`}>
                <circle
                  data-connection-point={id}
                  cx={point.x}
                  cy={point.y}
                  r={6}
                  fill="#ffffff"
                  stroke="#3478e5"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="all"
                  aria-label={`${id.replace("-", " ")} connection point`}
                >
                  <title>{`${id.replace("-", " ")} connection point`}</title>
                </circle>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={2}
                  fill="#3478e5"
                  pointerEvents="none"
                />
              </g>
            ))}
          </g>
        )}
        {editingSelected && (
          <g className="node-resize-handles">
            {nodeResizePoints(node).map(({ handle, point }) => (
              <rect
                key={`${node.id}-resize-${handle}`}
                className={`node-resize-handle resize-${handle}`}
                data-node-resize={handle}
                x={point.x - 5}
                y={point.y - 5}
                width={10}
                height={10}
                rx={2}
                fill="#ffffff"
                stroke="#245fca"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
                pointerEvents="all"
                aria-label={`Resize ${handle} edge`}
                role="button"
              >
                <title>{`Drag to resize ${handle} edge${handle.length === 2 ? " (hold Shift to preserve aspect ratio)" : ""}`}</title>
              </rect>
            ))}
          </g>
        )}
      </g>
    );
  }

  function showShapeTooltip(key: string, text: string, element: HTMLButtonElement) {
    const bounds = element.getBoundingClientRect();
    const tooltipWidth = Math.max(120, Math.min(220, window.innerWidth - 16));
    const paletteRight = document.querySelector(".tool-rail")?.getBoundingClientRect().right ?? bounds.right;
    const rightAligned = paletteRight + 8;
    const left = rightAligned + tooltipWidth <= window.innerWidth
      ? rightAligned
      : Math.max(8, bounds.left - tooltipWidth - 8);
    const top = Math.max(48, Math.min(window.innerHeight - 48, bounds.top + bounds.height / 2));
    setShapeTooltip({ key, text, left, top });
  }

  function hideShapeTooltip(key: string) {
    setShapeTooltip((current) => current?.key === key ? null : current);
  }

  function startRailResize(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = toolRailWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    function onPointerMove(moveEvent: PointerEvent) {
      const next = Math.min(420, Math.max(168, startWidth + (moveEvent.clientX - startX)));
      setToolRailWidth(next);
    }
    function onPointerUp() {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    }
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand" style={{ width: `${toolRailWidth}px`, flex: `0 0 ${toolRailWidth}px` }}>
          <img className="brand-logo" src="/diagram-studio-logo.svg" alt="Diagram Studio" />
        </div>
        <div className="document-title">
          <span
            className={saved ? "save-status" : "save-status unsaved"}
            title={saved ? "All changes saved" : "Unsaved changes"}
            aria-label={saved ? "All changes saved" : "Unsaved changes"}
          >
            <i />
          </span>
          <strong>{diagramFilename}</strong>
          <button
            className="save-doc-button"
            type="button"
            title={`Save ${diagramFilename} (JSON)`}
            aria-label="Save diagram"
            onClick={saveDiagram}
          >
            <Save size={14} strokeWidth={2.2} /> Save
          </button>
          <button
            className="secondary-button open-doc-button"
            type="button"
            title="Open diagram JSON"
            aria-label="Open diagram"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} /> Open
          </button>
        </div>
        <div className="top-actions">
          {selectionTools.map(({ id, label, shortcut, icon: Icon }) => (
            <button
              key={id}
              className={`icon-button ${tool === id ? "active" : ""}`}
              title={`${label} (${shortcut})`}
              aria-label={label}
              aria-pressed={tool === id}
              onClick={() => setTool(id)}
            >
              <Icon size={17} strokeWidth={1.8} />
            </button>
          ))}
          <span className="top-divider" />
          <div className="top-zoom">
            <button className="icon-button small" title="Zoom out" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(0.45, value - 0.1))}><Minus size={15} /></button>
            <button className="zoom-value" title="Reset zoom" onClick={() => { setZoom(0.9); setCenter({ x: 704, y: 346 }); }}>{Math.round(zoom * 100)}%</button>
            <button className="icon-button small" title="Zoom in" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(1.8, value + 0.1))}><Plus size={15} /></button>
          </div>
          <span className="top-divider" />
          <button className="icon-button" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={undoRef.current.length === 0} onClick={undo}><Undo2 size={17} /></button>
          <button className="icon-button" title="Redo (Ctrl+Y)" aria-label="Redo" disabled={redoRef.current.length === 0} onClick={redo}><Redo2 size={17} /></button>
          <span className="top-divider" />
          <button
            className="secondary-button"
            type="button"
            title="Search free icons from Lucide & Iconify"
            onClick={() => setCatalogMode("search")}
          >
            <Search size={15} /> Search icons
          </button>
          <button
            className="secondary-button"
            type="button"
            title="Import AWS, Azure, or local SVG icon packs"
            onClick={() => setCatalogMode("import")}
          >
            <Package size={15} /> Import pack
          </button>
          <div className="top-menu-group">
            <div className="top-menu" ref={exportMenuRef}>
              <button
                className="secondary-button menu-trigger"
                type="button"
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((current) => !current)}
              >
                <FileImage size={15} /> Export <ChevronDown size={14} />
              </button>
              {exportMenuOpen && (
                <div className="dropdown-menu" role="menu" aria-label="Export diagram">
                  <button type="button" role="menuitem" onClick={() => { setExportMenuOpen(false); exportSvg(); }}>
                    <FileImage size={15} />
                    <span>Export as SVG</span>
                    <small>.svg</small>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setExportMenuOpen(false); void exportRaster("png"); }}>
                    <FileImage size={15} />
                    <span>Export as PNG</span>
                    <small>.png</small>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setExportMenuOpen(false); void exportRaster("jpeg"); }}>
                    <FileImage size={15} />
                    <span>Export as JPEG</span>
                    <small>.jpg</small>
                  </button>
                </div>
              )}
            </div>
          </div>
          <input ref={fileInputRef} className="visually-hidden" type="file" accept=".json,application/json" onChange={loadDiagram} />
          {catalogMode && (
            <IconCatalogPanel
              position={center}
              initialMode={catalogMode}
              onClose={() => {
                setCatalogMode(null);
                setImportedAssets(loadImportedAssets(window.localStorage).assets);
              }}
              onImportsChange={(nextAssets, importedPackName) => {
                setImportedAssets(nextAssets);
                if (importedPackName) {
                  setOpenCategories((current) => ({ ...current, [importedPackName]: true }));
                }
              }}
              onInsert={insertCatalogIcon}
              onSaveToCustom={saveIconToCustomCategory}
              customCategories={customCategoryGroups.map((g) => g.category)}
            />
          )}
        </div>
      </header>

      <div className="workspace">
        <aside
          className={`tool-rail ${toolRailCollapsed ? "collapsed" : ""}`}
          aria-label="Diagram tools"
          style={toolRailCollapsed ? undefined : { width: `${toolRailWidth}px`, flexBasis: `${toolRailWidth}px` }}
          onScroll={() => setShapeTooltip(null)}
        >
          <div className="rail-header">
            {!toolRailCollapsed && <span className="tool-section-label">SHAPES</span>}
            <button
              type="button"
              className="icon-button small rail-toggle"
              title={toolRailCollapsed ? "Expand shapes panel" : "Collapse shapes panel"}
              aria-label={toolRailCollapsed ? "Expand shapes panel" : "Collapse shapes panel"}
              aria-expanded={!toolRailCollapsed}
              onClick={() => {
                setShapeTooltip(null);
                setToolRailCollapsed((current) => !current);
              }}
            >
              {toolRailCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          </div>
          {toolRailCollapsed ? (
            <div className="rail-icon-list" aria-label="Shape categories">
              {[
                ...shapeCategories.map((cat) => cat.label),
                "Connectors",
                ...importedPackGroups.map((g) => g.pack),
                ...customCategoryGroups.map((g) => g.category),
              ].map((category) => {
                const isCustom = customCategoryGroups.some((g) => g.category === category);
                const Icon = categoryIcons[category] ?? (isCustom ? Sparkles : Package);
                return (
                  <button
                    key={category}
                    type="button"
                    className="icon-button rail-category-button"
                    title={category}
                    aria-label={`Open ${category}`}
                    onMouseEnter={(event) => showShapeTooltip(`cat:${category}`, category, event.currentTarget)}
                    onMouseLeave={() => hideShapeTooltip(`cat:${category}`)}
                    onFocus={(event) => showShapeTooltip(`cat:${category}`, category, event.currentTarget)}
                    onBlur={() => hideShapeTooltip(`cat:${category}`)}
                    onClick={() => {
                      setShapeTooltip(null);
                      setOpenCategories((current) => ({ ...current, [category]: true }));
                      setToolRailCollapsed(false);
                    }}
                  >
                    <Icon size={17} strokeWidth={1.75} />
                  </button>
                );
              })}
            </div>
          ) : (
            <>
          {shapeCategories.map(({ label: category, tools }) => (
            <details
              className="tool-group"
              key={category}
              open={Boolean(openCategories[category])}
              onToggle={(event) => {
                const isOpen = event.currentTarget.open;
                setOpenCategories((current) =>
                  current[category] === isOpen ? current : { ...current, [category]: isOpen },
                );
              }}
            >
              <summary><span>{category}</span><ChevronDown size={14} /></summary>
              <div className="tool-list shape-tool-grid">
                {tools.map(({ id, label, shortcut, defaultText }, index) => {
                  const key = `${category}:${id}:${index}`;
                  const tooltip = `${label}${shortcut ? ` · Shortcut ${shortcut}` : ""}`;
                  return (
                    <button
                      key={key}
                      className={`tool-button shape-tool-button ${tool === id && activeShapeTool === `${category}:${label}` ? "active" : ""}`}
                      data-tooltip={tooltip}
                      aria-label={tooltip}
                      aria-pressed={tool === id && activeShapeTool === `${category}:${label}`}
                      onFocus={(event) => showShapeTooltip(key, tooltip, event.currentTarget)}
                      onBlur={(event) => {
                        if (!event.currentTarget.matches(":hover")) hideShapeTooltip(key);
                      }}
                      onMouseEnter={(event) => showShapeTooltip(key, tooltip, event.currentTarget)}
                      onMouseLeave={(event) => {
                        if (document.activeElement !== event.currentTarget) hideShapeTooltip(key);
                      }}
                      onClick={() => {
                        setTool(id);
                        setNextShapeText(defaultText);
                        setActiveShapeTool(`${category}:${label}`);
                      }}
                    >
                      <ShapePalettePreview type={id} />
                    </button>
                  );
                })}
              </div>
              {category === "Mind maps" && (
                <div className="mind-map-template-list" aria-label="Mind map templates">
                  <p className="mind-map-template-intro">Choose a layout to add an editable connected diagram.</p>
                  {hierarchyLayoutOptions.map(({ id, label, detail, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      className="mind-map-template-button"
                      title={`Insert ${label} template`}
                      onClick={() => insertHierarchyTemplate(id)}
                    >
                      <Icon className="mind-map-template-icon" size={16} strokeWidth={1.8} />
                      <span><strong>{label}</strong><small>{detail}</small></span>
                      <Plus className="mind-map-template-add" size={14} />
                    </button>
                  ))}
                </div>
              )}
            </details>
          ))}
          <details
            className="tool-group"
            open={Boolean(openCategories.Connectors)}
            onToggle={(event) => {
              const isOpen = event.currentTarget.open;
              setOpenCategories((current) =>
                current.Connectors === isOpen ? current : { ...current, Connectors: isOpen },
              );
            }}
          >
            <summary><span>Connectors</span><ChevronDown size={14} /></summary>
            <div className="tool-list shape-tool-grid">
              {connectorTools.map(({ id, label, detail, shortcut, route, arrows, lineStyle, strokeWidth, startDot, endDot }) => {
                const key = `connector:${id}`;
                const tooltip = `${label} · ${detail}${shortcut ? ` · Shortcut ${shortcut}` : ""}`;
                return (
                  <button
                    key={id}
                    className={`tool-button shape-tool-button ${tool === "connector" && connectorType === id ? "active" : ""}`}
                    data-tooltip={tooltip}
                    aria-label={tooltip}
                    aria-pressed={tool === "connector" && connectorType === id}
                    onMouseEnter={(event) => showShapeTooltip(key, tooltip, event.currentTarget)}
                    onMouseLeave={() => hideShapeTooltip(key)}
                    onFocus={(event) => showShapeTooltip(key, tooltip, event.currentTarget)}
                    onBlur={() => hideShapeTooltip(key)}
                    onClick={() => {
                      setConnectorType(id);
                      setTool("connector");
                    }}
                  >
                    <ConnectorPalettePreview route={route} arrows={arrows} lineStyle={lineStyle} strokeWidth={strokeWidth} startDot={startDot} endDot={endDot} />
                  </button>
                );
              })}
            </div>
          </details>
          {importedPackGroups.map(({ pack, assets }) => (
            <details
              className="tool-group"
              key={`pack:${pack}`}
              open={Boolean(openCategories[pack])}
              onToggle={(event) => {
                const isOpen = event.currentTarget.open;
                setOpenCategories((current) =>
                  current[pack] === isOpen ? current : { ...current, [pack]: isOpen },
                );
              }}
            >
              <summary><span>{pack}</span><ChevronDown size={14} /></summary>
              <div className="tool-list shape-tool-grid">
                {assets.map((asset) => {
                  const key = `pack:${pack}:${asset.id}`;
                  const tooltip = `${asset.name} · ${asset.pack}`;
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      className="tool-button shape-tool-button"
                      data-tooltip={tooltip}
                      aria-label={`Insert ${asset.name}`}
                      onMouseEnter={(event) => showShapeTooltip(key, tooltip, event.currentTarget)}
                      onMouseLeave={() => hideShapeTooltip(key)}
                      onFocus={(event) => showShapeTooltip(key, tooltip, event.currentTarget)}
                      onBlur={() => hideShapeTooltip(key)}
                      onClick={() => {
                        insertCatalogIcon(createIconNode(asset, center.x - 42, center.y - 46, makeId()));
                      }}
                    >
                      <img className="rail-icon-thumb" src={svgDataUri(asset.svg)} alt="" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </details>
          ))}
          {customCategoryGroups.map(({ category, assets }) => (
            <details
              className="tool-group"
              key={`custom:${category}`}
              open={Boolean(openCategories[category])}
              onToggle={(event) => {
                const isOpen = event.currentTarget.open;
                setOpenCategories((current) =>
                  current[category] === isOpen ? current : { ...current, [category]: isOpen },
                );
              }}
            >
              <summary><span>{category}</span><ChevronDown size={14} /></summary>
              <div className="tool-list shape-tool-grid">
                {assets.map((asset) => {
                  const key = `custom:${category}:${asset.id}`;
                  const tooltip = `${asset.name} · ${asset.pack}`;
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      className="tool-button shape-tool-button"
                      data-tooltip={tooltip}
                      aria-label={`Insert ${asset.name}`}
                      onMouseEnter={(event) => showShapeTooltip(key, tooltip, event.currentTarget)}
                      onMouseLeave={() => hideShapeTooltip(key)}
                      onFocus={(event) => showShapeTooltip(key, tooltip, event.currentTarget)}
                      onBlur={() => hideShapeTooltip(key)}
                      onClick={() => {
                        insertCatalogIcon(createIconNode(asset, center.x - 42, center.y - 46, makeId()));
                      }}
                    >
                      <img className="rail-icon-thumb" src={svgDataUri(asset.svg)} alt="" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </details>
          ))}
            </>
          )}
          {shapeTooltip && (
            <div className="shape-tool-tooltip" role="tooltip" aria-hidden="true" style={{ left: shapeTooltip.left, top: shapeTooltip.top }}>
              {shapeTooltip.text}
            </div>
          )}
        </aside>
        {!toolRailCollapsed && (
        <div
          className="rail-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize shapes panel"
          aria-valuemin={168}
          aria-valuemax={420}
          aria-valuenow={toolRailWidth}
          tabIndex={0}
          title="Drag to resize · Double-click to reset"
          onPointerDown={startRailResize}
          onDoubleClick={() => setToolRailWidth(196)}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") setToolRailWidth((w) => Math.max(168, w - 16));
            if (event.key === "ArrowRight") setToolRailWidth((w) => Math.min(420, w + 16));
          }}
        />
        )}

        <section className="editor-area">
          <div className={`canvas-wrap ${tool !== "select" ? "drawing-mode" : ""} ${tool === "hand" ? "panning-mode" : ""} ${diagram.theme === "night" ? "dark-canvas" : ""}`}>
            <svg
              ref={svgRef}
              className="diagram-canvas"
              tabIndex={0}
              role="application"
              aria-label="Diagram canvas. Use Control or Command plus A to select all items."
              viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
              preserveAspectRatio="none"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onDragStart={(event) => event.preventDefault()}
              onContextMenu={(event) => {
                if (event.ctrlKey) event.preventDefault();
              }}
            >
              <defs>
                <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke={getDiagramTheme(diagram.theme).grid} strokeWidth="0.75" />
                </pattern>
                <filter id="page-shadow" x="-5%" y="-5%" width="110%" height="110%">
                  <feDropShadow dx="0" dy="4" stdDeviation="10" floodColor="#0f172a" floodOpacity="0.12" />
                </filter>
              </defs>
              {(() => {
                const theme = getDiagramTheme(diagram.theme);
                const pageDim = getPageDimensions(diagram.pageSize, diagram.pageOrientation);
                if (!pageDim) {
                  return (
                    <>
                      <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill={theme.canvas} />
                      {diagram.showGrid !== false && (
                        <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill="url(#grid)" />
                      )}
                    </>
                  );
                }
                const pageX = 704 - pageDim.width / 2;
                const pageY = 346 - pageDim.height / 2;
                const backdrop = theme.id === "night" ? "#0b1018" : "#eef1f5";
                return (
                  <g className="page-frame-group">
                    <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill={backdrop} />
                    <rect
                      x={pageX}
                      y={pageY}
                      width={pageDim.width}
                      height={pageDim.height}
                      fill={theme.canvas}
                      stroke="#cbd5e1"
                      strokeWidth={1.25}
                      filter="url(#page-shadow)"
                    />
                    {diagram.showGrid !== false && (
                      <rect x={pageX} y={pageY} width={pageDim.width} height={pageDim.height} fill="url(#grid)" pointerEvents="none" />
                    )}
                  </g>
                );
              })()}
              {diagram.edges.map((edge) => {
                const selected = selectionContains(selection, "edge", edge.id);
                const editingSelected = selection?.kind === "edge" && selection.id === edge.id;
                const geometry = resolveConnectorGeometry(diagram.nodes, edge);
                const route = geometry.route;
                const waypointHandles = editingSelected
                  ? connectorWaypointHandles(geometry.start, geometry.end, route, geometry.waypoints)
                  : [];
                const strokeWidth = strokeWidthToSvgUnits(edge.strokeWidth + (selected ? 0.75 : 0));
                return (
                  <g key={edge.id} data-id={edge.id}>
                    <defs>
                      <marker
                        id={`arrow-end-${edge.id}`}
                        markerWidth="8"
                        markerHeight="8"
                        refX="7"
                        refY="4"
                        orient="auto"
                        markerUnits="strokeWidth"
                      >
                        <path d="M0 0 L8 4 L0 8 Z" fill={selected ? "#3478e5" : edge.stroke} />
                      </marker>
                      <marker
                        id={`arrow-start-${edge.id}`}
                        markerWidth="8"
                        markerHeight="8"
                        refX="1"
                        refY="4"
                        orient="auto"
                        markerUnits="strokeWidth"
                      >
                        <path d="M8 0 L0 4 L8 8 Z" fill={selected ? "#3478e5" : edge.stroke} />
                      </marker>
                    </defs>
                    <path
                      d={geometry.path}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={Math.max(14, strokeWidth + 8)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                    <path
                      d={geometry.path}
                      fill="none"
                      stroke={selected ? "#3478e5" : edge.stroke}
                      strokeWidth={strokeWidth}
                      strokeDasharray={connectorDasharray(edge.lineStyle)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      markerStart={edge.startArrow ? `url(#arrow-start-${edge.id})` : undefined}
                      markerEnd={edge.endArrow === false ? undefined : `url(#arrow-end-${edge.id})`}
                      vectorEffect="non-scaling-stroke"
                    />
                    {edge.startDot && (
                      <circle
                        cx={geometry.start.x}
                        cy={geometry.start.y}
                        r={3.5}
                        fill="#ffffff"
                        stroke={selected ? "#3478e5" : edge.stroke}
                        strokeWidth={strokeWidth}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    {edge.endDot && (
                      <circle
                        cx={geometry.end.x}
                        cy={geometry.end.y}
                        r={3.5}
                        fill="#ffffff"
                        stroke={selected ? "#3478e5" : edge.stroke}
                        strokeWidth={strokeWidth}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    {editingSelected && (
                      <>
                        <circle
                          data-id={edge.id}
                          data-edge-end="start"
                          cx={geometry.start.x}
                          cy={geometry.start.y}
                          r={7}
                          fill="#ffffff"
                          stroke="#3478e5"
                          strokeWidth={2}
                          vectorEffect="non-scaling-stroke"
                        />
                        <circle
                          data-id={edge.id}
                          data-edge-end="end"
                          cx={geometry.end.x}
                          cy={geometry.end.y}
                          r={7}
                          fill="#ffffff"
                          stroke="#3478e5"
                          strokeWidth={2}
                          vectorEffect="non-scaling-stroke"
                        />
                      </>
                    )}
                    {editingSelected && (
                      <g className="connector-waypoint-handles">
                        {route !== "curved" && (() => {
                          const pts = [geometry.start, ...waypointHandles, geometry.end];
                          return pts.slice(0, -1).map((a, segIdx) => {
                            const b = pts[segIdx + 1];
                            if (Math.hypot(b.x - a.x, b.y - a.y) < 48) return null;
                            const mx = (a.x + b.x) / 2;
                            const my = (a.y + b.y) / 2;
                            return (
                              <circle
                                key={`${edge.id}-mid-${segIdx}`}
                                data-waypoint-insert-index={segIdx}
                                cx={mx}
                                cy={my}
                                r={4.5}
                                fill="#e8f1ff"
                                stroke="#3478e5"
                                strokeWidth={1.5}
                                strokeDasharray="2 1"
                                vectorEffect="non-scaling-stroke"
                                pointerEvents="all"
                                style={{ cursor: "grab" }}
                                aria-label={`Add bend point on segment ${segIdx + 1}`}
                              >
                                <title>Drag to add a bend point</title>
                              </circle>
                            );
                          });
                        })()}
                        {waypointHandles.map((waypoint, index) => (
                          <g key={`${edge.id}-waypoint-${index}`}>
                            <circle
                              data-waypoint-index={index}
                              cx={waypoint.x}
                              cy={waypoint.y}
                              r={6}
                              fill="#ffffff"
                              stroke="#3478e5"
                              strokeWidth={2}
                              vectorEffect="non-scaling-stroke"
                              pointerEvents="all"
                              aria-label={`Connector bend ${index + 1}`}
                              onDoubleClick={(event) => {
                                event.stopPropagation();
                                editDiagram((current) => ({
                                  ...current,
                                  edges: current.edges.map((item) => {
                                    if (item.id !== edge.id) return item;
                                    const currentWaypoints = item.waypoints ?? waypointHandles;
                                    const remaining = currentWaypoints.filter((_, i) => i !== index);
                                    return { ...item, waypoints: remaining.length > 0 ? remaining : undefined };
                                  }),
                                }));
                              }}
                            >
                              <title>{`Drag to reshape · Double-click to remove bend ${index + 1}`}</title>
                            </circle>
                            <circle
                              cx={waypoint.x}
                              cy={waypoint.y}
                              r={2}
                              fill="#3478e5"
                              pointerEvents="none"
                            />
                          </g>
                        ))}
                      </g>
                    )}
                  </g>
                );
              })}
              {diagram.nodes.map(renderNode)}
              {smartGuides.x !== undefined && (
                <line
                  className="smart-guide-line"
                  x1={smartGuides.x}
                  y1={bounds.y}
                  x2={smartGuides.x}
                  y2={bounds.y + bounds.height}
                />
              )}
              {smartGuides.y !== undefined && (
                <line
                  className="smart-guide-line"
                  x1={bounds.x}
                  y1={smartGuides.y}
                  x2={bounds.x + bounds.width}
                  y2={smartGuides.y}
                />
              )}
              {marqueeRect && (marqueeRect.width > 0 || marqueeRect.height > 0) && (
                <rect
                  className="marquee-selection"
                  x={marqueeRect.x}
                  y={marqueeRect.y}
                  width={marqueeRect.width}
                  height={marqueeRect.height}
                />
              )}
            </svg>
            <div className="canvas-coordinates">
              <span className="coordinate-dot" />{" "}
              {(() => {
                const size = diagram.pageSize ?? "infinite";
                if (size === "infinite") return "Infinite canvas";
                const label = PAGE_SIZES[size].label.split(" (")[0];
                const orient = PAGE_SIZES[size].rotatable ? ` · ${(diagram.pageOrientation ?? "portrait") === "landscape" ? "Landscape" : "Portrait"}` : "";
                return `${label}${orient}`;
              })()}{" "}
              <span>·</span> {diagram.nodes.length} {diagram.nodes.length === 1 ? "shape" : "shapes"} <span>·</span> {diagram.edges.length} {diagram.edges.length === 1 ? "connector" : "connectors"}
            </div>
            <div className="canvas-nudge">
              <MousePointer2 size={13} />
              {tool === "connector" ? "Drag from one shape to another to attach" : "Select an item to edit its properties"}
            </div>
          </div>
          <nav className="pages-bar" aria-label="Diagram pages">
            <div className="pages-tabs" role="tablist" aria-label="Pages">
              {pages.map((page) => {
                const isActive = page.id === activePageId;
                const isEditing = page.id === editingPageId;
                return (
                  <div key={page.id} className={`page-tab ${isActive ? "active" : ""}`}>
                    {isEditing ? (
                      <input
                        className="page-tab-input"
                        type="text"
                        autoFocus
                        value={editingPageName}
                        aria-label="Page name"
                        onChange={(event) => setEditingPageName(event.target.value)}
                        onBlur={commitPageRename}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") commitPageRename();
                          if (event.key === "Escape") setEditingPageId(null);
                        }}
                      />
                    ) : (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className="page-tab-button"
                        title="Double-click to rename"
                        onClick={() => switchToPage(page.id)}
                        onDoubleClick={() => {
                          setEditingPageId(page.id);
                          setEditingPageName(page.name);
                        }}
                      >
                        {page.name}
                      </button>
                    )}
                    {pages.length > 1 && (
                      <button
                        type="button"
                        className="page-tab-close"
                        aria-label={`Delete ${page.name}`}
                        title={`Delete ${page.name}`}
                        onClick={() => deletePage(page.id)}
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <button type="button" className="page-add-button" aria-label="Add page" title="Add page" onClick={addPage}>
              <Plus size={14} /> New page
            </button>
          </nav>
        </section>

        <aside className="inspector">
          <div className="inspector-heading">
            <div>
              {selection?.kind === "multiple" && <span className="eyebrow">SELECTION</span>}
              <h2>
                {selection?.kind === "multiple"
                  ? `${multiSelectionCount} selected`
                  : selectedNode
                    ? selectedNode.type === "icon"
                      ? "Icon properties"
                      : "Shape properties"
                    : selectedEdge
                      ? "Connector properties"
                      : "Page properties"}
              </h2>
            </div>
          </div>
          {selection?.kind === "multiple" ? (
            <MultiSelectionInspector
              nodes={selectedNodes}
              edges={selectedEdges}
              onChange={updateSelectionProperties}
              canGroup={canGroupSelection(diagram, selection)}
              canUngroup={canUngroupSelection(diagram, selection)}
              onGroup={groupCurrentSelection}
              onUngroup={ungroupCurrentSelection}
              onAlign={alignSelectedNodes}
            />
          ) : selectedNode ? (
            <div className="inspector-content">
              <section className="property-section">
                {selectedNode.type === "icon" ? (
                  <IconCaptionField value={selectedNode.text} onChange={(text) => updateSelectedNode({ text })} />
                ) : getShapeTextCellLayout(selectedNode.type) ? (
                  <ShapeCellControls
                    node={selectedNode}
                    onChange={(index, value) => {
                      const updatedNode = updateNodeTextCell(selectedNode, index, value);
                      updateSelectedNode({ text: updatedNode.text, cellTexts: updatedNode.cellTexts });
                    }}
                  />
                ) : (
                  <>
                    <label className="field-label" htmlFor="node-label">Label</label>
                    <textarea
                      id="node-label"
                      aria-label="Label"
                      value={selectedNode.text}
                      rows={2}
                      onChange={(event) => updateSelectedNode({ text: event.target.value })}
                    />
                  </>
                )}
                <div className="label-format-controls">
                  <div className="label-format-row">
                    <select
                      className="shape-kind font-family-select"
                      id="font-family"
                      aria-label="Font family"
                      value={selectedNode.fontFamily ?? "Inter"}
                      onChange={(event) => {
                        if (isFontChoice(event.target.value)) updateSelectedNode({ fontFamily: event.target.value });
                      }}
                    >
                      {fontOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                    <div className="number-control font-size-control">
                      <input
                        id="font-size"
                        type="number"
                        min="8"
                        max="36"
                        aria-label="Font size"
                        value={selectedNode.fontSize}
                        onChange={(event) => updateSelectedNode({ fontSize: Math.min(36, Math.max(8, Number(event.target.value) || 12)) })}
                      />
                      <span>px</span>
                    </div>
                  </div>
                  <div className="label-format-row">
                    <div className="text-style-buttons">
                      <button
                        type="button"
                        className={selectedNode.fontWeight === "bold" ? "selected" : ""}
                        title="Toggle bold"
                        aria-label="Toggle bold"
                        aria-pressed={selectedNode.fontWeight === "bold"}
                        onClick={() => updateSelectedNode({ fontWeight: selectedNode.fontWeight === "bold" ? "normal" : "bold" })}
                      >B</button>
                      <button
                        type="button"
                        className={selectedNode.fontStyle === "italic" ? "selected" : ""}
                        title="Toggle italic"
                        aria-label="Toggle italic"
                        aria-pressed={selectedNode.fontStyle === "italic"}
                        onClick={() => updateSelectedNode({ fontStyle: selectedNode.fontStyle === "italic" ? "normal" : "italic" })}
                      ><i>I</i></button>
                      <button
                        type="button"
                        className={selectedNode.textDecoration === "underline" ? "selected" : ""}
                        title="Toggle underline"
                        aria-label="Toggle underline"
                        aria-pressed={selectedNode.textDecoration === "underline"}
                        onClick={() => updateSelectedNode({ textDecoration: selectedNode.textDecoration === "underline" ? "none" : "underline" })}
                      ><u>U</u></button>
                    </div>
                    <label className="color-swatch" title="Label color" aria-label="Label color">
                      <input
                        type="color"
                        aria-label="Text color"
                        value={selectedNode.textColor ?? "#283445"}
                        onChange={(event) => updateSelectedNode({ textColor: event.target.value })}
                      />
                      <span style={{ backgroundColor: selectedNode.textColor ?? "#283445" }} />
                    </label>
                  </div>
                </div>
                {selectedNode.type === "icon" ? (
                  <div className="icon-provenance">
                    <span className="field-label spaced">Icon from {selectedNode.iconPack}</span>
                    <span>License: {selectedNode.iconLicense}</span>
                    <span>Attribution: {selectedNode.iconAttribution}</span>
                    {safeExternalUrl(selectedNode.iconSource) && <a href={safeExternalUrl(selectedNode.iconSource)} target="_blank" rel="noopener noreferrer">Icon set source</a>}
                    {safeExternalUrl(selectedNode.iconLicenseSource) && <a href={safeExternalUrl(selectedNode.iconLicenseSource)} target="_blank" rel="noopener noreferrer">License terms</a>}
                  </div>
                ) : (
                  <>
                    <div className="field-label spaced">Shape type</div>
                    <select
                      className="shape-kind"
                      aria-label="Shape type"
                      value={selectedNode.type}
                      onChange={(event) => {
                        if (isNodeType(event.target.value)) {
                          updateSelectedNode({
                            type: event.target.value,
                            ...(!getShapeTextCellLayout(event.target.value) ? { cellTexts: undefined } : {}),
                          });
                        }
                      }}
                    >
                      {nodeTypeOptions.map((option) => (
                        <option key={option.id} value={option.id}>{option.label}</option>
                      ))}
                    </select>
                  </>
                )}
              </section>
              {selectedNode.hierarchyLayout && selectedNode.hierarchyRole && (
                <section className="property-section hierarchy-actions-section">
                  <span className="section-title">GROW THIS DIAGRAM</span>
                  <div className="hierarchy-node-actions">
                    <button type="button" onClick={() => growSelectedHierarchy("child")} title="Add a connected child using this template's layout">
                      <Plus size={14} /> Add child
                    </button>
                    <button
                      type="button"
                      onClick={() => growSelectedHierarchy("peer")}
                      disabled={!selectedNodeHasHierarchyParent}
                      title={selectedNodeHasHierarchyParent ? "Add a connected peer at the same level" : "The root node has no peer at its level"}
                    >
                      <ArrowLeftRight size={14} /> Add peer
                    </button>
                  </div>
                  <p>New nodes stay connected and follow the {hierarchyLayoutOptions.find(({ id }) => id === selectedNode.hierarchyLayout)?.label ?? "selected"} layout.</p>
                </section>
              )}
              <section className="property-section">
                <span className="section-title">APPEARANCE</span>
                {selectedNode.type !== "icon" && (
                  <div className="appearance-grid">
                    <div className="appearance-cell">
                      <span className="field-label">Fill</span>
                      <label className="color-swatch" title="Interior color">
                        <input type="color" aria-label="Fill color" value={selectedNode.fill} onChange={(event) => updateSelectedNode({ fill: event.target.value })} />
                        <span style={{ backgroundColor: selectedNode.fill }} />
                      </label>
                    </div>
                    <div className="appearance-cell">
                      <span className="field-label">Border</span>
                      <label className="color-swatch" title="Outline color">
                        <input type="color" aria-label="Border color" value={selectedNode.stroke} onChange={(event) => updateSelectedNode({ stroke: event.target.value })} />
                        <span style={{ backgroundColor: selectedNode.stroke }} />
                      </label>
                    </div>
                    <div className="appearance-cell">
                      <label className="field-label" htmlFor="stroke-width">Weight</label>
                      <div className="number-control">
                        <input id="stroke-width" type="number" min="0.5" max="12" step="0.5" value={selectedNode.strokeWidth} onChange={(event) => updateSelectedNode({ strokeWidth: Math.max(0.5, Number(event.target.value) || 0.5) })} />
                        <span>pt</span>
                      </div>
                    </div>
                    <div className="appearance-cell">
                      <label className="field-label" htmlFor="node-stroke-style">Style</label>
                      <select
                        className="shape-kind"
                        id="node-stroke-style"
                        aria-label="Border style"
                        value={selectedNode.strokeStyle ?? "solid"}
                        onChange={(event) => {
                          if (isConnectorLineStyle(event.target.value)) updateSelectedNode({ strokeStyle: event.target.value });
                        }}
                      >
                        <option value="solid">Solid</option>
                        <option value="dashed">Dashed</option>
                        <option value="dotted">Dotted</option>
                        <option value="dash-dot">Dash-dot</option>
                      </select>
                    </div>
                  </div>
                )}
                {selectedNode.type === "icon" && (
                  <>
                    <IconBorderControls node={selectedNode} onChange={updateSelectedNode} />
                    <IconCropControls node={selectedNode} onChange={updateSelectedNode} />
                  </>
                )}
              </section>
              <section className="property-section position-section">
                <span className="section-title">POSITION & SIZE</span>
                <div className="dimension-grid">
                  <label>X <input type="number" aria-label="X position" value={Math.round(selectedNode.x)} onChange={(event) => updateSelectedNode({ x: Number(event.target.value) })} /></label>
                  <label>Y <input type="number" aria-label="Y position" value={Math.round(selectedNode.y)} onChange={(event) => updateSelectedNode({ y: Number(event.target.value) })} /></label>
                  <label>W <input type="number" min="24" aria-label={selectedNode.type === "icon" ? "Icon width" : "Width"} value={Math.round(selectedNode.width)} onChange={(event) => updateSelectedNode({ width: Math.max(24, Number(event.target.value)) })} /></label>
                  <label>H <input type="number" min="24" aria-label={selectedNode.type === "icon" ? "Icon height" : "Height"} value={Math.round(selectedNode.height)} onChange={(event) => updateSelectedNode({ height: Math.max(24, Number(event.target.value)) })} /></label>
                </div>
              </section>
            </div>
          ) : selectedEdge ? (
            <div className="inspector-content">
              <section className="property-section">
                <label className="field-label" htmlFor="connector-route">Connector style</label>
                <select
                  className="shape-kind"
                  id="connector-route"
                  value={selectedEdge.route ?? "straight"}
                  onChange={(event) => {
                    if (isConnectorRoute(event.target.value)) updateSelectedEdge({ route: event.target.value, waypoints: undefined });
                  }}
                >
                  <option value="straight">Straight</option>
                  <option value="elbow">Elbow · right angle</option>
                  <option value="curved">Curved · smooth</option>
                </select>
                {resolveConnectorGeometry(diagram.nodes, selectedEdge).rerouted && (
                  <small className="connector-edit-hint">Automatically routed around nearby shapes to keep the connector clear of their borders.</small>
                )}
                <div className="field-row">
                  <label htmlFor="connector-line-style">Line style</label>
                  <select
                    className="shape-kind arrow-style-select"
                    id="connector-line-style"
                    value={selectedEdge.lineStyle ?? "solid"}
                    onChange={(event) => {
                      if (isConnectorLineStyle(event.target.value)) updateSelectedEdge({ lineStyle: event.target.value });
                    }}
                  >
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                    <option value="dash-dot">Dash-dot</option>
                  </select>
                </div>
                <small className="connector-edit-hint">Drag the blue bend points on the canvas to reshape the path.</small>
                <div className="field-row">
                  <label htmlFor="arrow-style">Arrowheads</label>
                  <select
                    className="shape-kind arrow-style-select"
                    id="arrow-style"
                    value={selectedEdge.startArrow && selectedEdge.endArrow ? "both" : selectedEdge.endArrow === false ? "none" : "end"}
                    onChange={(event) => {
                      if (event.target.value === "none" || event.target.value === "end" || event.target.value === "both") {
                        updateSelectedEdge({ startArrow: event.target.value === "both", endArrow: event.target.value !== "none" });
                      }
                    }}
                  >
                    <option value="none">None</option>
                    <option value="end">End</option>
                    <option value="both">Both ends</option>
                  </select>
                </div>
                <div className="color-row"><div><span className="field-label">Line color</span><small>Connector stroke</small></div><label className="color-swatch"><input type="color" value={selectedEdge.stroke} onChange={(event) => updateSelectedEdge({ stroke: event.target.value })} /><span style={{ backgroundColor: selectedEdge.stroke }} /></label></div>
                <div className="field-row"><label htmlFor="line-width">Line weight</label><div className="number-control"><input id="line-width" type="number" min="0.5" max="12" step="0.5" value={selectedEdge.strokeWidth} onChange={(event) => updateSelectedEdge({ strokeWidth: Math.max(0.5, Number(event.target.value) || 0.5) })} /><span>pt</span></div></div>
              </section>
            </div>
          ) : (
            <div className="inspector-content page-inspector">
              <PageThemeControls activeTheme={diagram.theme} onSelect={applyPageTheme} />
              <section className="property-section page-size-section">
                <span className="section-title">PAGE SIZE</span>
                <select
                  id="page-size-select"
                  className="shape-kind page-size-select"
                  aria-label="Page size"
                  value={diagram.pageSize ?? "infinite"}
                  onChange={(event) => {
                    const nextSize = event.target.value as PageSizeId;
                    editDiagram((current) => ({ ...current, pageSize: nextSize }));
                    const dim = getPageDimensions(nextSize, diagram.pageOrientation);
                    if (dim) {
                      const fitZoom = Math.min(1, Math.max(0.45, Math.min((viewport.width - 72) / dim.width, (viewport.height - 72) / dim.height)));
                      setZoom(Number(fitZoom.toFixed(2)));
                      setCenter({ x: 704, y: 346 });
                    }
                  }}
                >
                  {(Object.entries(PAGE_SIZES) as [PageSizeId, (typeof PAGE_SIZES)[PageSizeId]][]).map(([id, spec]) => (
                    <option key={id} value={id}>{spec.label}</option>
                  ))}
                </select>
                {PAGE_SIZES[diagram.pageSize ?? "infinite"].rotatable && (
                  <div className="field-block">
                    <span className="field-label">Orientation</span>
                    <div className="page-orientation-group" role="group" aria-label="Page orientation">
                      <button
                        type="button"
                        className={(diagram.pageOrientation ?? "portrait") === "portrait" ? "active" : ""}
                        aria-pressed={(diagram.pageOrientation ?? "portrait") === "portrait"}
                        onClick={() => {
                          editDiagram((current) => ({ ...current, pageOrientation: "portrait" }));
                          const dim = getPageDimensions(diagram.pageSize, "portrait");
                          if (dim) {
                            const fitZoom = Math.min(1, Math.max(0.45, Math.min((viewport.width - 72) / dim.width, (viewport.height - 72) / dim.height)));
                            setZoom(Number(fitZoom.toFixed(2)));
                            setCenter({ x: 704, y: 346 });
                          }
                        }}
                      >
                        Portrait
                      </button>
                      <button
                        type="button"
                        className={(diagram.pageOrientation ?? "portrait") === "landscape" ? "active" : ""}
                        aria-pressed={(diagram.pageOrientation ?? "portrait") === "landscape"}
                        onClick={() => {
                          editDiagram((current) => ({ ...current, pageOrientation: "landscape" }));
                          const dim = getPageDimensions(diagram.pageSize, "landscape");
                          if (dim) {
                            const fitZoom = Math.min(1, Math.max(0.45, Math.min((viewport.width - 72) / dim.width, (viewport.height - 72) / dim.height)));
                            setZoom(Number(fitZoom.toFixed(2)));
                            setCenter({ x: 704, y: 346 });
                          }
                        }}
                      >
                        Landscape
                      </button>
                    </div>
                  </div>
                )}
                {(() => {
                  const dim = getPageDimensions(diagram.pageSize, diagram.pageOrientation);
                  return dim ? <p className="page-size-meta">{dim.width} × {dim.height} px boundary</p> : null;
                })()}
                <label className="page-toggle-row">
                  <span>Show grid</span>
                  <input
                    type="checkbox"
                    checked={diagram.showGrid !== false}
                    onChange={(event) => editDiagram((current) => ({ ...current, showGrid: event.target.checked }))}
                  />
                </label>
                <label className="page-toggle-row">
                  <span>Snap to grid (24px)</span>
                  <input
                    type="checkbox"
                    checked={Boolean(diagram.snapToGrid)}
                    onChange={(event) => editDiagram((current) => ({ ...current, snapToGrid: event.target.checked }))}
                  />
                </label>
              </section>
              <section className="property-section quick-tips">
                <span className="section-title">QUICK TIPS</span>
                <p><kbd>V</kbd> Select & move items</p>
                <p><kbd>R</kbd> Draw a rectangle</p>
                <p><kbd>L</kbd> Connect shapes</p>
                <p><kbd>Ctrl/⌘</kbd><kbd>C</kbd> Copy selection</p>
                <p><kbd>Ctrl/⌘</kbd><kbd>V</kbd> Paste at offset</p>
                <p><kbd>⌫</kbd> Delete selection</p>
              </section>
            </div>
          )}
          <button
            type="button"
            className="inspector-bottom"
            aria-label="Open keyboard shortcuts help"
            onClick={() => setShortcutsOpen(true)}
          >
            <span className="keyboard-icon">⌘</span><span>Shortcuts help</span><kbd>?</kbd>
          </button>
        </aside>
      </div>
      {saveDialogOpen && (
        <div
          className="shortcuts-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Save diagram as"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSaveDialogOpen(false);
          }}
        >
          <form
            className="shortcuts-modal save-as-modal"
            onSubmit={(event) => {
              event.preventDefault();
              confirmSaveAs();
            }}
          >
            <div className="shortcuts-modal-header">
              <h2>Save diagram</h2>
              <button
                type="button"
                className="icon-button small"
                aria-label="Close save dialog"
                onClick={() => setSaveDialogOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <label className="field-label" htmlFor="save-diagram-name">File name</label>
            <div className="save-as-input-row">
              <input
                id="save-diagram-name"
                type="text"
                value={saveNameDraft}
                autoFocus
                onFocus={(event) => event.target.select()}
                onChange={(event) => setSaveNameDraft(event.target.value)}
                placeholder="my-diagram"
              />
              <span>.json</span>
            </div>
            <div className="save-as-actions">
              <button type="button" className="secondary-button" onClick={() => setSaveDialogOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="primary-button">
                <Save size={14} /> Save
              </button>
            </div>
          </form>
        </div>
      )}
      {shortcutsOpen && (
        <div
          className="shortcuts-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          onClick={(event) => {
            if (event.target === event.currentTarget) setShortcutsOpen(false);
          }}
        >
          <div className="shortcuts-modal">
            <div className="shortcuts-modal-header">
              <h2>Keyboard shortcuts</h2>
              <button
                type="button"
                className="icon-button small"
                aria-label="Close shortcuts help"
                onClick={() => setShortcutsOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="shortcuts-grid">
              <div className="shortcuts-group">
                <h3>Tools</h3>
                <p><span>Select</span><kbd>V</kbd></p>
                <p><span>Pan canvas</span><kbd>H</kbd></p>
                <p><span>Rectangle</span><kbd>R</kbd></p>
                <p><span>Ellipse</span><kbd>O</kbd></p>
                <p><span>Diamond</span><kbd>D</kbd></p>
                <p><span>Text</span><kbd>T</kbd></p>
                <p><span>Connector</span><kbd>L</kbd></p>
              </div>
              <div className="shortcuts-group">
                <h3>Editing</h3>
                <p><span>Undo</span><kbd>Ctrl/⌘ + Z</kbd></p>
                <p><span>Redo</span><kbd>Ctrl/⌘ + Y</kbd></p>
                <p><span>Copy</span><kbd>Ctrl/⌘ + C</kbd></p>
                <p><span>Paste</span><kbd>Ctrl/⌘ + V</kbd></p>
                <p><span>Delete</span><kbd>Delete / ⌫</kbd></p>
                <p><span>Nudge 1px / 10px</span><kbd>Arrows / Shift</kbd></p>
              </div>
              <div className="shortcuts-group">
                <h3>Selection</h3>
                <p><span>Select all</span><kbd>Ctrl/⌘ + A</kbd></p>
                <p><span>Toggle item</span><kbd>Shift / Ctrl-click</kbd></p>
                <p><span>Area select</span><kbd>Drag empty canvas</kbd></p>
                <p><span>Group</span><kbd>Ctrl/⌘ + G</kbd></p>
                <p><span>Ungroup</span><kbd>Ctrl/⌘ + Shift + G</kbd></p>
                <p><span>Show shortcuts</span><kbd>?</kbd></p>
              </div>
            </div>
          </div>
        </div>
      )}
      {notice && <div className="toast"><Check size={15} />{notice}<button onClick={() => setNotice("")}><X size={14} /></button></div>}
    </main>
  );
}

export default App;
