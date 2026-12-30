import type { Diagram, DiagramEdge, DiagramNode, DiagramThemeId, FontChoice } from "./types";

export interface DiagramTheme {
  id: DiagramThemeId;
  label: string;
  fill: string;
  stroke: string;
  connector: string;
  text: string;
  fontFamily: FontChoice;
  fontSize: number;
  fontWeight: "normal" | "bold";
  fontStyle: "normal" | "italic";
  strokeWidth: number;
  canvas: string;
  grid: string;
}

const defaultTheme: DiagramTheme = {
  id: "default",
  label: "Default",
  fill: "#ffffff",
  stroke: "#77849a",
  connector: "#8894a8",
  text: "#283445",
  fontFamily: "Inter",
  fontSize: 16,
  fontWeight: "normal",
  fontStyle: "normal",
  strokeWidth: 1.5,
  canvas: "#fbfcfd",
  grid: "#dfe4eb",
};

export const diagramThemes: DiagramTheme[] = [
  {
    id: "calm",
    label: "Calm",
    fill: "#e8f4ed",
    stroke: "#53806b",
    connector: "#688d7a",
    text: "#254734",
    fontFamily: "DM Sans",
    fontSize: 15,
    fontWeight: "normal",
    fontStyle: "normal",
    strokeWidth: 1.5,
    canvas: "#f2f8f4",
    grid: "#d7e7dc",
  },
  defaultTheme,
  {
    id: "tonal",
    label: "Tonal",
    fill: "#e9e9f1",
    stroke: "#777b98",
    connector: "#777b98",
    text: "#35364d",
    fontFamily: "Manrope",
    fontSize: 15,
    fontWeight: "normal",
    fontStyle: "normal",
    strokeWidth: 1.5,
    canvas: "#f4f4f8",
    grid: "#dedee8",
  },
  {
    id: "warm",
    label: "Warm",
    fill: "#fff0dc",
    stroke: "#ad6c2f",
    connector: "#a9713e",
    text: "#573819",
    fontFamily: "Georgia",
    fontSize: 15,
    fontWeight: "normal",
    fontStyle: "normal",
    strokeWidth: 1.75,
    canvas: "#fff9f1",
    grid: "#eadccc",
  },
  {
    id: "outline",
    label: "Outline",
    fill: "#ffffff",
    stroke: "#303c4b",
    connector: "#303c4b",
    text: "#202a36",
    fontFamily: "Inter",
    fontSize: 15,
    fontWeight: "normal",
    fontStyle: "normal",
    strokeWidth: 2,
    canvas: "#ffffff",
    grid: "#e0e4e9",
  },
  {
    id: "contrast",
    label: "Contrast",
    fill: "#ffffff",
    stroke: "#111827",
    connector: "#111827",
    text: "#111827",
    fontFamily: "Inter",
    fontSize: 16,
    fontWeight: "bold",
    fontStyle: "normal",
    strokeWidth: 3,
    canvas: "#f4f6f8",
    grid: "#ccd2db",
  },
  {
    id: "night",
    label: "Night",
    fill: "#202b3a",
    stroke: "#8ab4f8",
    connector: "#9dbdf0",
    text: "#f4f7fb",
    fontFamily: "DM Sans",
    fontSize: 15,
    fontWeight: "normal",
    fontStyle: "normal",
    strokeWidth: 1.75,
    canvas: "#101722",
    grid: "#374253",
  },
  {
    id: "bold",
    label: "Bold",
    fill: "#ffd766",
    stroke: "#243b75",
    connector: "#2a4d95",
    text: "#182343",
    fontFamily: "Manrope",
    fontSize: 16,
    fontWeight: "bold",
    fontStyle: "normal",
    strokeWidth: 3,
    canvas: "#edf2ff",
    grid: "#ced7ed",
  },
  {
    id: "mono",
    label: "Mono",
    fill: "#f1f1f1",
    stroke: "#444444",
    connector: "#444444",
    text: "#181818",
    fontFamily: "monospace",
    fontSize: 14,
    fontWeight: "normal",
    fontStyle: "normal",
    strokeWidth: 1.5,
    canvas: "#f7f7f7",
    grid: "#d7d7d7",
  },
  {
    id: "ocean",
    label: "Ocean",
    fill: "#e6f2ff",
    stroke: "#2b649c",
    connector: "#3b76b0",
    text: "#163656",
    fontFamily: "Inter",
    fontSize: 15,
    fontWeight: "normal",
    fontStyle: "normal",
    strokeWidth: 1.5,
    canvas: "#f1f7fd",
    grid: "#d4e3f3",
  },
  {
    id: "rose",
    label: "Rose",
    fill: "#fceef1",
    stroke: "#a34d63",
    connector: "#b06074",
    text: "#562533",
    fontFamily: "DM Sans",
    fontSize: 15,
    fontWeight: "normal",
    fontStyle: "normal",
    strokeWidth: 1.5,
    canvas: "#fef6f8",
    grid: "#ecd7dd",
  },
  {
    id: "sand",
    label: "Sand",
    fill: "#f7f3e8",
    stroke: "#7c7258",
    connector: "#857c63",
    text: "#3e3727",
    fontFamily: "Manrope",
    fontSize: 15,
    fontWeight: "normal",
    fontStyle: "normal",
    strokeWidth: 1.5,
    canvas: "#fbf9f3",
    grid: "#e5dfd0",
  },
];

export function isDiagramTheme(value: unknown): value is DiagramThemeId {
  return typeof value === "string" && diagramThemes.some((theme) => theme.id === value);
}

export function getDiagramTheme(id?: DiagramThemeId): DiagramTheme {
  return diagramThemes.find((theme) => theme.id === (id ?? "default")) ?? defaultTheme;
}

export const fontOptions: { value: FontChoice; label: string }[] = [
  { value: "Inter", label: "Inter · Clean" },
  { value: "DM Sans", label: "DM Sans · Modern" },
  { value: "Manrope", label: "Manrope · Geometric" },
  { value: "Plus Jakarta Sans", label: "Plus Jakarta Sans · UI" },
  { value: "Work Sans", label: "Work Sans · Humanist" },
  { value: "Space Grotesk", label: "Space Grotesk · Technical" },
  { value: "Georgia", label: "Georgia · Classic serif" },
  { value: "Lora", label: "Lora · Editorial serif" },
  { value: "Merriweather", label: "Merriweather · Slab serif" },
  { value: "JetBrains Mono", label: "JetBrains Mono · Code" },
  { value: "monospace", label: "Monospace · System" },
];

export function isFontChoice(value: string): value is FontChoice {
  return fontOptions.some((option) => option.value === value);
}

export function diagramFontStack(fontFamily?: FontChoice): string {
  switch (fontFamily) {
    case "DM Sans": return "'DM Sans Variable', 'Segoe UI', sans-serif";
    case "Manrope": return "'Manrope Variable', 'Trebuchet MS', sans-serif";
    case "Plus Jakarta Sans": return "'Plus Jakarta Sans Variable', 'Segoe UI', sans-serif";
    case "Work Sans": return "'Work Sans Variable', 'Segoe UI', sans-serif";
    case "Space Grotesk": return "'Space Grotesk Variable', 'Segoe UI', sans-serif";
    case "Georgia": return "Georgia, serif";
    case "Lora": return "'Lora Variable', Georgia, serif";
    case "Merriweather": return "'Merriweather Variable', Georgia, serif";
    case "JetBrains Mono": return "'JetBrains Mono Variable', ui-monospace, SFMono-Regular, Consolas, monospace";
    case "monospace": return "ui-monospace, SFMono-Regular, Consolas, monospace";
    default: return "'Inter Variable', Inter, ui-sans-serif, system-ui, sans-serif";
  }
}

export function applyNodeTheme(node: DiagramNode, themeId: DiagramThemeId): DiagramNode {
  const theme = getDiagramTheme(themeId);
  return {
    ...node,
    fill: theme.fill,
    stroke: theme.stroke,
    strokeWidth: theme.strokeWidth,
    fontFamily: theme.fontFamily,
    fontSize: theme.fontSize,
    fontWeight: theme.fontWeight,
    fontStyle: theme.fontStyle,
    textColor: theme.text,
    ...(node.type === "icon" ? { strokeEnabled: true } : {}),
  };
}

export function applyEdgeTheme(edge: DiagramEdge, themeId: DiagramThemeId): DiagramEdge {
  const theme = getDiagramTheme(themeId);
  return { ...edge, stroke: theme.connector, strokeWidth: theme.strokeWidth };
}

export function applyDiagramTheme(diagram: Diagram, themeId: DiagramThemeId): Diagram {
  return {
    ...diagram,
    theme: themeId,
    nodes: diagram.nodes.map((node) => applyNodeTheme(node, themeId)),
    edges: diagram.edges.map((edge) => applyEdgeTheme(edge, themeId)),
  };
}

export function applyThemeToNewDiagramElements(existing: Diagram, updated: Diagram): Diagram {
  const themeId = existing.theme;
  if (!themeId) return updated;

  const existingNodeIds = new Set(existing.nodes.map(({ id }) => id));
  const existingEdgeIds = new Set(existing.edges.map(({ id }) => id));
  return {
    ...updated,
    theme: themeId,
    nodes: updated.nodes.map((node) =>
      existingNodeIds.has(node.id) ? node : applyNodeTheme(node, themeId),
    ),
    edges: updated.edges.map((edge) =>
      existingEdgeIds.has(edge.id) ? edge : applyEdgeTheme(edge, themeId),
    ),
  };
}
