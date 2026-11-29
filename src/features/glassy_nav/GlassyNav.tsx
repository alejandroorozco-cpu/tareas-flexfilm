import type { ComponentType, CSSProperties } from "react";
import "./GlassyNav.css";

export type GlassyTab = {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string; style?: CSSProperties }>;
  badge?: number;
  center?: boolean;
};

type GlassyNavProps = {
  tabs?: GlassyTab[];
  activa?: string;
  activeId?: string;
  onCambiar?: (id: string) => void;
  onChange?: (id: string) => void;
  accent?: string;
};

const svgIcon = (paths: JSX.Element) => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {paths}
  </svg>
);

const DEFAULT_TABS: GlassyTab[] = [
  {
    id: "inicio",
    label: "Inicio",
    icon: () =>
      svgIcon(
        <>
          <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </>
      ),
  },
  {
    id: "inventario",
    label: "Inventario",
    icon: () =>
      svgIcon(
        <>
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="M3.3 7 12 12l8.7-5" />
          <path d="M12 22V12" />
        </>
      ),
  },
  {
    id: "nuevo",
    label: "Nuevo",
    icon: () =>
      svgIcon(
        <>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v8M8 12h8" />
        </>
      ),
  },
  {
    id: "avisos",
    label: "Avisos",
    icon: () =>
      svgIcon(
        <>
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </>
      ),
  },
  {
    id: "perfil",
    label: "Perfil",
    icon: () =>
      svgIcon(
        <>
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </>
      ),
  },
];

export default function GlassyNav({
  tabs = DEFAULT_TABS,
  activa,
  activeId,
  onCambiar,
  onChange,
  accent,
}: GlassyNavProps) {
  const actualId = activa ?? activeId ?? "inicio";
  const manejarCambio = onCambiar ?? onChange ?? (() => {});
  const idx = Math.max(
    0,
    tabs.findIndex((t) => t.id === actualId)
  );
  const count = Math.max(1, tabs.length);

  return (
    <nav
      className="gnav"
      style={accent ? ({ "--acc": accent } as CSSProperties) : undefined}
    >
      <span
        className="gnav__ind"
        aria-hidden="true"
        style={{ left: `${((idx + 0.5) * 100) / count}%` }}
      />
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const esActiva = tab.id === actualId;
        return (
          <button
            key={tab.id}
            type="button"
            className={esActiva ? "on" : undefined}
            onClick={() => manejarCambio(tab.id)}
          >
            <Icon />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}