import { renderToStaticMarkup } from "react-dom/server";
import {
  Box,
  Cloud,
  Cpu,
  Database,
  Globe,
  HardDrive,
  Mail,
  Monitor,
  Network,
  Router,
  Server,
  Shield,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { DiagramNode } from "./types";
import { sanitizeSvg, svgColorCount } from "./svgSanitizer";

export interface IconAsset {
  id: string;
  name: string;
  pack: string;
  license: string;
  category?: string;
  attribution: string;
  source: string;
  licenseUrl?: string;
  authorUrl?: string;
  reusable?: boolean;
  colorCount?: number;
  svg: string;
}

export interface BuiltInIcon {
  id: string;
  name: string;
  category: string;
  icon: LucideIcon;
}

export interface PackMetadata {
  name: string;
  license: string;
  attribution: string;
  source: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const FAVORITES_STORAGE_KEY = "diagram-studio.icon-favorites.v1";
export const IMPORTS_STORAGE_KEY = "diagram-studio.icon-packs.v1";
export const CUSTOM_ICONS_STORAGE_KEY = "diagram-studio.custom-icons.v1";

export function safeExternalUrl(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

export const builtInIcons: BuiltInIcon[] = [
  { id: "lucide-cloud", name: "Cloud", category: "Infrastructure", icon: Cloud },
  { id: "lucide-server", name: "Server", category: "Infrastructure", icon: Server },
  { id: "lucide-database", name: "Database", category: "Data", icon: Database },
  { id: "lucide-network", name: "Network", category: "Infrastructure", icon: Network },
  { id: "lucide-router", name: "Router", category: "Infrastructure", icon: Router },
  { id: "lucide-shield", name: "Security", category: "Security", icon: Shield },
  { id: "lucide-cpu", name: "Compute", category: "Infrastructure", icon: Cpu },
  { id: "lucide-storage", name: "Storage", category: "Data", icon: HardDrive },
  { id: "lucide-monitor", name: "Monitor", category: "Devices", icon: Monitor },
  { id: "lucide-globe", name: "Internet", category: "Network", icon: Globe },
  { id: "lucide-box", name: "Container", category: "Infrastructure", icon: Box },
  { id: "lucide-mail", name: "Email", category: "Communication", icon: Mail },
];

export const officialPackSources = [
  {
    name: "AWS",
    terms: "AWS architecture icon assets for diagrams (not bundled).",
    url: "https://aws.amazon.com/architecture/icons/",
  },
  {
    name: "Azure",
    terms: "Microsoft Azure icons for architecture diagrams and docs (not bundled).",
    url: "https://learn.microsoft.com/en-us/azure/architecture/icons/",
  },
  {
    name: "GCP",
    terms: "Google Cloud architecture icons (not bundled).",
    url: "https://cloud.google.com/icons",
  },
  {
    name: "Kubernetes",
    terms: "Cloud Native Computing Foundation icons (Apache-2.0, not bundled).",
    url: "https://github.com/kubernetes/community/tree/master/icons",
  },
  {
    name: "IBM",
    terms: "IBM Cloud architecture icon library (not bundled).",
    url: "https://www.ibm.com/cloud/architecture/architectures/icon-library",
  },
  {
    name: "Cisco",
    terms: "Cisco network topology icons (not bundled).",
    url: "https://www.cisco.com/c/en/us/about/brand-center/network-topology-icons.html",
  },
  {
    name: "Oracle",
    terms: "Oracle Cloud Infrastructure diagram icons (not bundled).",
    url: "https://docs.oracle.com/en-us/iaas/Content/General/Reference/graphicsfordiagrams.htm",
  },
  {
    name: "VMware",
    terms: "Broadcom / VMware architecture icons (not bundled).",
    url: "https://www.vmware.com/resources/icons.html",
  },
  {
    name: "OpenStack",
    terms: "OpenInfra Foundation icons (Apache-2.0, not bundled).",
    url: "https://www.openstack.org/brand/",
  },
  {
    name: "SAP",
    terms: "SAP BTP solution diagram icons (not bundled).",
    url: "https://github.com/SAP/btp-solution-diagrams",
  },
];

export function iconToSvg(Icon: LucideIcon) {
  return renderToStaticMarkup(<Icon width={64} height={64} strokeWidth={1.6} />);
}

export function searchCatalog<T extends Pick<IconAsset, "name" | "pack" | "license"> & Partial<Pick<IconAsset, "category" | "attribution">>>(
  items: T[],
  query: string,
  favoritesOnly: boolean,
  favorites: Set<string>,
): T[] {
  const search = query.trim().toLocaleLowerCase();
  return items.filter((item) => {
    const id = "id" in item && typeof item.id === "string" ? item.id : "";
    if (favoritesOnly && !favorites.has(id)) return false;
    return !search || `${item.name} ${item.pack} ${item.license} ${item.category ?? ""} ${item.attribution ?? ""}`.toLocaleLowerCase().includes(search);
  });
}

export function loadFavorites(storage: StorageLike) {
  try {
    const value = storage.getItem(FAVORITES_STORAGE_KEY);
    if (value === null) return { favorites: new Set<string>(), error: "" };
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === "string")) {
      throw new Error("Favorites data has an unsupported format.");
    }
    return { favorites: new Set(parsed), error: "" };
  } catch (error) {
    return {
      favorites: new Set<string>(),
      error: error instanceof Error ? error.message : "Could not load saved favorites.",
    };
  }
}

export function saveFavorites(storage: StorageLike, favorites: Set<string>) {
  storage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...favorites]));
}

export function loadImportedAssets(storage: StorageLike) {
  try {
    const value = storage.getItem(IMPORTS_STORAGE_KEY);
    if (value === null) return { assets: [] as IconAsset[], error: "" };
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) throw new Error("Imported pack data has an unsupported format.");
    const assets = parsed.map((candidate): IconAsset => {
      if (
        !candidate ||
        typeof candidate !== "object" ||
        typeof candidate.id !== "string" ||
        typeof candidate.name !== "string" ||
        typeof candidate.pack !== "string" ||
        typeof candidate.license !== "string" ||
        typeof candidate.attribution !== "string" ||
        typeof candidate.source !== "string" ||
        typeof candidate.svg !== "string"
      ) {
        throw new Error("An imported icon is missing required pack or license metadata.");
      }
      if (candidate.source && !/^https:\/\//i.test(candidate.source)) {
        throw new Error("An imported icon pack contains a non-HTTPS source link.");
      }
      const svg = sanitizeSvg(candidate.svg);
      return { ...candidate, svg, colorCount: svgColorCount(svg) };
    });
    return { assets, error: "" };
  } catch (error) {
    return {
      assets: [] as IconAsset[],
      error: error instanceof Error ? error.message : "Could not load imported icon packs.",
    };
  }
}

export async function importSvgFiles(
  files: Array<{ name: string; text(): Promise<string> }>,
  metadata: PackMetadata,
): Promise<IconAsset[]> {
  if (!metadata.name.trim() || !metadata.license.trim()) {
    throw new Error("Enter a pack name and license or usage terms before importing.");
  }
  if (files.length === 0 || files.length > 300) {
    throw new Error("Select between 1 and 300 SVG files from the extracted icon pack.");
  }
  if (metadata.source && !/^https:\/\//i.test(metadata.source)) {
    throw new Error("Source links must use HTTPS.");
  }

  const assets: IconAsset[] = [];
  let totalSize = 0;
  for (const file of files) {
    if (!file.name.toLowerCase().endsWith(".svg")) continue;
    const source = await file.text();
    totalSize += source.length;
    if (source.length > 256_000 || totalSize > 2_500_000) {
      throw new Error("The selected SVG pack is too large (maximum 256 KB per icon and 2.5 MB total).");
    }
    const svg = sanitizeSvg(source);
    const colorCount = svgColorCount(svg);
    const baseName = file.name.replace(/\.svg$/i, "").replace(/[_-]+/g, " ").trim();
    if (!baseName) throw new Error(`Could not determine an icon name from "${file.name}".`);
    const id = `import-${crypto.randomUUID()}`;
    assets.push({
      id,
      name: baseName,
      pack: metadata.name.trim(),
      license: metadata.license.trim(),
      attribution: metadata.attribution.trim(),
      source: metadata.source.trim(),
      colorCount,
      svg,
    });
  }
  if (assets.length === 0) throw new Error("No SVG files were selected.");
  return assets;
}

export function groupAssetsByPack(assets: IconAsset[]): { pack: string; assets: IconAsset[] }[] {
  const groups = new Map<string, IconAsset[]>();
  for (const asset of assets) {
    const key = asset.pack.trim() || "Imported";
    const list = groups.get(key) ?? [];
    list.push(asset);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([pack, items]) => ({ pack, assets: items }));
}

export interface CustomIconAsset extends IconAsset {
  customCategory?: string;
}

export function groupCustomIconsByCategory(assets: CustomIconAsset[]): { category: string; assets: CustomIconAsset[] }[] {
  const groups = new Map<string, CustomIconAsset[]>();
  for (const asset of assets) {
    const key = asset.customCategory?.trim() || "Custom";
    const list = groups.get(key) ?? [];
    list.push(asset);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, items]) => ({ category, assets: items }));
}

export function loadCustomIcons(storage: StorageLike): CustomIconAsset[] {
  try {
    const raw = storage.getItem(CUSTOM_ICONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is CustomIconAsset =>
      Boolean(item && typeof item === "object" && typeof item.id === "string" && typeof item.name === "string" && typeof item.svg === "string"),
    ).map((item) => ({ ...item, svg: sanitizeSvg(item.svg) }));
  } catch {
    return [];
  }
}

export function saveCustomIconAsset(storage: StorageLike, asset: IconAsset, categoryName = "Custom"): CustomIconAsset[] {
  const existing = loadCustomIcons(storage);
  const customCategory = categoryName.trim() || "Custom";
  const alreadySaved = existing.some(
    (item) => item.name === asset.name && item.pack === asset.pack && (item.customCategory ?? "Custom") === customCategory,
  );
  if (alreadySaved) return existing;
  const next: CustomIconAsset[] = [
    {
      ...asset,
      id: `custom-${asset.id}-${Date.now()}`,
      customCategory,
      svg: sanitizeSvg(asset.svg),
    },
    ...existing,
  ];
  try {
    storage.setItem(CUSTOM_ICONS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly.
  }
  return next;
}

export function saveCustomIconFromNode(storage: StorageLike, node: DiagramNode): CustomIconAsset[] {
  if (node.type !== "icon" || !node.iconSvg) return loadCustomIcons(storage);
  return saveCustomIconAsset(storage, {
    id: node.id,
    name: node.text.trim() || "Icon",
    pack: node.iconPack?.trim() || "Custom",
    license: node.iconLicense ?? "See source terms",
    attribution: node.iconAttribution ?? "",
    source: node.iconSource ?? "",
    colorCount: svgColorCount(node.iconSvg),
    svg: sanitizeSvg(node.iconSvg),
  }, "Custom");
}

export function createIconNode(asset: IconAsset, x: number, y: number, id: string): DiagramNode {
  return {
    id,
    type: "icon",
    x: x - 48,
    y: y - 52,
    width: 96,
    height: 104,
    text: asset.name,
    fill: "transparent",
    stroke: "#66758b",
    strokeWidth: 1.5,
    strokeEnabled: false,
    fontSize: 12,
    iconSvg: sanitizeSvg(asset.svg),
    iconPack: asset.pack,
    iconLicense: asset.license,
    iconAttribution: asset.attribution,
    iconSource: asset.source,
    iconLicenseSource: asset.licenseUrl ?? "",
    iconAuthorUrl: asset.authorUrl ?? asset.source,
  };
}
