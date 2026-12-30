import type { IconAsset, StorageLike } from "./iconCatalog";
import { sanitizeSvg, svgColorCount } from "./svgSanitizer";

interface IconifyLicense {
  title?: unknown;
  spdx?: unknown;
  url?: unknown;
}

interface IconifyCollection {
  name?: unknown;
  category?: unknown;
  author?: { name?: unknown; url?: unknown };
  license?: IconifyLicense;
}

interface IconifySearchResponse {
  icons?: unknown;
  collections?: Record<string, IconifyCollection>;
  total?: unknown;
}

interface IconifyIconDataResponse {
  width?: unknown;
  height?: unknown;
  icons?: Record<string, { body?: unknown } | undefined>;
}

export interface WebIconAsset extends IconAsset {
  licenseUrl: string;
  authorUrl: string;
  reusable: boolean;
  colorCount: number;
}

export interface WebIconSearchResult {
  assets: WebIconAsset[];
  failedCollections: number;
  hasMore: boolean;
}

type Fetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const iconifyApi = "https://api.iconify.design";
const iconIdentifier = /^([a-z0-9-]+):([a-z0-9-]+)$/i;
const pageSize = 128;
export const FAVORITED_WEB_ICONS_KEY = "diagram-studio.web-icon-favorites.v1";

function safeHttpsUrl(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

async function fetchJson<T>(fetcher: Fetcher, url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetcher(url, { signal });
  if (!response.ok) throw new Error(`Icon search service returned HTTP ${response.status}.`);
  return response.json() as Promise<T>;
}

export async function searchWebIcons(
  query: string,
  fetcher: Fetcher = fetch,
  signal?: AbortSignal,
  start = 0,
): Promise<WebIconSearchResult> {
  const normalizedQuery = query.trim();
  if (normalizedQuery.length < 2) return { assets: [], failedCollections: 0, hasMore: false };

  const searchUrl = new URL(`${iconifyApi}/search`);
  searchUrl.searchParams.set("query", normalizedQuery.slice(0, 100));
  searchUrl.searchParams.set("limit", String(pageSize));
  if (start > 0) searchUrl.searchParams.set("start", String(start));
  const result = await fetchJson<IconifySearchResponse>(fetcher, searchUrl.href, signal);
  if (!Array.isArray(result.icons)) throw new Error("Icon search returned an unsupported response.");

  const matches = result.icons
    .filter((name): name is string => typeof name === "string")
    .map((fullName) => {
      const parsed = iconIdentifier.exec(fullName);
      if (!parsed) return null;
      const [, prefix, name] = parsed;
      const collection = result.collections?.[prefix];
      const license = collection?.license;
      const licenseTitle = typeof license?.title === "string" ? license.title.trim() : "";
      const spdx = typeof license?.spdx === "string" ? license.spdx.trim() : "";
      const author = typeof collection?.author?.name === "string" ? collection.author.name.trim() : "";
      return {
        fullName,
        prefix,
        name,
        collection,
        licenseTitle,
        spdx,
        author,
        licenseUrl: safeHttpsUrl(license?.url),
        authorUrl: safeHttpsUrl(collection?.author?.url),
      };
    })
    .filter((match): match is NonNullable<typeof match> => match !== null)
    .slice(0, pageSize);

  const byPrefix = new Map<string, typeof matches>();
  for (const match of matches) {
    const group = byPrefix.get(match.prefix) ?? [];
    group.push(match);
    byPrefix.set(match.prefix, group);
  }

  const collectionRequests = await Promise.allSettled([...byPrefix.entries()].map(async ([prefix, group]) => {
    const iconsUrl = new URL(`${iconifyApi}/${encodeURIComponent(prefix)}.json`);
    iconsUrl.searchParams.set("icons", group.map((item) => item.name).join(","));
    const data = await fetchJson<IconifyIconDataResponse>(fetcher, iconsUrl.href, signal);
    return group.flatMap((item): WebIconAsset[] => {
      const iconData = data.icons?.[item.name];
      if (!iconData || typeof iconData.body !== "string") return [];
      const width = Number(data.width);
      const height = Number(data.height);
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || width > 10000 || height > 10000) {
        return [];
      }
      let svg: string;
      try {
        svg = sanitizeSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${iconData.body}</svg>`);
      } catch {
        return [];
      }
      const collectionName = typeof item.collection?.name === "string" ? item.collection.name : item.prefix;
      const category = typeof item.collection?.category === "string" ? item.collection.category : "";
      const title = item.licenseTitle || item.spdx;
      const license = title
        ? item.spdx && item.spdx !== item.licenseTitle ? `${title} (${item.spdx})` : title
        : "License not supplied";
      const displayName = item.name.replace(/[-_]+/g, " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
      return [{
        id: `iconify:${item.fullName}`,
        name: displayName,
        pack: collectionName,
        category,
        license,
        attribution: item.author,
        source: item.authorUrl,
        licenseUrl: item.licenseUrl,
        authorUrl: item.authorUrl,
        colorCount: svgColorCount(svg),
        svg,
        reusable: Boolean(title),
      }];
    });
  }));
  const fulfilled = collectionRequests.filter((result) => result.status === "fulfilled");
  if (collectionRequests.length > 0 && fulfilled.length === 0) {
    const failure = collectionRequests.find((result) => result.status === "rejected");
    if (failure?.status === "rejected") throw failure.reason;
  }
  return {
    assets: fulfilled.flatMap((result) => result.value),
    failedCollections: collectionRequests.length - fulfilled.length,
    hasMore: false,
  };
}

export function loadFavoriteWebIcons(storage: StorageLike) {
  try {
    const value = storage.getItem(FAVORITED_WEB_ICONS_KEY);
    if (value === null) return { assets: [] as WebIconAsset[], error: "" };
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) throw new Error("Saved web icon favorites have an unsupported format.");
    const assets = parsed.map((candidate): WebIconAsset => {
      if (
        !candidate ||
        typeof candidate !== "object" ||
        typeof candidate.id !== "string" ||
        typeof candidate.name !== "string" ||
        typeof candidate.pack !== "string" ||
        typeof candidate.license !== "string" ||
        typeof candidate.attribution !== "string" ||
        typeof candidate.source !== "string" ||
        typeof candidate.licenseUrl !== "string" ||
        typeof candidate.authorUrl !== "string" ||
        typeof candidate.reusable !== "boolean" ||
        typeof candidate.svg !== "string"
      ) {
        throw new Error("A saved web icon is missing its source or license metadata.");
      }
      if (candidate.source && !safeHttpsUrl(candidate.source)) throw new Error("A saved web icon has an invalid source URL.");
      if (candidate.licenseUrl && !safeHttpsUrl(candidate.licenseUrl)) throw new Error("A saved web icon has an invalid license URL.");
      if (candidate.authorUrl && !safeHttpsUrl(candidate.authorUrl)) throw new Error("A saved web icon has an invalid author URL.");
      const svg = sanitizeSvg(candidate.svg);
      return { ...candidate, svg, colorCount: svgColorCount(svg) };
    });
    return { assets, error: "" };
  } catch (error) {
    return {
      assets: [] as WebIconAsset[],
      error: error instanceof Error ? error.message : "Could not load saved web icon favorites.",
    };
  }
}

export function saveFavoriteWebIcons(storage: StorageLike, assets: WebIconAsset[]) {
  storage.setItem(FAVORITED_WEB_ICONS_KEY, JSON.stringify(assets));
}
