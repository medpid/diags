import type { ChangeEvent } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartVertical,
  AlignVerticalSpaceAround,
} from "lucide-react";
import type { DiagramEdge, DiagramNode } from "./types";
import { fontOptions, isFontChoice } from "./diagramThemes";
import type { BatchSelectionPatch } from "./selectionEditing";
import type { AlignmentAction } from "./selectionAlignment";

export type { AlignmentAction };

interface Props {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  onChange: (patch: BatchSelectionPatch) => void;
  canGroup: boolean;
  canUngroup: boolean;
  onGroup: () => void;
  onUngroup: () => void;
  onAlign?: (action: AlignmentAction) => void;
}

function commonValue<T>(values: T[]): { value: T | undefined; mixed: boolean } {
  if (values.length === 0) return { value: undefined, mixed: false };
  const first = values[0];
  return values.every((value) => Object.is(value, first))
    ? { value: first, mixed: false }
    : { value: undefined, mixed: true };
}

function colorValue(value: string | undefined): string {
  return value && /^#[\da-f]{6}$/i.test(value) ? value : "#64758b";
}

function numericValue(
  value: number | undefined,
  mixed: boolean,
  label: string,
  min: number,
  max: number | undefined,
  onChange: (value: number) => void,
): JSX.Element {
  return (
    <div className="field-row">
      <label htmlFor={`multi-${label}`}>{label}</label>
      <div className="number-control">
        <input
          id={`multi-${label}`}
          type="number"
          min={min}
          max={max}
          step={label === "Stroke width" ? 0.5 : 1}
          aria-label={`Shared ${label.toLowerCase()}`}
          value={mixed ? "" : value ?? ""}
          placeholder={mixed ? "Mixed" : ""}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            if (event.target.value === "") return;
            const nextValue = Number(event.target.value);
            if (Number.isFinite(nextValue)) onChange(nextValue);
          }}
        />
        <span>{label === "Stroke width" ? "pt" : "px"}</span>
      </div>
    </div>
  );
}

function ColorField({
  label,
  mixed,
  value,
  onChange,
}: {
  label: string;
  mixed: boolean;
  value?: string;
  onChange: (value: string) => void;
}) {
  const color = colorValue(value);
  return (
    <div className="color-row">
      <div>
        <span className="field-label">{label}</span>
        <small>{mixed ? "Mixed values" : "Shared across selection"}</small>
      </div>
      <label className="color-swatch" aria-label={label}>
        <input
          type="color"
          aria-label={`Shared ${label.toLowerCase()}`}
          value={color}
          onChange={(event) => onChange(event.target.value)}
        />
        <span style={{ backgroundColor: color }} />
      </label>
    </div>
  );
}

export function MultiSelectionInspector({
  nodes,
  edges,
  onChange,
  canGroup,
  canUngroup,
  onGroup,
  onUngroup,
  onAlign,
}: Props) {
  const stroke = commonValue([...nodes.map((node) => node.stroke), ...edges.map((edge) => edge.stroke)]);
  const strokeWidth = commonValue([...nodes.map((node) => node.strokeWidth), ...edges.map((edge) => edge.strokeWidth)]);
  const fillableNodes = nodes.filter((node) => node.type !== "icon");
  const fill = commonValue(fillableNodes.map((node) => node.fill));
  const width = commonValue(nodes.map((node) => node.width));
  const height = commonValue(nodes.map((node) => node.height));
  const fontSize = commonValue(nodes.map((node) => node.fontSize));
  const fontFamily = commonValue(nodes.map((node) => node.fontFamily ?? "Inter"));
  const textColor = commonValue(nodes.map((node) => node.textColor ?? "#283445"));
  const fontWeight = commonValue(nodes.map((node) => node.fontWeight ?? "normal"));
  const fontStyle = commonValue(nodes.map((node) => node.fontStyle ?? "normal"));
  const textDecoration = commonValue(nodes.map((node) => node.textDecoration ?? "none"));
  const selectedSummary = [
    nodes.length ? `${nodes.length} ${nodes.length === 1 ? "shape" : "shapes"}` : "",
    edges.length ? `${edges.length} ${edges.length === 1 ? "connector" : "connectors"}` : "",
  ].filter(Boolean).join(" and ");

  return (
    <div className="inspector-content multi-selection-inspector">
      <section className="property-section selection-summary">
        <span className="section-title">MULTI-SELECTION</span>
        <p>{selectedSummary} selected. Changes apply to matching elements.</p>
        <div className="hierarchy-node-actions selection-group-actions">
          <button type="button" onClick={onGroup} disabled={!canGroup} title="Group selected items (Ctrl/⌘+G)">
            Group
          </button>
          <button type="button" onClick={onUngroup} disabled={!canUngroup} title="Ungroup selected items (Ctrl/⌘+Shift+G)">
            Ungroup
          </button>
        </div>
        {onAlign && nodes.length >= 2 && (
          <div className="selection-align-actions" role="group" aria-label="Align and distribute shapes">
            <button type="button" onClick={() => onAlign("left")} title="Align left" aria-label="Align left">
              <AlignStartVertical size={15} />
            </button>
            <button type="button" onClick={() => onAlign("center")} title="Align center" aria-label="Align center">
              <AlignCenterVertical size={15} />
            </button>
            <button type="button" onClick={() => onAlign("right")} title="Align right" aria-label="Align right">
              <AlignEndVertical size={15} />
            </button>
            <button type="button" onClick={() => onAlign("middle")} title="Align middle (horizontal centerline)" aria-label="Align middle">
              <AlignCenterHorizontal size={15} />
            </button>
            <button
              type="button"
              onClick={() => onAlign("distribute-h")}
              disabled={nodes.length < 3}
              title={nodes.length < 3 ? "Select 3+ shapes to distribute horizontally" : "Distribute horizontally"}
              aria-label="Distribute horizontally"
            >
              <AlignHorizontalSpaceAround size={15} />
            </button>
            <button
              type="button"
              onClick={() => onAlign("distribute-v")}
              disabled={nodes.length < 3}
              title={nodes.length < 3 ? "Select 3+ shapes to distribute vertically" : "Distribute vertically"}
              aria-label="Distribute vertically"
            >
              <AlignVerticalSpaceAround size={15} />
            </button>
          </div>
        )}
      </section>
      <section className="property-section">
        <span className="section-title">SHARED STROKE</span>
        <ColorField
          label="Stroke color"
          mixed={stroke.mixed}
          value={stroke.value}
          onChange={(value) => onChange({ stroke: value })}
        />
        {numericValue(
          strokeWidth.value,
          strokeWidth.mixed,
          "Stroke width",
          0.5,
          12,
          (value) => onChange({ strokeWidth: value }),
        )}
      </section>
      {nodes.length > 0 && (
        <>
          <section className="property-section">
            <span className="section-title">SHAPES</span>
            {fillableNodes.length > 0 && (
              <ColorField
                label="Fill color"
                mixed={fill.mixed}
                value={fill.value}
                onChange={(value) => onChange({ fill: value })}
              />
            )}
            {numericValue(width.value, width.mixed, "Width", 24, undefined, (value) => onChange({ width: value }))}
            {numericValue(height.value, height.mixed, "Height", 24, undefined, (value) => onChange({ height: value }))}
          </section>
          <section className="property-section">
            <span className="section-title">TEXT & FONT</span>
            {numericValue(fontSize.value, fontSize.mixed, "Font size", 10, 36, (value) => onChange({ fontSize: value }))}
            <label className="field-label spaced" htmlFor="multi-font-family">Font family</label>
            <select
              className="shape-kind"
              id="multi-font-family"
              aria-label="Shared font family"
              value={fontFamily.mixed ? "" : fontFamily.value ?? "Inter"}
              onChange={(event) => {
                if (isFontChoice(event.target.value)) onChange({ fontFamily: event.target.value });
              }}
            >
              {fontFamily.mixed && <option value="" disabled>Mixed values</option>}
              {fontOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <ColorField
              label="Text color"
              mixed={textColor.mixed}
              value={textColor.value}
              onChange={(value) => onChange({ textColor: value })}
            />
            <div className="text-style-buttons">
              <button
                className={`${fontWeight.value === "bold" && !fontWeight.mixed ? "selected" : ""} ${fontWeight.mixed ? "mixed" : ""}`.trim()}
                title={fontWeight.mixed ? "Mixed values · click to set all selected labels bold" : "Set all selected labels bold"}
                aria-label="Set all selected labels bold"
                aria-pressed={fontWeight.value === "bold" && !fontWeight.mixed}
                onClick={() => onChange({ fontWeight: !fontWeight.mixed && fontWeight.value === "bold" ? "normal" : "bold" })}
              >B</button>
              <button
                className={`${fontStyle.value === "italic" && !fontStyle.mixed ? "selected" : ""} ${fontStyle.mixed ? "mixed" : ""}`.trim()}
                title={fontStyle.mixed ? "Mixed values · click to set all selected labels italic" : "Set all selected labels italic"}
                aria-label="Set all selected labels italic"
                aria-pressed={fontStyle.value === "italic" && !fontStyle.mixed}
                onClick={() => onChange({ fontStyle: !fontStyle.mixed && fontStyle.value === "italic" ? "normal" : "italic" })}
              ><i>I</i></button>
              <button
                className={`${textDecoration.value === "underline" && !textDecoration.mixed ? "selected" : ""} ${textDecoration.mixed ? "mixed" : ""}`.trim()}
                title={textDecoration.mixed ? "Mixed values · click to underline all selected labels" : "Underline all selected labels"}
                aria-label="Underline all selected labels"
                aria-pressed={textDecoration.value === "underline" && !textDecoration.mixed}
                onClick={() => onChange({ textDecoration: !textDecoration.mixed && textDecoration.value === "underline" ? "none" : "underline" })}
              ><u>U</u></button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
