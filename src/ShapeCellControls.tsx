import { getNodeTextCells, getShapeTextCellLayout } from "./shapeTextCells";
import type { DiagramNode } from "./types";

interface ShapeCellControlsProps {
  node: DiagramNode;
  onChange: (index: number, text: string) => void;
}

export function ShapeCellControls({ node, onChange }: ShapeCellControlsProps) {
  const layout = getShapeTextCellLayout(node.type);
  if (!layout) return null;

  const shapeLabel = node.type === "table" ? "Table" : "Split panel";
  const cells = getNodeTextCells(node);

  return (
    <div className="shape-cell-controls">
      <span className="field-label">Cell text</span>
      <div
        className="shape-cell-grid"
        style={{ gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))` }}
      >
        {cells.map((cell) => (
          <label className="shape-cell-field" key={cell.index}>
            <span>R{cell.row + 1} · C{cell.column + 1}</span>
            <textarea
              aria-label={`${shapeLabel} row ${cell.row + 1} column ${cell.column + 1} text`}
              rows={1}
              value={cell.text}
              onChange={(event) => onChange(cell.index, event.target.value)}
            />
          </label>
        ))}
      </div>
    </div>
  );
}
