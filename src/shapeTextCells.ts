import type { DiagramNode, NodeType } from "./types";

export interface ShapeTextCellLayout {
  rows: number;
  columns: number;
}

export interface ShapeTextCell extends ShapeTextCellLayout {
  index: number;
  row: number;
  column: number;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

export interface FittedCellText {
  fontSize: number;
  maxCharacters: number;
  lines: string[];
}

const textCellLayouts: Partial<Record<NodeType, ShapeTextCellLayout>> = {
  table: { rows: 2, columns: 3 },
  "split-panel": { rows: 2, columns: 1 },
};

function wrapCellLine(value: string, maxCharacters: number): string[] {
  if (!value) return [""];
  const lines: string[] = [];
  let line = "";

  for (const word of value.split(/\s+/)) {
    if (word.length > maxCharacters) {
      if (line) lines.push(line);
      lines.push(word);
      line = "";
      continue;
    }

    if (line && line.length + word.length + 1 > maxCharacters) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }

  if (line) lines.push(line);
  return lines;
}

export function fitTextToShapeCell(
  text: string,
  width: number,
  height: number,
  preferredFontSize: number,
): FittedCellText {
  let fontSize = Math.max(8, preferredFontSize);
  let lines: string[] = [];
  const availableWidth = Math.max(1, width - 8);
  const availableHeight = Math.max(1, height - 4);
  let maxCharacters = Math.max(1, Math.floor(availableWidth / (fontSize * 0.5)));

  while (fontSize > 8) {
    maxCharacters = Math.max(1, Math.floor(availableWidth / (fontSize * 0.5)));
    lines = text.split("\n").flatMap((line) => wrapCellLine(line, maxCharacters));
    if (lines.length * fontSize * 1.1 <= availableHeight) break;
    fontSize = Math.max(8, fontSize - 1);
  }

  maxCharacters = Math.max(1, Math.floor(availableWidth / (fontSize * 0.5)));
  lines = text.split("\n").flatMap((line) => wrapCellLine(line, maxCharacters));
  return { fontSize, maxCharacters, lines };
}

export function getShapeTextCellLayout(type: NodeType): ShapeTextCellLayout | undefined {
  return textCellLayouts[type];
}

export function getNodeTextCells(node: DiagramNode): ShapeTextCell[] {
  const layout = getShapeTextCellLayout(node.type);
  if (!layout) return [];

  const width = node.width / layout.columns;
  const height = node.height / layout.rows;
  return Array.from({ length: layout.rows * layout.columns }, (_, index) => {
    const row = Math.floor(index / layout.columns);
    const column = index % layout.columns;
    return {
      ...layout,
      index,
      row,
      column,
      x: node.x + column * width,
      y: node.y + row * height,
      width,
      height,
      text: node.cellTexts?.[index] ?? (index === 0 ? node.text : ""),
    };
  });
}

export function updateNodeTextCell(node: DiagramNode, index: number, text: string): DiagramNode {
  const layout = getShapeTextCellLayout(node.type);
  if (!layout) throw new RangeError(`Shape type "${node.type}" does not support cell text.`);

  const cellCount = layout.rows * layout.columns;
  if (!Number.isInteger(index) || index < 0 || index >= cellCount) {
    throw new RangeError(`Cell index ${index} is outside the ${cellCount} supported cells.`);
  }

  const visibleCells = getNodeTextCells(node);
  const existingCellTexts = Array.from(
    { length: Math.max(visibleCells.length, node.cellTexts?.length ?? 0) },
    (_, cellIndex) => node.cellTexts?.[cellIndex] ?? visibleCells[cellIndex]?.text ?? "",
  );
  existingCellTexts[index] = text;

  return {
    ...node,
    text: index === 0 ? text : node.text,
    cellTexts: existingCellTexts,
  };
}
