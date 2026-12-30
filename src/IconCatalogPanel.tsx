import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { FolderPlus, Import, Plus, Search, X } from "lucide-react";
import type { IconAsset, PackMetadata } from "./iconCatalog";
import {
  builtInIcons,
  createIconNode,
  iconToSvg,
  importSvgFiles,
  loadImportedAssets,
  officialPackSources,
  searchCatalog,
  IMPORTS_STORAGE_KEY,
  safeExternalUrl,
} from "./iconCatalog";
import { searchWebIcons } from "./webIconSearch";
import type { WebIconAsset } from "./webIconSearch";
import type { DiagramNode } from "./types";
import "./iconCatalog.css";
import { svgColorCount } from "./svgSanitizer";

interface IconCatalogPanelProps {
  position: { x: number; y: number };
  onClose(): void;
  onInsert(node: DiagramNode): void;
  onSaveToCustom?(asset: IconAsset, categoryName: string): void;
  onImportsChange?(assets: IconAsset[], importedPackName?: string): void;
  customCategories?: string[];
  initialMode?: "search" | "import";
}

function getStorage() {
  try {
    return { storage: window.localStorage, error: "" };
  } catch {
    return { storage: null, error: "Local storage is unavailable; favorites and imported packs cannot be saved." };
  }
}

const MAX_IMPORT_SVGS = 300;

function deriveCategoryNameFromFolder(rootFolder: string): string {
  const cleaned = rootFolder.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  const lower = cleaned.toLowerCase();
  if (/\baws\b/.test(lower)) return "AWS";
  if (/\bazure\b/.test(lower)) return "Azure";
  if (/\bgcp\b|\bgoogle\s+cloud\b/.test(lower)) return "GCP";
  if (/\bkubernetes\b|\bk8s\b/.test(lower)) return "Kubernetes";
  if (/\bibm\b/.test(lower)) return "IBM";
  if (/\bcisco\b/.test(lower)) return "Cisco";
  if (/\boracle\b|\boci\b/.test(lower)) return "Oracle";
  if (/\balibaba\b/.test(lower)) return "Alibaba";
  if (/\bvmware\b/.test(lower)) return "VMware";
  if (/\bopenstack\b/.test(lower)) return "OpenStack";
  if (/\bsap\b/.test(lower)) return "SAP";
  return cleaned.length > 28 ? cleaned.slice(0, 28).trim() : cleaned;
}

export function IconCatalogPanel({ position, onClose, onInsert, onSaveToCustom, onImportsChange, initialMode = "search" }: IconCatalogPanelProps) {
  const { storage, error: storageError } = useMemo(getStorage, []);
  const [query, setQuery] = useState("");
  const [detailsItemId, setDetailsItemId] = useState<string | null>(null);
  const [selectedSubfolders, setSelectedSubfolders] = useState<Set<string>>(new Set());
  const [imports, setImports] = useState(() =>
    storage ? loadImportedAssets(storage) : { assets: [] as IconAsset[], error: storageError },
  );
  const [message, setMessage] = useState(imports.error || storageError);
  const [messageTone, setMessageTone] = useState<"info" | "error" | "success">(
    imports.error || storageError ? "error" : "info",
  );
  const [isImporting, setIsImporting] = useState(false);
  const [webIcons, setWebIcons] = useState<WebIconAsset[]>([]);
  const [webPage, setWebPage] = useState(0);
  const [webHasMore, setWebHasMore] = useState(false);
  const [webSearchStatus, setWebSearchStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [webSearchMessage, setWebSearchMessage] = useState("");
  const importOpen = initialMode === "import";
  const [packName, setPackName] = useState("");
  const [permissionConfirmed, setPermissionConfirmed] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const folderInput = useRef<HTMLInputElement>(null);
  const detailsCloseButton = useRef<HTMLButtonElement>(null);

  const hasSearchQuery = query.trim().length >= 2;
  const allItems = useMemo(() => [
    ...builtInIcons.map((icon) => {
      const svg = iconToSvg(icon.icon);
      return {
        id: icon.id,
        name: icon.name,
        category: icon.category,
        pack: "Lucide",
        license: "ISC",
        attribution: "Lucide Icons and Contributors",
        source: "https://lucide.dev/license",
        licenseUrl: "https://lucide.dev/license",
        authorUrl: "https://lucide.dev/",
        reusable: true,
        colorCount: svgColorCount(svg),
        svg,
        icon: icon.icon,
      };
    }),
    ...imports.assets.map((asset) => ({ ...asset, icon: null })),
    ...webIcons.map((asset) => ({ ...asset, icon: null })),
  ], [imports.assets, webIcons]);
  const visibleItems = hasSearchQuery
    ? searchCatalog(allItems, query, false, new Set())
    : [];
  const detailsItem = allItems.find((item) => item.id === detailsItemId);

  const folderGroups = useMemo(() => {
    const groups = new Map<string, File[]>();
    for (const file of files) {
      if (!file.name.toLowerCase().endsWith(".svg")) continue;
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || "";
      const parts = rel.split("/").filter(Boolean);
      const key = parts.length > 2 ? parts.slice(1, -1).join(" / ") : parts.length === 2 ? parts[0] : "Root";
      const list = groups.get(key) ?? [];
      list.push(file);
      groups.set(key, list);
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [files]);
  const filesToImport = useMemo(() => {
    if (folderGroups.length <= 1) return files.filter((f) => f.name.toLowerCase().endsWith(".svg"));
    return folderGroups
      .filter(([folder]) => selectedSubfolders.has(folder))
      .flatMap(([, list]) => list);
  }, [files, folderGroups, selectedSubfolders]);

  useEffect(() => {
    if (detailsItemId) {
      detailsCloseButton.current?.focus();
    }
  }, [detailsItemId]);

  useEffect(() => {
    const search = query.trim();
    if (search.length < 2) {
      setWebIcons([]);
      setWebHasMore(false);
      setWebSearchStatus("idle");
      setWebSearchMessage("");
      return;
    }

    const controller = new AbortController();
    setWebSearchStatus("loading");
    setWebSearchMessage("");
    if (webPage === 0) setWebIcons([]);
    const timeout = window.setTimeout(() => {
      void searchWebIcons(search, fetch, controller.signal, webPage * 64).then((result) => {
        if (controller.signal.aborted) return;
        setWebIcons((current) => {
          const byId = new Map((webPage === 0 ? [] : current).map((asset) => [asset.id, asset]));
          result.assets.forEach((asset) => byId.set(asset.id, asset));
          return [...byId.values()];
        });
        setWebHasMore(result.hasMore);
        setWebSearchStatus("ready");
        setWebSearchMessage(
          result.failedCollections > 0
            ? `Some icon sets could not be loaded (${result.failedCollections}).`
            : "",
        );
      }).catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setWebIcons([]);
        setWebSearchStatus("error");
        setWebSearchMessage(error instanceof Error ? error.message : "Web icon search failed.");
      });
    }, 300);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query, webPage]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function insertItem(item: (typeof allItems)[number]) {
    try {
      onInsert(createIconNode(item, position.x, position.y, `icon-${crypto.randomUUID()}`));
      onClose();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not add this icon.");
    }
  }

  async function importPack() {
    if (!storage) {
      setMessageTone("error");
      setMessage(storageError);
      return;
    }
    if (!permissionConfirmed) {
      setMessageTone("error");
      setMessage("Confirm that you have permission to use this pack before importing it.");
      return;
    }
    if (filesToImport.length === 0) {
      setMessageTone("error");
      setMessage("Select at least one subfolder or SVG file to import.");
      return;
    }
    if (filesToImport.length > MAX_IMPORT_SVGS) {
      setMessageTone("error");
      setMessage(
        `You selected ${filesToImport.length} SVGs. Please select ${MAX_IMPORT_SVGS} or fewer per import by unchecking some subcategories.`,
      );
      return;
    }
    setIsImporting(true);
    setMessageTone("info");
    setMessage(`Importing ${filesToImport.length} icon${filesToImport.length === 1 ? "" : "s"}…`);
    try {
      const metadata: PackMetadata = {
        name: packName.trim(),
        license: "User-provided / Official vendor terms",
        attribution: "",
        source: "",
      };
      const assets = await importSvgFiles(filesToImport, metadata);
      const next = [...imports.assets, ...assets];
      try {
        storage.setItem(IMPORTS_STORAGE_KEY, JSON.stringify(next));
      } catch (storageErr) {
        throw new Error(
          storageErr instanceof Error && storageErr.name === "QuotaExceededError"
            ? "Browser storage is full. Try importing fewer subcategories or removing an existing pack."
            : "Could not save imported icons to browser storage.",
        );
      }
      setImports({ assets: next, error: "" });
      onImportsChange?.(next, metadata.name.trim());
      setFiles([]);
      setSelectedSubfolders(new Set());
      setMessageTone("success");
      setMessage(
        `Imported ${assets.length} icon${assets.length === 1 ? "" : "s"} into "${metadata.name.trim()}". Close this dialog to find them in the left shapes sidebar.`,
      );
    } catch (error) {
      setMessageTone("error");
      setMessage(error instanceof Error ? error.message : "Could not import this icon pack.");
    } finally {
      setIsImporting(false);
    }
  }

  function onFilesChanged(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []).filter((file) => file.name.toLowerCase().endsWith(".svg"));
    setFiles(selected);
    const subfolders = new Set<string>();
    let rootFolder = "";
    for (const file of selected) {
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || "";
      const parts = rel.split("/").filter(Boolean);
      if (!rootFolder && parts.length > 1) rootFolder = parts[0];
      const key = parts.length > 2 ? parts.slice(1, -1).join(" / ") : parts.length === 2 ? parts[0] : "Root";
      subfolders.add(key);
    }
    setSelectedSubfolders(subfolders);
    if (rootFolder) {
      const suggested = deriveCategoryNameFromFolder(rootFolder);
      if (suggested) setPackName(suggested);
    }
  }

  function toggleSubfolder(folder: string) {
    setSelectedSubfolders((current) => {
      const next = new Set(current);
      if (next.has(folder)) next.delete(folder);
      else next.add(folder);
      return next;
    });
  }

  function removePack(pack: string) {
    if (!storage) return;
    const next = imports.assets.filter((asset) => asset.pack !== pack);
    try {
      storage.setItem(IMPORTS_STORAGE_KEY, JSON.stringify(next));
      setImports({ assets: next, error: "" });
      onImportsChange?.(next);
      setMessageTone("success");
      setMessage(`Removed imported pack "${pack}".`);
    } catch (error) {
      setMessage(error instanceof Error ? `Could not remove the pack: ${error.message}` : "Could not remove the pack.");
    }
  }

  return (
    <div className="catalog-overlay">
      <section className="catalog-panel" role="complementary" aria-label="Icon catalog">
        <header className="catalog-header">
          <div>
            <h2 id="catalog-title">{importOpen ? "Import icon pack" : "Search icons"}</h2>
            <p>{importOpen ? "Import extracted AWS, Azure, or local SVG icon packs." : "Search free icons, then add to canvas or save to Custom."}</p>
          </div>
          <button className="icon-button" aria-label="Close icon catalog" onClick={onClose}><X size={17} /></button>
        </header>

        {!importOpen && (
          <>
            <div className="catalog-search">
              <Search size={16} aria-hidden="true" />
              <input value={query} onChange={(event) => { setWebPage(0); setDetailsItemId(null); setQuery(event.target.value); }} placeholder="Search icons and packs" aria-label="Search icons" autoFocus />
            </div>
            <p className="catalog-web-note">Type at least 2 characters to search Lucide and Iconify’s live catalog of thousands of icons. Results link to source and license terms when provided.</p>
          </>
        )}

        {importOpen && (
          <form className="catalog-import-form" onSubmit={(event) => { event.preventDefault(); void importPack(); }}>
            <div className="catalog-form-heading">
              <strong>Import extracted SVG folder</strong>
            </div>
            <ol className="catalog-import-steps">
              <li>Download an icon pack from the official links below (or any SVG pack) and extract the folder.</li>
              <li>Click <strong>Choose folder</strong> and pick a folder or subcategories (up to <strong>{MAX_IMPORT_SVGS} SVGs</strong> per import; files stay local).</li>
              <li>Edit the auto-filled <strong>Category name</strong> if you want a custom label on the left sidebar.</li>
              <li>Confirm permission and click <strong>Import icons</strong> — the category appears immediately in the left pane.</li>
            </ol>
            <input
              ref={folderInput}
              className="visually-hidden"
              type="file"
              accept=".svg,image/svg+xml"
              multiple
              {...({ webkitdirectory: "", directory: "" } as React.InputHTMLAttributes<HTMLInputElement>)}
              onChange={onFilesChanged}
            />
            <button type="button" className="secondary-button catalog-file-button" onClick={() => folderInput.current?.click()}><Import size={14} /> Choose folder</button>
            <label>Category name (left sidebar)<input value={packName} onChange={(event) => setPackName(event.target.value)} required placeholder="Auto-filled from folder (e.g. AWS)" /></label>
            {folderGroups.length > 1 && (
              <div className="catalog-subfolder-list" role="group" aria-label="Subcategories to import">
                <div className="catalog-subfolder-header">
                  <span className="catalog-subfolder-label">Pick subcategories ({selectedSubfolders.size}/{folderGroups.length}):</span>
                  <div className="catalog-subfolder-actions">
                    <button type="button" onClick={() => setSelectedSubfolders(new Set(folderGroups.map(([folder]) => folder)))}>All</button>
                    <button type="button" onClick={() => setSelectedSubfolders(new Set())}>None</button>
                  </div>
                </div>
                {folderGroups.map(([folder, list]) => (
                  <label key={folder} className="catalog-subfolder-item">
                    <input
                      type="checkbox"
                      checked={selectedSubfolders.has(folder)}
                      onChange={() => toggleSubfolder(folder)}
                    />
                    <span>{folder}</span>
                    <small>{list.length}</small>
                  </label>
                ))}
              </div>
            )}
            {filesToImport.length > MAX_IMPORT_SVGS && (
              <div className="catalog-message error" role="alert">
                {filesToImport.length} SVGs selected (max {MAX_IMPORT_SVGS} per import). Uncheck some subcategories or import in smaller batches.
              </div>
            )}
            <label className="catalog-permission"><input type="checkbox" checked={permissionConfirmed} onChange={(event) => setPermissionConfirmed(event.target.checked)} /> I have permission to use these icons in diagrams.</label>
            <button className="primary-button catalog-submit" type="submit" disabled={isImporting || !filesToImport.length || !permissionConfirmed}><Plus size={14} /> {isImporting ? "Importing…" : `Import ${filesToImport.length || ""} icons`}</button>
          </form>
        )}
        {importOpen && message && (
          <div className={`catalog-message ${messageTone}`} role={messageTone === "error" ? "alert" : "status"}>
            {message}
          </div>
        )}

        {detailsItem && (
          <section className="catalog-item-details" aria-label={`${detailsItem.name} license and source details`}>
            <div className="catalog-details-copy">
              <strong>{detailsItem.name}</strong>
              <span>{detailsItem.id.startsWith("iconify:") ? `Iconify · ${detailsItem.pack}` : detailsItem.pack} · {detailsItem.license}</span>
              <span>Attribution: {detailsItem.attribution || "Not supplied"}</span>
              {(detailsItem.colorCount ?? svgColorCount(detailsItem.svg)) > 0 && (
                <span>Color artwork · {detailsItem.colorCount ?? svgColorCount(detailsItem.svg)} distinct colors</span>
              )}
              {safeExternalUrl(detailsItem.source) && <a href={safeExternalUrl(detailsItem.source)} target="_blank" rel="noopener noreferrer">Icon set source</a>}
              {safeExternalUrl(detailsItem.licenseUrl) && <a href={safeExternalUrl(detailsItem.licenseUrl)} target="_blank" rel="noopener noreferrer">License terms</a>}
            </div>
            <button ref={detailsCloseButton} className="icon-button small" aria-label="Close icon details" onClick={() => setDetailsItemId(null)}><X size={14} /></button>
          </section>
        )}

        {!importOpen && (
        <div className="catalog-results" aria-live="polite">
          {webSearchStatus === "loading" && <p className="catalog-search-status" role="status">Searching the web icon catalog…</p>}
          {webSearchStatus === "error" && <p className="catalog-search-status error" role="alert">{webSearchMessage}</p>}
          {webSearchStatus === "ready" && webSearchMessage && <p className="catalog-search-status warning" role="status">{webSearchMessage}</p>}
          {visibleItems.length ? visibleItems.map((item) => {
            const licenseUnavailable = item.reusable === false;
            const colorCount = item.colorCount ?? svgColorCount(item.svg);
            const title = `${item.name} · ${item.pack} · ${item.license} · Attribution: ${item.attribution || "not supplied"}`;
            return (
              <article className={colorCount > 0 ? "catalog-tile has-color" : "catalog-tile"} key={item.id} title={title}>
                <button
                  className={detailsItemId === item.id ? "catalog-tile-preview selected" : "catalog-tile-preview"}
                  aria-label={`Details for ${title}`}
                  aria-pressed={detailsItemId === item.id}
                  title={title}
                  onClick={() => setDetailsItemId(detailsItemId === item.id ? null : item.id)}
                >
                  {item.icon ? <item.icon size={34} strokeWidth={1.6} aria-hidden="true" /> : <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svg)}`} alt="" />}
                </button>
                {onSaveToCustom && (
                  <button
                    className="catalog-tile-action catalog-favorite"
                    disabled={licenseUnavailable}
                    aria-label={`Save ${item.name} to Custom`}
                    title={licenseUnavailable ? "The collection did not provide license terms." : "Save to Custom category"}
                    onClick={() => {
                      onSaveToCustom(item, "Custom");
                      setMessage(`Saved "${item.name}" to Custom.`);
                    }}
                  >
                    <FolderPlus size={14} />
                  </button>
                )}
                <button className="catalog-tile-action catalog-add" disabled={licenseUnavailable} aria-label={`Add ${item.name} to diagram`} title={licenseUnavailable ? "The collection did not provide license terms." : `Add ${item.name} to diagram`} onClick={() => insertItem(item)}><Plus size={15} /></button>
              </article>
            );
          }) : (
            <p className="catalog-empty">
              {hasSearchQuery ? "No matching icons found." : "Type at least 2 characters above to search icons."}
            </p>
          )}
          {webSearchStatus === "ready" && webHasMore && hasSearchQuery && (
            <button className="catalog-more" onClick={() => setWebPage((page) => page + 1)}>Show more web results</button>
          )}
        </div>
        )}

        {importOpen && (
        <section className="official-packs">
          {imports.assets.length > 0 && (
            <div className="catalog-imported-packs">
              <h3>Imported packs</h3>
              {[...new Set(imports.assets.map((asset) => asset.pack))].map((pack) => (
                <button className="catalog-remove-pack" key={pack} onClick={() => removePack(pack)}>Remove imported pack: {pack}</button>
              ))}
            </div>
          )}
          <h3>Official cloud icon packs</h3>
          <p>These official packs have terms specific to architecture diagrams. They are linked, not bundled; import extracted SVGs only if their terms allow your use.</p>
          {officialPackSources.map((pack) => (
            <article key={pack.name}>
              <div><a href={pack.url} target="_blank" rel="noopener noreferrer">{pack.name}</a><p>{pack.terms}</p></div>
            </article>
          ))}
        </section>
        )}

        {!importOpen && message && (
          <div className={`catalog-message ${messageTone}`} role={messageTone === "error" ? "alert" : "status"}>
            {message}
          </div>
        )}
      </section>
    </div>
  );
}
