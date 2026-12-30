import { diagramThemes, getDiagramTheme } from "./diagramThemes";
import type { DiagramThemeId } from "./types";

interface PageThemeControlsProps {
  activeTheme?: DiagramThemeId;
  onSelect: (themeId: DiagramThemeId) => void;
}

function ThemePreview({ theme }: { theme: (typeof diagramThemes)[number] }) {
  return (
    <svg className="page-theme-preview" viewBox="0 0 72 28" aria-hidden="true">
      <path d="M 33 14 H 45" fill="none" stroke={theme.connector} strokeWidth={theme.strokeWidth} />
      <rect x="4" y="4" width="31" height="20" rx="3" fill={theme.fill} stroke={theme.stroke} strokeWidth={theme.strokeWidth} />
      <text
        x="19.5"
        y="17"
        textAnchor="middle"
        fontFamily={theme.fontFamily}
        fontSize="9"
        fontWeight={theme.fontWeight === "bold" ? 700 : 500}
        fill={theme.text}
      >
        Aa
      </text>
      <ellipse cx="54" cy="14" rx="9" ry="7" fill={theme.fill} stroke={theme.stroke} strokeWidth={theme.strokeWidth} />
    </svg>
  );
}

export function PageThemeControls({ activeTheme, onSelect }: PageThemeControlsProps) {
  const effectiveTheme = activeTheme ?? "default";
  const currentTheme = getDiagramTheme(effectiveTheme).label;
  const sortedThemes = [...diagramThemes].sort((a, b) => a.label.localeCompare(b.label));

  return (
    <section className="property-section page-theme-section">
      <span className="section-title">THEME</span>
      <p className="page-theme-note">
        Apply a preset to every shape and connector. Later style edits can override it until you apply a preset again.
      </p>
      <div className="page-theme-grid">
        {sortedThemes.map((theme) => (
          <button
            className="page-theme-card"
            type="button"
            key={theme.id}
            aria-label={`Apply ${theme.label} theme`}
            aria-pressed={effectiveTheme === theme.id}
            title={`Apply ${theme.label} theme to this page`}
            onClick={() => onSelect(theme.id)}
          >
            <ThemePreview theme={theme} />
            <span>{theme.label}</span>
          </button>
        ))}
      </div>
      <p className="page-theme-current" aria-live="polite">Current theme: {currentTheme}</p>
    </section>
  );
}
