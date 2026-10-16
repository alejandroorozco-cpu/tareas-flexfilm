import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Printer,
  ScanLine,
  Package,
  Search,
  X,
  Loader2,
  Calendar,
  MapPin,
  Hash,
  ArrowUpDown,
  ImageOff,
} from "lucide-react";
import { toast } from "sonner";
import { listarBasculas } from "@/lib/basculas";
import { urlOptimizada } from "@/lib/cloudinary";
import type { Bascula } from "@/types";
import { useAuthStore } from "@/store/authStore";
import { useCatalogos } from "@/hooks/useCatalogos";
import { cn } from "@/lib/utils";

type Estado = "todas" | "aprobado" | "condicional" | "rechazado" | "vencida";
type Orden = "reciente" | "nombre" | "proxima";

interface Filtros {
  busqueda: string;
  linea: string;
  area: string;
  estado: Estado;
  orden: Orden;
}

const FILTROS_INICIALES: Filtros = {
  busqueda: "",
  linea: "todas",
  area: "todas",
  estado: "todas",
  orden: "reciente",
};

export function PaginaBasculas() {
  const navigate = useNavigate();
  const { usuario } = useAuthStore();
  const { catalogos } = useCatalogos();

  const [basculas, setBasculas] = useState<Bascula[]>([]);
  const [cargando, setCargando] = useState(true);
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_INICIALES);

  const esAdminOSup = usuario?.rol === "admin" || usuario?.rol === "supervisor";
  const baseUrl = usuario?.rol === "operador" ? "/operador" : "/supervisor";

  async function cargar() {
    setCargando(true);
    try {
      const data = await listarBasculas();
      setBasculas(data);
    } catch (e) {
      console.error(e);
      toast.error("Error al cargar básculas");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  // ─── Filtros + orden ───
  const filtradas = useMemo(() => {
    let lista = basculas.slice();

    // Búsqueda
    if (filtros.busqueda.trim()) {
      const q = filtros.busqueda.toLowerCase();
      lista = lista.filter(
        (b) =>
          b.nombre.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q)
      );
    }

    // Línea
    if (filtros.linea !== "todas") {
      lista = lista.filter((b) => (b as any).linea === filtros.linea);
    }

    // Área
    if (filtros.area !== "todas") {
      lista = lista.filter((b) => (b as any).area === filtros.area);
    }

    // Estado
    if (filtros.estado !== "todas") {
      if (filtros.estado === "vencida") {
        const hoy = new Date().toISOString().split("T")[0];
        lista = lista.filter(
          (b) => b.proximaCalibracion && b.proximaCalibracion < hoy
        );
      } else {
        lista = lista.filter((b) => b.resultado === filtros.estado);
      }
    }

    // Orden
    if (filtros.orden === "reciente") {
      lista.sort((a, b) => (b.creadoEn || 0) - (a.creadoEn || 0));
    } else if (filtros.orden === "nombre") {
      lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
    } else if (filtros.orden === "proxima") {
      lista.sort((a, b) => {
        const pa = a.proximaCalibracion || "9999-12-31";
        const pb = b.proximaCalibracion || "9999-12-31";
        return pa.localeCompare(pb);
      });
    }

    return lista;
  }, [basculas, filtros]);

  const lineas = (catalogos as any)?.lineas ?? [];
  const departamentos = (catalogos as any)?.departamentos ?? [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Package className="w-8 h-8 text-slate-400" />
            Básculas
          </h1>
          <p className="text-slate-500 mt-1">
            {filtradas.length} báscula{filtradas.length === 1 ? "" : "s"}
            {filtradas.length !== basculas.length && ` de ${basculas.length}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => navigate(`${baseUrl}/basculas/escanear`)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:text-brand transition"
          >
            <ScanLine className="w-4 h-4" />
            Escanear QR
          </button>
          {esAdminOSup && (
            <button
              onClick={() => navigate(`${baseUrl}/basculas/generar-qr`)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition"
            >
              <Printer className="w-4 h-4" />
              Generar QRs
            </button>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        {/* Búsqueda */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre o ID..."
            value={filtros.busqueda}
            onChange={(e) =>
              setFiltros((f) => ({ ...f, busqueda: e.target.value }))
            }
            className="w-full pl-10 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
          />
        </div>

        {/* Filtros dropdown */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Línea
            </label>
            <select
              value={filtros.linea}
              onChange={(e) =>
                setFiltros((f) => ({ ...f, linea: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            >
              <option value="todas">Todas</option>
              {lineas.map((l: string) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Área
            </label>
            <select
              value={filtros.area}
              onChange={(e) =>
                setFiltros((f) => ({ ...f, area: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            >
              <option value="todas">Todas</option>
              {departamentos.map((d: string) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Estado
            </label>
            <select
              value={filtros.estado}
              onChange={(e) =>
                setFiltros((f) => ({ ...f, estado: e.target.value as Estado }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            >
              <option value="todas">Todas</option>
              <option value="aprobado">Aprobado</option>
              <option value="condicional">Condicional</option>
              <option value="rechazado">Rechazado</option>
              <option value="vencida">Vencida</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Ordenar
            </label>
            <select
              value={filtros.orden}
              onChange={(e) =>
                setFiltros((f) => ({ ...f, orden: e.target.value as Orden }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            >
              <option value="reciente">Más reciente</option>
              <option value="nombre">Nombre (A-Z)</option>
              <option value="proxima">Próxima calibración</option>
            </select>
          </div>
        </div>

        {/* Limpiar */}
        {(filtros.busqueda ||
          filtros.linea !== "todas" ||
          filtros.area !== "todas" ||
          filtros.estado !== "todas") && (
          <button
            onClick={() => setFiltros(FILTROS_INICIALES)}
            className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-brand transition"
          >
            <X className="w-3.5 h-3.5" />
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Lista */}
      {cargando ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          Cargando básculas...
        </div>
      ) : filtradas.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Package className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-slate-900 mb-2">
            {basculas.length === 0
              ? "No hay básculas registradas"
              : "No hay básculas que coincidan con los filtros"}
          </h2>
          <p className="text-slate-500 text-sm max-w-md mx-auto">
            {basculas.length === 0
              ? "Genera QRs y pégalos en las básculas. Al escanearlos, se activará el formulario de calibración."
              : "Prueba con otros filtros o limpia la búsqueda."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtradas.map((b) => (
            <TarjetaBascula
              key={b.id}
              bascula={b}
              onClick={() => navigate(`/basculas/scan/${b.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// Tarjeta
// ============================================================
function TarjetaBascula({
  bascula,
  onClick,
}: {
  bascula: Bascula;
  onClick: () => void;
}) {
  const hoy = new Date().toISOString().split("T")[0];
  const vencida =
    bascula.proximaCalibracion && bascula.proximaCalibracion < hoy;

  return (
    <button
      onClick={onClick}
      className="bg-white rounded-2xl border border-slate-200 overflow-hidden text-left hover:border-brand hover:shadow-lg hover:shadow-brand/5 transition group"
    >
      {/* Foto */}
      <div className="relative h-40 bg-slate-100 overflow-hidden">
        {bascula.fotoBascula ? (
          <img
            src={urlOptimizada(bascula.fotoBascula, 400, 300)}
            alt={bascula.nombre}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 gap-2">
            <ImageOff className="w-10 h-10" />
            <span className="text-xs">Sin foto</span>
          </div>
        )}

        {/* Badge estado */}
        <div className="absolute top-2 right-2">
          <EstadoBadge resultado={bascula.resultado} vencida={!!vencida} />
        </div>
      </div>

      {/* Info */}
      <div className="p-4 space-y-2">
        <div>
          <h3 className="font-bold text-slate-900 truncate">
            {bascula.nombre}
          </h3>
          <p className="text-xs text-slate-400 font-mono">{bascula.id}</p>
        </div>

        <div className="space-y-1 text-xs text-slate-600">
          {(bascula as any).linea && (
            <div className="flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-slate-400" />
              <span>{(bascula as any).linea}</span>
            </div>
          )}
          {(bascula as any).area && (
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span>{(bascula as any).area}</span>
            </div>
          )}
          {bascula.fechaCalibracion && (
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Última: {formatearFecha(bascula.fechaCalibracion)}</span>
            </div>
          )}
          {bascula.proximaCalibracion && (
            <div
              className={cn(
                "flex items-center gap-1.5",
                vencida && "text-red-600 font-semibold"
              )}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>
                Próxima: {formatearFecha(bascula.proximaCalibracion)}
                {vencida && " ⚠️"}
              </span>
            </div>
          )}
        </div>
      </div>
    </button>
  );
}

function EstadoBadge({
  resultado,
  vencida,
}: {
  resultado?: string;
  vencida: boolean;
}) {
  if (vencida) {
    return (
      <span className="px-2 py-1 rounded-full text-xs font-semibold bg-red-600 text-white shadow-lg">
        Vencida
      </span>
    );
  }
  if (!resultado) return null;

  const colores: any = {
    aprobado: "bg-green-600 text-white",
    condicional: "bg-yellow-600 text-white",
    rechazado: "bg-red-600 text-white",
  };

  return (
    <span
      className={cn(
        "px-2 py-1 rounded-full text-xs font-semibold shadow-lg capitalize",
        colores[resultado]
      )}
    >
      {resultado}
    </span>
  );
}

function formatearFecha(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}