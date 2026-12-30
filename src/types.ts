export type NodeType =
  | "rectangle"
  | "ellipse"
  | "diamond"
  | "document"
  | "database"
  | "data-store"
  | "cloud"
  | "annotation"
  | "text"
  | "icon"
  | "rounded-rectangle"
  | "note"
  | "square"
  | "circle"
  | "pill"
  | "parallelogram"
  | "hexagon"
  | "triangle"
  | "tape"
  | "table"
  | "isometric-box"
  | "chevron"
  | "stepped-panel"
  | "wave-panel"
  | "folder"
  | "callout"
  | "person"
  | "partial-circle"
  | "half-circle"
  | "curved-pentagon"
  | "split-panel"
  | "layered-panel"
  | "loop-arrow"
  | "curved-arrow"
  | "right-arrow"
  | "left-arrow"
  | "up-arrow"
  | "down-arrow"
  | "block-arrow"
  | "chevron-arrow"
  | "bidirectional-arrow"
  | "notched-arrow"
  | "bent-arrow"
  | "turn-arrow"
  | "callout-arrow"
  | "expand-arrow"
  | "return-arrow"
  | "dashed-arrow-shape"
  | "striped-arrow-shape"
  | "direction-marker";
export type ConnectorRoute = "straight" | "elbow" | "curved";
export type ArrowDirection = "none" | "end" | "both";
export type ConnectorType =
  | "arrow"
  | "line"
  | "elbow"
  | "curved"
  | "double-arrow"
  | "dashed-arrow"
  | "dashed-line"
  | "dotted-line"
  | "thick-line"
  | "line-endpoints"
  | "curved-double-arrow";
export type ConnectorLineStyle = "solid" | "dashed" | "dotted" | "dash-dot";
export type FontChoice =
  | "Inter"
  | "DM Sans"
  | "Manrope"
  | "Plus Jakarta Sans"
  | "Work Sans"
  | "Space Grotesk"
  | "Georgia"
  | "Lora"
  | "Merriweather"
  | "JetBrains Mono"
  | "monospace";
export type DiagramThemeId =
  | "calm"
  | "default"
  | "tonal"
  | "warm"
  | "outline"
  | "contrast"
  | "night"
  | "bold"
  | "mono"
  | "ocean"
  | "rose"
  | "sand";
export type PageSizeId = "infinite" | "a4" | "a3" | "a5" | "letter" | "legal" | "slide-16-9";
export type PageOrientation = "portrait" | "landscape";
export type HierarchyLayout =
  | "classic"
  | "free-position"
  | "tree"
  | "org-chart"
  | "timeline"
  | "left-tree"
  | "right-tree"
  | "fishbone"
  | "left-bracket"
  | "right-bracket";
export type HierarchyNodeRole = "topic" | "branch" | "detail" | "role" | "stage" | "task" | "cause";

export interface DiagramPoint {
  x: number;
  y: number;
}

export type ConnectionPointId =
  | "top-left"
  | "top"
  | "top-right"
  | "right"
  | "bottom-right"
  | "bottom"
  | "bottom-left"
  | "left";

export interface NodeAttachment {
  nodeId: string;
  pointId?: ConnectionPointId;
}

export interface DiagramNode {
  id: string;
  type: NodeType;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  cellTexts?: string[];
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeStyle?: ConnectorLineStyle;
  strokeEnabled?: boolean;
  fontSize: number;
  fontFamily?: FontChoice;
  fontWeight?: "normal" | "bold";
  fontStyle?: "normal" | "italic";
  textDecoration?: "none" | "underline";
  textColor?: string;
  iconSvg?: string;
  iconOriginalSvg?: string;
  iconCrop?: { top: number; right: number; bottom: number; left: number };
  iconPack?: string;
  iconLicense?: string;
  iconAttribution?: string;
  iconSource?: string;
  iconLicenseSource?: string;
  iconAuthorUrl?: string;
  hierarchyLayout?: HierarchyLayout;
  hierarchyRole?: HierarchyNodeRole;
}

export interface DiagramEdge {
  id: string;
  type: "connector";
  start: DiagramPoint;
  end: DiagramPoint;
  stroke: string;
  strokeWidth: number;
  route?: ConnectorRoute;
  lineStyle?: ConnectorLineStyle;
  waypoints?: DiagramPoint[];
  startArrow?: boolean;
  endArrow?: boolean;
  startDot?: boolean;
  endDot?: boolean;
  startAttachment?: NodeAttachment;
  endAttachment?: NodeAttachment;
}

export interface DiagramGroup {
  id: string;
  nodeIds: string[];
  edgeIds: string[];
}

export interface DiagramPage {
  id: string;
  name: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  groups?: DiagramGroup[];
  theme?: DiagramThemeId;
  pageSize?: PageSizeId;
  pageOrientation?: PageOrientation;
  showGrid?: boolean;
  snapToGrid?: boolean;
}

export interface Diagram {
  version: 1;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  groups?: DiagramGroup[];
  theme?: DiagramThemeId;
  pageSize?: PageSizeId;
  pageOrientation?: PageOrientation;
  showGrid?: boolean;
  snapToGrid?: boolean;
  pages?: DiagramPage[];
  activePageId?: string;
}
