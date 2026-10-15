import { cn } from "@/lib/utils";
import type { Usuario } from "@/types";
import { Calendar, Filter, Search, User, UserCheck } from "lucide-react";
import type { FiltrosHistorial as Filtros } from "@/hooks/useHistorialPaginado";

interface Props {
  filtros: Filtros;
  onChange: (f: Filtros) => void;
  usuarios: Record<string, Usuario>;
}

const rangos = [
  { key: "hoy", label: "Hoy" },
  { key: "ayer", label: "Ayer" },
  { key: "semana", label: "Esta semana" },
  { key: "mes", label: "Este mes" },
  { key: "todo", label: "Todo" },
];

function calcularRango(key: string): { desde: number; hasta: number } {
  const ahora = new Date();
  const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).getTime();
  const finHoy = inicioHoy + 24 * 60 * 60 * 1000 - 1;

  switch (key) {
    case "hoy":
      return { desde: inicioHoy, hasta: finHoy };
    case "ayer":
      return { desde: inicioHoy - 24 * 60 * 60 * 1000, hasta: inicioHoy - 1 };
    case "semana": {
      const dia = ahora.getDay();
      const offset = dia === 0 ? 6 : dia - 1; // lunes = 0
      const inicioSemana = inicioHoy - offset * 24 * 60 * 60 * 1000;
      return { desde: inicioSemana, hasta: finHoy };
    }
    case "mes": {
      const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1).getTime();
      return { desde: inicioMes, hasta: finHoy };
    }
    default:
      return { desde: 0, hasta: Number.MAX_SAFE_INTEGER };
  }
}

export function FiltrosHistorial({ filtros, onChange, usuarios }: Props) {
  const operadores = Object.values(usuarios).filter((u) => u.rol === "operador");
  const supervisores = Object.values(usuarios).filter(
    (u) => u.rol === "admin" || u.rol === "supervisor"
  );

  function setRango(key: string) {
    if (key === "todo") {
      onChange({ ...filtros, fechaDesde: null, fechaHasta: null });
    } else {
      const r = calcularRango(key);
      onChange({ ...filtros, fechaDesde: r.desde, fechaHasta: r.hasta });
    }
  }

  // Detectar que rango está activo
  const rangoActivo = rangos.find((r) => {
    if (r.key === "todo") return filtros.fechaDesde === null;
    const calc = calcularRango(r.key);
    return (
      filtros.fechaDesde === calc.desde && filtros.fechaHasta === calc.hasta
    );
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
      {/* Buscador */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={filtros.busqueda}
          onChange={(e) => onChange({ ...filtros, busqueda: e.target.value })}
          placeholder="Buscar por numero, titulo, descripcion o montacargas..."
          className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand/40"
        />
      </div>

      {/* Rangos de fecha */}
      <div>
        <div className="flex items-center gap-1.5 mb-2">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Fecha
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {rangos.map((r) => (
            <button
              key={r.key}
              onClick={() => setRango(r.key)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition border",
                rangoActivo?.key === r.key
                  ? "bg-brand text-white border-brand"
                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filtros de operador / asignador / estatus */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Operador */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            <User className="w-3.5 h-3.5" />
            Operador
          </label>
          <select
            value={filtros.operador}
            onChange={(e) => onChange({ ...filtros, operador: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="todos">Todos los operadores</option>
            {operadores.map((op) => (
              <option key={op.uid} value={op.uid}>
                {op.nombre}
              </option>
            ))}
          </select>
        </div>

        {/* Asignador */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            <UserCheck className="w-3.5 h-3.5" />
            Asignada por
          </label>
          <select
            value={filtros.asignador}
            onChange={(e) =>
              onChange({ ...filtros, asignador: e.target.value })
            }
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="todos">Cualquiera</option>
            {supervisores.map((s) => (
              <option key={s.uid} value={s.uid}>
                {s.nombre}
              </option>
            ))}
          </select>
        </div>

        {/* Estatus */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            <Filter className="w-3.5 h-3.5" />
            Estatus
          </label>
          <select
            value={filtros.estatus}
            onChange={(e) =>
              onChange({
                ...filtros,
                estatus: e.target.value as "todas" | "finalizada" | "cancelada",
              })
            }
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="todas">Todas</option>
            <option value="finalizada">Finalizadas</option>
            <option value="cancelada">Canceladas</option>
          </select>
        </div>
      </div>

      {/* Boton limpiar */}
      <button
        onClick={() =>
          onChange({
            fechaDesde: null,
            fechaHasta: null,
            operador: "todos",
            asignador: "todos",
            estatus: "todas",
            busqueda: "",
          })
        }
        className="text-xs font-semibold text-slate-500 hover:text-brand"
      >
        Limpiar filtros
      </button>
    </div>
  );
}
