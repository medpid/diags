import { iconBorderColor } from "./diagram";
import { cropSvgViewBox, DEFAULT_ICON_CROP, hasIconCrop, type IconCrop } from "./svgCrop";
import type { DiagramNode } from "./types";

export function IconCaptionField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <>
      <label className="field-label" htmlFor="icon-caption">Icon caption</label>
      <textarea
        id="icon-caption"
        aria-label="Icon caption"
        value={value}
        rows={2}
        onChange={(event) => onChange(event.target.value)}
      />
    </>
  );
}

export function IconBorderControls({
  node,
  onChange,
}: {
  node: Pick<DiagramNode, "strokeEnabled" | "stroke" | "strokeWidth">;
  onChange: (patch: Partial<DiagramNode>) => void;
}) {
  return (
    <>
      <div className="field-row icon-border-toggle">
        <label htmlFor="icon-border-enabled">Show border</label>
        <input
          id="icon-border-enabled"
          type="checkbox"
          aria-label="Enable icon border"
          checked={node.strokeEnabled === true}
          onChange={(event) =>
            onChange({
              strokeEnabled: event.target.checked,
              ...(event.target.checked ? { stroke: iconBorderColor(node.stroke) } : {}),
            })
          }
        />
      </div>
      <div className="color-row">
        <div>
          <label className="field-label" htmlFor="icon-border-color">Border color</label>
          <small>Outline color</small>
        </div>
        <label className="color-swatch">
          <input
            id="icon-border-color"
            type="color"
            aria-label="Icon border color"
            value={iconBorderColor(node.stroke)}
            onChange={(event) => onChange({ stroke: event.target.value })}
          />
          <span style={{ backgroundColor: iconBorderColor(node.stroke) }} />
        </label>
      </div>
      <div className="field-row">
        <label htmlFor="icon-border-thickness">Border thickness</label>
        <div className="number-control">
          <input
            id="icon-border-thickness"
            type="number"
            min="0.5"
            max="12"
            step="0.5"
            aria-label="Icon border thickness"
            value={node.strokeWidth}
            onChange={(event) =>
              onChange({ strokeWidth: Math.min(12, Math.max(0.5, Number(event.target.value) || 0.5)) })
            }
          />
          <span>pt</span>
        </div>
      </div>
    </>
  );
}

export function IconCropControls({
  node,
  onChange,
}: {
  node: Pick<DiagramNode, "iconSvg" | "iconOriginalSvg" | "iconCrop">;
  onChange: (patch: Partial<DiagramNode>) => void;
}) {
  const crop: IconCrop = node.iconCrop ?? DEFAULT_ICON_CROP;
  const baseSvg = node.iconOriginalSvg ?? node.iconSvg ?? "";
  const isCropped = hasIconCrop(crop);

  function updateSide(side: keyof IconCrop, rawValue: number) {
    const value = Math.min(45, Math.max(0, Math.round(rawValue) || 0));
    const nextCrop: IconCrop = { ...crop, [side]: value };
    onChange({
      iconOriginalSvg: baseSvg,
      iconCrop: nextCrop,
      iconSvg: cropSvgViewBox(baseSvg, nextCrop),
    });
  }

  function resetCrop() {
    onChange({
      iconCrop: DEFAULT_ICON_CROP,
      iconSvg: baseSvg,
      iconOriginalSvg: undefined,
    });
  }

  return (
    <div className="icon-crop-section">
      <div className="icon-crop-header">
        <span className="field-label spaced">Crop</span>
        {isCropped && (
          <button type="button" className="icon-crop-reset" onClick={resetCrop}>
            Reset
          </button>
        )}
      </div>
      <div className="icon-crop-grid">
        {(["top", "bottom", "left", "right"] as const).map((side) => (
          <label key={side} className="icon-crop-field">
            <span>{side[0].toUpperCase() + side.slice(1)}</span>
            <input
              type="range"
              min={0}
              max={45}
              step={1}
              aria-label={`Crop ${side}`}
              value={crop[side]}
              onChange={(event) => updateSide(side, Number(event.target.value))}
            />
            <small>{crop[side]}%</small>
          </label>
        ))}
      </div>
    </div>
  );
}
