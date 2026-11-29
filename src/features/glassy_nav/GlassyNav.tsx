import type { ComponentType, CSSProperties } from "react";
import { Eye, EyeOff } from "lucide-react";
import { motion, MotionConfig } from "framer-motion";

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
  accent = "#2563eb",
  showLabels = true,
  variant = "dark",
  oculto = false,
  onToggleOculto,
}: GlassyNavProps) {
  if (oculto) {
    return (
      <button
        type="button"
        onClick={onToggleOculto}
        aria-label="Mostrar barra de navegación"
        className="fixed bottom-4 right-4 z-50 flex items-center gap-1.5 rounded-full border border-slate-300/60 dark:border-white/15 bg-white/85 dark:bg-slate-900/85 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 backdrop-blur-xl shadow-lg transition-all duration-200 hover:scale-105 active:scale-95"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <Eye className="h-4 w-4" style={{ color: accent }} />
        <span>Menú</span>
      </button>
    );
  }

  const esOscuro = variant === "dark";

  return (
    <MotionConfig reducedMotion="user">
      <nav
        className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div
          className="relative flex items-center gap-1 rounded-full border px-2 py-1.5 backdrop-blur-xl transition-colors duration-300"
          style={{
            background: esOscuro
              ? "rgba(15, 23, 42, 0.82)"
              : "rgba(255, 255, 255, 0.82)",
            borderColor: esOscuro
              ? "rgba(148, 163, 184, 0.22)"
              : "rgba(15, 23, 42, 0.12)",
            boxShadow: esOscuro
              ? "0 10px 30px rgba(2, 6, 23, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.14)"
              : "0 10px 28px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.8)",
          }}
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === activeId;

            if (tab.center) {
              return (
                <motion.button
                  key={tab.id}
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  whileHover={{ scale: 1.04 }}
                  transition={{ type: "spring", stiffness: 420, damping: 28 }}
                  onClick={() => onChange(tab.id)}
                  aria-label={tab.label}
                  className="relative z-10 mx-1 -mt-6 flex h-12 w-12 items-center justify-center rounded-full text-white"
                  style={{
                    background: `linear-gradient(145deg, ${accent}, #1e40af)`,
                    boxShadow: `0 8px 22px ${accent}55, inset 0 1px 0 rgba(255, 255, 255, 0.35)`,
                  }}
                >
                  <Icon className="h-5 w-5" />
                </motion.button>
              );
            }

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChange(tab.id)}
                className="relative z-10 flex w-16 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition-colors duration-200"
                style={{
                  color: active
                    ? esOscuro
                      ? "#93c5fd"
                      : accent
                    : esOscuro
                      ? "rgba(203, 213, 225, 0.72)"
                      : "rgba(71, 85, 105, 0.85)",
                }}
              >
                {active && (
                  <motion.span
                    layoutId="glassyNavActivePill"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-full"
                    style={{
                      background: `${accent}24`,
                      boxShadow: `0 0 16px ${accent}38, inset 0 0 0 1px ${accent}4d`,
                    }}
                  />
                )}
                <span className="relative">
                  <Icon
                    className="h-5 w-5 transition-transform duration-200"
                    style={
                      active
                        ? { filter: `drop-shadow(0 0 6px ${accent}88)` }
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
              className="relative z-10 ml-0.5 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-500/15 hover:text-slate-700 dark:hover:text-white"
            >
              <EyeOff className="h-4 w-4" />
            </button>
          )}
        </div>
      </nav>
    </MotionConfig>
  );
}