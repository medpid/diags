const allowedElements = new Set([
  "svg",
  "g",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "defs",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
  "title",
  "desc",
  "text",
  "tspan",
]);

const allowedAttributes = new Set([
  "xmlns",
  "width",
  "height",
  "viewBox",
  "preserveAspectRatio",
  "fill",
  "stroke",
  "color",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "fill-rule",
  "clip-rule",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "d",
  "x",
  "y",
  "x1",
  "x2",
  "y1",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "points",
  "transform",
  "id",
  "offset",
  "stop-color",
  "stop-opacity",
  "gradientUnits",
  "gradientTransform",
  "clipPathUnits",
  "maskUnits",
  "maskContentUnits",
  "font-family",
  "font-size",
  "font-weight",
  "text-anchor",
  "dominant-baseline",
  "style",
]);

const allowedStyleProperties = new Set([
  "fill",
  "stroke",
  "color",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "fill-rule",
  "clip-rule",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
]);

const drawableElements = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text"]);
const maxSvgLength = 256_000;
const svgNamespace = "http://www.w3.org/2000/svg";

function isSafeAttributeValue(name: string, value: string, ids: Set<string>) {
  const normalized = value.trim();
  if (/javascript:|data:|https?:|file:|expression\s*\(/i.test(normalized)) return false;
  const references = normalized.match(/url\(([^)]+)\)/gi) ?? [];
  if (references.some((reference) => {
    const match = /^url\(\s*#([A-Za-z0-9_.:-]+)\s*\)$/i.exec(reference);
    return !match || !ids.has(match[1]);
  })) return false;
  if (/url\s*\(/i.test(normalized) && references.length === 0) return false;
  if (name === "style") {
    return normalized.split(";").every((declaration) => {
      if (!declaration.trim()) return true;
      const separator = declaration.indexOf(":");
      if (separator < 1) return false;
      const property = declaration.slice(0, separator).trim().toLowerCase();
      const styleValue = declaration.slice(separator + 1).trim();
      return allowedStyleProperties.has(property) &&
        !/url\s*\(|javascript:|data:|https?:|file:|expression\s*\(/i.test(styleValue);
    });
  }
  return true;
}

function collectIds(element: Element, ids: Set<string>) {
  const id = element.getAttribute("id");
  if (id) ids.add(id);
  for (const child of Array.from(element.children)) collectIds(child, ids);
}

function cleanElement(element: Element, ids: Set<string>, drawableCount: { value: number }) {
  if (
    !allowedElements.has(element.localName) ||
    (element.namespaceURI !== null && element.namespaceURI !== "" && element.namespaceURI !== svgNamespace)
  ) {
    element.parentNode?.removeChild(element);
    return;
  }
  if (drawableElements.has(element.localName)) drawableCount.value += 1;
  for (const attribute of Array.from(element.attributes)) {
    if (
      !allowedAttributes.has(attribute.name) ||
      attribute.name.toLowerCase().startsWith("on") ||
      !isSafeAttributeValue(attribute.name, attribute.value, ids)
    ) {
      element.removeAttribute(attribute.name);
    }
  }
  for (const child of Array.from(element.children)) cleanElement(child, ids, drawableCount);
  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType !== 1 && child.nodeType !== 3) element.removeChild(child);
  }
}

export function sanitizeSvg(source: string) {
  if (source.length === 0 || source.length > maxSvgLength) {
    throw new Error("SVG files must be non-empty and no larger than 256 KB.");
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error("SVG documents with doctypes or entities are not supported.");
  if (typeof DOMParser === "undefined" || typeof XMLSerializer === "undefined") {
    throw new Error("SVG import is unavailable because this environment has no XML parser.");
  }

  let document: Document;
  try {
    document = new DOMParser().parseFromString(source, "image/svg+xml");
  } catch {
    throw new Error("The selected SVG is malformed.");
  }
  const root = document.documentElement;
  if (!root || root.localName !== "svg") {
    throw new Error("The selected file is not a valid SVG document.");
  }
  if (root.namespaceURI && root.namespaceURI !== svgNamespace) {
    throw new Error("The selected SVG uses an unsupported XML namespace.");
  }
  if (document.getElementsByTagName("parsererror").length > 0) {
    throw new Error("The selected SVG is malformed.");
  }

  const ids = new Set<string>();
  collectIds(root, ids);
  const drawableCount = { value: 0 };
  cleanElement(root, ids, drawableCount);
  if (drawableCount.value === 0) throw new Error("The SVG has no supported vector shapes.");

  if (!root.getAttribute("viewBox")) {
    const width = Number.parseFloat(root.getAttribute("width") ?? "");
    const height = Number.parseFloat(root.getAttribute("height") ?? "");
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new Error("SVG files must include a viewBox or positive width and height.");
    }
    root.setAttribute("viewBox", `0 0 ${width} ${height}`);
  }
  root.setAttribute("xmlns", svgNamespace);
  return new XMLSerializer().serializeToString(root);
}

function isChromaticColor(value: string) {
  const color = value.trim().toLowerCase();
  if (!color || /^(none|currentcolor|inherit|initial|unset|transparent|black|white|gray|grey|silver|darkgray|darkgrey|dimgray|dimgrey|gainsboro|lightgray|lightgrey|lightslategray|lightslategrey|slategray|slategrey)$/i.test(color) || color.startsWith("url(")) {
    return false;
  }
  const hex = /^#([\da-f]{3,8})$/i.exec(color)?.[1];
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    const expanded = hex.length <= 4 ? [...hex].slice(0, 3).map((part) => part + part) : [hex.slice(0, 2), hex.slice(2, 4), hex.slice(4, 6)];
    return !(expanded[0] === expanded[1] && expanded[1] === expanded[2]);
  }
  const rgb = /^rgba?\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)/i.exec(color);
  if (rgb) return !(rgb[1] === rgb[2] && rgb[2] === rgb[3]);
  const hsl = /^hsla?\(\s*[\d.]+(?:deg)?[, ]+([\d.]+)%/i.exec(color);
  if (hsl) return Number(hsl[1]) > 0;
  return /^[a-z]+$/i.test(color);
}

export function svgColorCount(svg: string) {
  const colors = new Set<string>();
  const add = (value: string) => {
    const normalized = value.trim().toLowerCase();
    if (isChromaticColor(normalized)) colors.add(normalized);
  };
  for (const match of svg.matchAll(/(?:fill|stroke|color|stop-color)\s*=\s*(["'])(.*?)\1/gi)) add(match[2]);
  for (const style of svg.matchAll(/style\s*=\s*(["'])(.*?)\1/gi)) {
    for (const paint of style[2].matchAll(/(?:^|;)\s*(?:fill|stroke|color)\s*:\s*([^;]+)/gi)) add(paint[1]);
  }
  return colors.size;
}

export function svgDataUri(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
