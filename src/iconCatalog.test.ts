import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { Database } from "lucide-react";
import {
  builtInIcons,
  createIconNode,
  iconToSvg,
  importSvgFiles,
  loadFavorites,
  loadImportedAssets,
  saveFavorites,
  searchCatalog,
  FAVORITES_STORAGE_KEY,
  safeExternalUrl,
} from "./iconCatalog";
import type { StorageLike } from "./iconCatalog";
import { IconBorderControls, IconCaptionField } from "./IconInspectorControls";
import type { DiagramNode } from "./types";
import { sanitizeSvg, svgColorCount } from "./svgSanitizer";
import {
  loadFavoriteWebIcons,
  searchWebIcons,
  FAVORITED_WEB_ICONS_KEY,
} from "./webIconSearch";

Object.defineProperty(globalThis, "DOMParser", { configurable: true, value: DOMParser });
Object.defineProperty(globalThis, "XMLSerializer", { configurable: true, value: XMLSerializer });

class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

test("catalog search matches names, packs, and licenses and filters favorites", () => {
  const items = [
    { id: "database", name: "Database", pack: "Lucide", license: "ISC" },
    { id: "azure-vm", name: "Virtual machine", pack: "Azure", license: "Terms" },
  ];
  assert.deepEqual(searchCatalog(items, "azure", false, new Set()), [items[1]]);
  assert.deepEqual(searchCatalog(items, "", true, new Set(["database"])), [items[0]]);
  assert.deepEqual(searchCatalog(items, "Apache", false, new Set()), []);
  assert.equal(searchCatalog([{ ...items[0], attribution: "Open diagrams" }], "open diagrams", false, new Set()).length, 1);
  assert.equal(safeExternalUrl("https://example.com/license"), "https://example.com/license");
  assert.equal(safeExternalUrl("javascript:alert(1)"), "");
  assert.equal(safeExternalUrl("http://example.com"), "");
});

test("imported packs persist license metadata and sanitize stored SVGs", () => {
  const storage = new MemoryStorage();
  storage.setItem("diagram-studio.icon-packs.v1", JSON.stringify([{
    id: "local-1",
    name: "Compute",
    pack: "Example",
    license: "MIT",
    attribution: "Example Authors",
    source: "https://example.com",
    svg: '<svg viewBox="0 0 1 1"><path d="M0 0" onclick="bad()"/></svg>',
  }]));
  const result = loadImportedAssets(storage);
  assert.equal(result.error, "");
  assert.equal(result.assets[0].license, "MIT");
  assert.doesNotMatch(result.assets[0].svg, /onclick/);
});

test("favorites persist and malformed storage is reported", () => {
  const storage = new MemoryStorage();
  saveFavorites(storage, new Set(["lucide-cloud", "local-server"]));
  assert.equal(storage.getItem(FAVORITES_STORAGE_KEY), '["lucide-cloud","local-server"]');
  assert.deepEqual([...loadFavorites(storage).favorites], ["lucide-cloud", "local-server"]);

  storage.setItem(FAVORITES_STORAGE_KEY, '{"invalid":true}');
  assert.match(loadFavorites(storage).error, /unsupported format/i);
});

test("SVG sanitizer removes executable and external content while preserving shapes", () => {
  const svg = sanitizeSvg(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" onclick="alert(1)"><script>alert(1)</script><path d="M2 2h20" stroke="#111" onload="alert(2)"/><image href="https://example.com/image.svg"/></svg>',
  );
  assert.match(svg, /<path/);
  assert.doesNotMatch(svg, /script|onclick|onload|https:\/\/|<image/i);
  assert.throws(() => sanitizeSvg('<!DOCTYPE svg [<!ENTITY x "bad">]><svg viewBox="0 0 1 1"><path d="M0 0"/></svg>'), /doctypes or entities/i);
  assert.throws(() => sanitizeSvg("<not-svg/>"), /not a valid SVG/i);
  assert.throws(() => sanitizeSvg('<svg xmlns="urn:external" viewBox="0 0 1 1"><path d="M0 0"/></svg>'), /namespace/i);
  const coloredSvg = sanitizeSvg('<svg viewBox="0 0 2 1"><path fill="#252f3e" d="M0 0"/><path fill="#f90" d="M1 0"/></svg>');
  assert.match(coloredSvg, /fill="#252f3e"/);
  assert.match(coloredSvg, /fill="#f90"/);
  assert.equal(svgColorCount(coloredSvg), 2);
  assert.equal(svgColorCount('<svg><path fill="currentColor"/><path fill="#000"/></svg>'), 0);
});

test("SVG import validates license metadata and sanitizes local files", async () => {
  const files = [{
    name: "cloud_service.svg",
    async text() { return '<svg viewBox="0 0 24 24"><path d="M1 1" fill="#123" onmouseover="bad()"/></svg>'; },
  }];
  const imported = await importSvgFiles(files, {
    name: "Example pack",
    license: "MIT",
    attribution: "Example authors",
    source: "https://example.com/icons",
  });
  assert.equal(imported.length, 1);
  assert.equal(imported[0].name, "cloud service");
  assert.equal(imported[0].license, "MIT");
  assert.doesNotMatch(imported[0].svg, /onmouseover/);
  await assert.rejects(importSvgFiles(files, { name: "Pack", license: "", attribution: "", source: "" }), /license or usage terms/i);
  await assert.rejects(importSvgFiles(files, { name: "Pack", license: "MIT", attribution: "", source: "http://example.com" }), /HTTPS/i);
});

test("a built-in catalog icon becomes a sanitized, persistable diagram node", () => {
  assert.ok(builtInIcons.some((icon) => icon.id === "lucide-database"));
  const node = createIconNode({
    id: "lucide-database",
    name: "Database",
    pack: "Lucide",
    license: "ISC",
    attribution: "Lucide Icons and Contributors",
    source: "https://lucide.dev/license",
    svg: iconToSvg(Database),
  }, 300, 220, "icon-test");
  assert.equal(node.type, "icon");
  assert.equal(node.x, 252);
  assert.equal(node.y, 168);
  assert.equal(node.iconLicense, "ISC");
  assert.ok(node.iconSvg?.includes("<svg"));
  assert.doesNotMatch(node.iconSvg ?? "", /script|onload|href=/i);
});

test("icon inspector renders editable caption and border controls", () => {
  const node = createIconNode({
    id: "lucide-database",
    name: "Database",
    pack: "Lucide",
    license: "ISC",
    attribution: "Lucide Icons and Contributors",
    source: "https://lucide.dev/license",
    svg: iconToSvg(Database),
  }, 300, 220, "icon-inspector");
  const html = renderToStaticMarkup(createElement("section", null,
    createElement(IconCaptionField, { value: node.text, onChange: () => undefined }),
    createElement(IconBorderControls, {
      node: { ...node, strokeEnabled: true, stroke: "#123abc", strokeWidth: 2.5 },
      onChange: () => undefined,
    }),
  ));

  assert.match(html, /<textarea id="icon-caption" aria-label="Icon caption" rows="2">Database<\/textarea>/);
  assert.match(html, /<label for="icon-border-enabled">Show border<\/label>/);
  assert.match(html, /id="icon-border-enabled" type="checkbox" aria-label="Enable icon border" checked=""/);
  assert.match(html, /id="icon-border-color" type="color" aria-label="Icon border color" value="#123abc"/);
  assert.match(html, /id="icon-border-thickness" type="number" min="0.5" max="12" step="0.5" aria-label="Icon border thickness" value="2.5"/);
});

test("edited icon caption and border settings survive save-load without changing source metadata", () => {
  const source = createIconNode({
    id: "lucide-database",
    name: "Database",
    pack: "Lucide",
    license: "ISC",
    attribution: "Lucide Icons and Contributors",
    source: "https://lucide.dev/license",
    svg: iconToSvg(Database),
  }, 300, 220, "icon-save-load");
  const edited = {
    ...source,
    text: "Production data",
    strokeEnabled: true,
    stroke: "#123abc",
    strokeWidth: 3,
  };
  const loaded = JSON.parse(JSON.stringify(edited)) as DiagramNode;

  assert.equal(loaded.text, "Production data");
  assert.equal(loaded.strokeEnabled, true);
  assert.equal(loaded.stroke, "#123abc");
  assert.equal(loaded.strokeWidth, 3);
  assert.equal(loaded.iconSvg, source.iconSvg);
  assert.equal(loaded.iconPack, source.iconPack);
  assert.equal(loaded.iconLicense, source.iconLicense);
  assert.equal(loaded.iconAttribution, source.iconAttribution);
  assert.equal(loaded.iconSource, source.iconSource);
  assert.equal(loaded.iconLicenseSource, source.iconLicenseSource);
});

test("live web search fetches grouped icon sets with verified catalog license metadata", async () => {
  const requests: string[] = [];
  const fetcher = async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    requests.push(url.href);
    if (url.pathname === "/search") {
      return new Response(JSON.stringify({
        icons: ["mdi:cloud", "unlisted:cloud"],
        collections: {
          mdi: {
            name: "Material Design Icons",
            category: "Material",
            author: { name: "Pictogrammers", url: "https://github.com/Templarian/MaterialDesign" },
            license: { title: "Apache 2.0", spdx: "Apache-2.0", url: "https://example.com/license" },
          },
        },
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      width: 24,
      height: 24,
      icons: {
        cloud: { body: '<path d="M1 1" onclick="bad()"/>' },
      },
    }), { status: 200 });
  };

  const result = await searchWebIcons(" cloud ", fetcher);
  assert.equal(result.failedCollections, 0);
  assert.equal(result.assets.length, 2);
  assert.equal(result.assets[0].name, "Cloud");
  assert.equal(result.assets[0].pack, "Material Design Icons");
  assert.equal(result.assets[0].license, "Apache 2.0 (Apache-2.0)");
  assert.equal(result.assets[0].attribution, "Pictogrammers");
  assert.equal(result.assets[0].reusable, true);
  assert.doesNotMatch(result.assets[0].svg, /onclick/);
  assert.equal(result.assets[1].reusable, false);
  assert.equal(result.assets[1].license, "License not supplied");
  assert.equal(requests.length, 3);
  assert.ok(requests.some((url) => url.includes("/mdi.json?icons=cloud")));
});

test("live color icon results retain real source colors for color-only filtering", async () => {
  const fetcher = async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === "/search") {
      return new Response(JSON.stringify({
        icons: ["logos:aws"],
        collections: {
          logos: {
            name: "SVG Logos",
            category: "Logos",
            palette: true,
            author: { name: "Gil Barbara", url: "https://github.com/gilbarbara/logos" },
            license: { title: "CC0", spdx: "CC0-1.0", url: "https://example.com/logos-license" },
          },
        },
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      width: 256,
      height: 153,
      icons: {
        aws: { body: '<path fill="#252f3e" d="M0 0h1"/><path fill="#f90" d="M1 0h1"/>' },
      },
    }), { status: 200 });
  };
  const result = await searchWebIcons("aws", fetcher);
  assert.equal(result.assets.length, 1);
  assert.equal(result.assets[0].id, "iconify:logos:aws");
  assert.equal(result.assets[0].colorCount, 2);
  assert.match(result.assets[0].svg, /fill="#252f3e"/);
  assert.match(result.assets[0].svg, /fill="#f90"/);
  assert.equal(result.assets[0].license, "CC0 (CC0-1.0)");
});

test("web search handles short queries, service failures, and unavailable icon collections", async () => {
  let requestCount = 0;
  const fetcher = async () => {
    requestCount += 1;
    return new Response("unavailable", { status: 503 });
  };
  assert.deepEqual(await searchWebIcons("a", fetcher), { assets: [], failedCollections: 0, hasMore: false });
  assert.equal(requestCount, 0);
  await assert.rejects(searchWebIcons("cloud", fetcher), /HTTP 503/);

  const fetchSearchAndFailCollection = async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === "/search") {
      return new Response(JSON.stringify({
        icons: ["mdi:cloud"],
        collections: { mdi: { license: { title: "MIT", spdx: "MIT" } } },
      }), { status: 200 });
    }
    return new Response("temporary failure", { status: 502 });
  };
  await assert.rejects(searchWebIcons("cloud", fetchSearchAndFailCollection), /HTTP 502/);
});

test("live search requests up to 128 icons without triggering unsupported pagination", async () => {
  let searchUrl: URL | undefined;
  const fetcher = async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === "/search") {
      searchUrl = url;
      const icons = Array.from({ length: 128 }, (_, index) => `mdi:cloud-${index}`);
      return new Response(JSON.stringify({
        icons,
        collections: { mdi: { name: "Material Design Icons", license: { title: "MIT", spdx: "MIT" } } },
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      width: 24,
      height: 24,
      icons: Object.fromEntries(Array.from({ length: 128 }, (_, index) => [`cloud-${index}`, { body: '<path d="M1 1"/>' }])),
    }), { status: 200 });
  };
  const result = await searchWebIcons("cloud", fetcher);
  assert.equal(searchUrl?.searchParams.get("limit"), "128");
  assert.equal(searchUrl?.searchParams.get("start"), null);
  assert.equal(result.assets.length, 128);
  assert.equal(result.hasMore, false);
});

test("favorited live web icons persist license and source metadata safely", () => {
  const storage = new MemoryStorage();
  storage.setItem(FAVORITED_WEB_ICONS_KEY, JSON.stringify([{
    id: "iconify:mdi:cloud",
    name: "Cloud",
    pack: "Material Design Icons",
    license: "Apache 2.0 (Apache-2.0)",
    attribution: "Pictogrammers",
    source: "https://github.com/Templarian/MaterialDesign",
    licenseUrl: "https://example.com/license",
    authorUrl: "https://github.com/Templarian/MaterialDesign",
    reusable: true,
    svg: '<svg viewBox="0 0 24 24"><path d="M1 1"/></svg>',
  }]));
  const loaded = loadFavoriteWebIcons(storage);
  assert.equal(loaded.error, "");
  assert.equal(loaded.assets[0].id, "iconify:mdi:cloud");
  assert.equal(loaded.assets[0].license, "Apache 2.0 (Apache-2.0)");
  assert.throws(() => {
    storage.setItem(FAVORITED_WEB_ICONS_KEY, JSON.stringify([{
      id: "iconify:bad",
      name: "Bad",
      pack: "Bad",
      license: "MIT",
      attribution: "",
      source: "javascript:alert(1)",
      licenseUrl: "",
      authorUrl: "",
      reusable: true,
      svg: '<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>',
    }]));
    const invalid = loadFavoriteWebIcons(storage);
    if (invalid.error) throw new Error(invalid.error);
  }, /invalid source URL/i);
});
