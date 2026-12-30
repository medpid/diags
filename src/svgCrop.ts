export interface IconCrop {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const DEFAULT_ICON_CROP: IconCrop = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

export function hasIconCrop(crop?: IconCrop): boolean {
  if (!crop) return false;
  return crop.top > 0 || crop.right > 0 || crop.bottom > 0 || crop.left > 0;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(45, Math.max(0, Math.round(value)));
}

/**
 * Non-destructively crops an SVG by adjusting its root viewBox according to
 * percentage insets (0-45% per side) relative to the original SVG viewBox.
 */
export function cropSvgViewBox(originalSvg: string, crop: IconCrop): string {
  const top = clampPercent(crop.top);
  const right = clampPercent(crop.right);
  const bottom = clampPercent(crop.bottom);
  const left = clampPercent(crop.left);

  if (top === 0 && right === 0 && bottom === 0 && left === 0) {
    return originalSvg;
  }

  const openTagMatch = originalSvg.match(/<svg\b[^>]*>/i);
  if (!openTagMatch) return originalSvg;
  const openTag = openTagMatch[0];

  let vx = 0;
  let vy = 0;
  let vw = 0;
  let vh = 0;

  const viewBoxMatch = openTag.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
  if (viewBoxMatch) {
    const parts = viewBoxMatch[1].trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
      [vx, vy, vw, vh] = parts;
    }
  }

  if (vw <= 0 || vh <= 0) {
    const wMatch = openTag.match(/\bwidth\s*=\s*["']([\d.]+)/i);
    const hMatch = openTag.match(/\bheight\s*=\s*["']([\d.]+)/i);
    const w = wMatch ? Number(wMatch[1]) : 0;
    const h = hMatch ? Number(hMatch[1]) : 0;
    if (w > 0 && h > 0) {
      vx = 0;
      vy = 0;
      vw = w;
      vh = h;
    } else {
      return originalSvg;
    }
  }

  const nextX = vx + (vw * left) / 100;
  const nextY = vy + (vh * top) / 100;
  const nextW = Math.max(vw * 0.05, vw * (1 - (left + right) / 100));
  const nextH = Math.max(vh * 0.05, vh * (1 - (top + bottom) / 100));
  const nextViewBox = `${Number(nextX.toFixed(2))} ${Number(nextY.toFixed(2))} ${Number(nextW.toFixed(2))} ${Number(nextH.toFixed(2))}`;

  let nextOpenTag: string;
  if (viewBoxMatch) {
    nextOpenTag = openTag.replace(/\bviewBox\s*=\s*["'][^"']+["']/i, `viewBox="${nextViewBox}"`);
  } else {
    nextOpenTag = openTag.replace(/<svg\b/i, `<svg viewBox="${nextViewBox}"`);
  }

  return originalSvg.slice(0, openTagMatch.index!) + nextOpenTag + originalSvg.slice(openTagMatch.index! + openTag.length);
}
