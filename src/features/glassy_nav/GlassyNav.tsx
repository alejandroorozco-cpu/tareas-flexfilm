import type { ComponentType, CSSProperties } from "react";
import { Eye, EyeOff } from "lucide-react";

export type GlassyTab = {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string; style?: CSSProperties }>;
  badge?: number;
  center?: boolean;
};

type GlassyNavProps = {
  tabs: GlassyTab[];
  activeId: string;
  onChange: (id: string) => void;
  accent?: string;
  showLabels?: boolean;
  variant?: "dark" | "light";
  oculto?: boolean;
  onToggleOculto?: () => void;
};

export default function GlassyNav({
  tabs,
  activeId,
  onChange,
  accent = "#22d3ee",
  showLabels = true,
  variant = "dark",
  oculto = false,
  onToggleOculto,
}: GlassyNavProps) {
  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeId)
  );
  const n = Math.max(1, tabs.length);

  if (oculto) {
    return (
      <button
        type="button"
        onClick={onToggleOculto}
        aria-label="Mostrar barra de navegación"
        className="fixed bottom-4 right-4 z-50 flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/80 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-xl shadow-lg transition-all hover:scale-105 active:scale-95"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <Eye className="h-4 w-4" style={{ color: accent }} />
        <span>Menú</span>
      </button>
    );
  }

  return (
    <nav
      className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 transition-all duration-300 ease-out"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div
        className="relative flex items-center rounded-full border px-2 py-2 backdrop-blur-xl"
        style={{
          background:
            variant === "dark"
              ? "rgba(15, 23, 42, 0.78)"
              : "rgba(255, 255, 255, 0.65)",
          borderColor:
            variant === "dark"
              ? "rgba(255, 255, 255, 0.18)"
              : "rgba(255, 255, 255, 0.6)",
          boxShadow:
            "0 8px 32px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.25)",
        }}
      >
        <span
          aria-hidden
          className="absolute top-1/2 h-11 -translate-y-1/2 rounded-full transition-all duration-300 ease-out"
          style={{
            width: `calc(${100 / n}% - 8px)`,
            left: `calc(${(activeIndex * 100) / n}% + 4px)`,
            background: `${accent}26`,
            boxShadow: `0 0 18px ${accent}66, inset 0 0 0 1px ${accent}55`,
          }}
        />

        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.id === activeId;

          if (tab.center) {
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChange(tab.id)}
                aria-label={tab.label}
                className="relative z-10 mx-1 -mt-7 flex h-12 w-12 items-center justify-center rounded-full text-white transition-transform active:scale-90"
                style={{
                  background: `linear-gradient(135deg, ${accent}, ${accent}99)`,
                  boxShadow: `0 6px 20px ${accent}aa`,
                }}
              >
                <Icon className="h-6 w-6" />
              </button>
            );
          }

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className="relative z-10 flex w-16 flex-col items-center gap-0.5 py-1 transition-colors"
              style={{
                color: active
                  ? accent
                  : variant === "dark"
                    ? "rgba(255, 255, 255, 0.68)"
                    : "rgba(0, 0, 0, 0.55)",
              }}
            >
              <span className="relative">
                <Icon
                  className="h-5 w-5"
                  style={
                    active
                      ? { filter: `drop-shadow(0 0 6px ${accent})` }
                      : undefined
                  }
                />
                {tab.badge ? (
                  <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-red-500 px-0.5 text-[9px] font-bold text-white">
                    {tab.badge > 9 ? "9+" : tab.badge}
                  </span>
                ) : null}
              </span>
              {showLabels && (
                <span className="text-[10px] font-medium leading-none">
                  {tab.label}
                </span>
              )}
            </button>
          );
        })}

        {onToggleOculto && (
          <button
            type="button"
            onClick={onToggleOculto}
            aria-label="Esconder barra"
            title="Esconder barra"
            className="relative z-10 ml-1 flex h-8 w-8 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <EyeOff className="h-4 w-4" />
          </button>
        )}
      </div>
    </nav>
  );
}