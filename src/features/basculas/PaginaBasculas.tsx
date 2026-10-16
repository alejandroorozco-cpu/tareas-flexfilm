import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
  Wrench,
  ImageOff,
  Trash2,
  RotateCcw,
  Eye,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { listarBasculas } from "@/lib/basculas";
import { urlOptimizada } from "@/lib/cloudinary";
import type { Bascula } from "@/types";
import type { Equipo, TablaEquipo } from "@/lib/equipos";
import { obtenerEquiposPorTabla } from "@/lib/equipos";
import {
  cargarTodosOverrides,
  fusionarEquipo,
  eliminarEquipo,
  restaurarEquipo,
  type OverrideEquipo,
} from "@/lib/equiposOverrides";
import { TarjetaEquipo } from "@/features/equipos/TarjetaEquipo";
import { useAuthStore } from "@/store/authStore";
import { useCatalogos } from "@/hooks/useCatalogos";
import { cn } from "@/lib/utils";

// ============================================================
// Tabs
// ============================================================
type Tab = "basculas" | "patrones" | "procesos" | "herramientas";

const TABS: {
  id: Tab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "basculas", label: "Básculas", icon: Package },
  { id: "patrones", label: "Patrones", icon: Wrench },
  { id: "procesos", label: "Procesos", icon: Wrench },
  { id: "herramientas", label: "Herramientas", icon: Wrench },
];

// ============================================================
// Componente principal
// ============================================================
export function PaginaBasculas() {
  const navigate = useNavigate();
  const { tabla: tablaUrl } = useParams<{ tabla?: string }>();
  const { usuario } = useAuthStore();

  const tabInicial = (tablaUrl as Tab) || "basculas";
  const [tab, setTab] = useState<Tab>(tabInicial);

  const esAdminOSup = usuario?.rol === "admin" || usuario?.rol === "supervisor";
  const baseUrl = usuario?.rol === "operador" ? "/operador" : "/supervisor";

  function cambiarTab(nuevaTab: Tab) {
    setTab(nuevaTab);
    if (nuevaTab === "basculas") {
      navigate(`${baseUrl}/equipos`);
    } else {
      navigate(`${baseUrl}/equipos/${nuevaTab}`);
    }
  }

  useEffect(() => {
    if (tablaUrl && tab !== tablaUrl) {
      setTab(tablaUrl as Tab);
    } else if (!tablaUrl && tab !== "basculas") {
      setTab("basculas");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tablaUrl]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 flex gap-1 overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          const activo = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => cambiarTab(t.id)}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap",
                activo
                  ? "bg-brand text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              )}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Contenido */}
      {tab === "basculas" && (
        <TabBasculas baseUrl={baseUrl} esAdminOSup={esAdminOSup} navigate={navigate} />
      )}
      {(tab === "patrones" ||
        tab === "procesos" ||
        tab === "herramientas") && <TabEquipos tabla={tab} />}
    </div>
  );
}

// ============================================================
// TAB: BÁSCULAS
// ============================================================
function TabBasculas({
  baseUrl,
  esAdminOSup,
  navigate,
}: {
  baseUrl: string;
  esAdminOSup: boolean;
  navigate: any;
}) {
  const { catalogos } = useCatalogos();
  const [basculas, setBasculas] = useState<Bascula[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [filtroLinea, setFiltroLinea] = useState("todas");
  const [filtroArea, setFiltroArea] = useState("todas");
  const [filtroEstado, setFiltroEstado] = useState("todas");
  const [orden, setOrden] = useState("reciente");

  async function cargar() {
    setCargando(true);
    try {
      setBasculas(await listarBasculas());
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

  const filtradas = useMemo(() => {
    let lista = basculas.slice();
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase();
      lista = lista.filter(
        (b) =>
          b.nombre.toLowerCase().includes(q) || b.id.toLowerCase().includes(q)
      );
    }
    if (filtroLinea !== "todas")
      lista = lista.filter((b) => (b as any).linea === filtroLinea);
    if (filtroArea !== "todas")
      lista = lista.filter((b) => (b as any).area === filtroArea);
    if (filtroEstado !== "todas") {
      if (filtroEstado === "vencida") {
        const hoy = new Date().toISOString().split("T")[0];
        lista = lista.filter(
          (b) => b.proximaCalibracion && b.proximaCalibracion < hoy
        );
      } else {
        lista = lista.filter((b) => b.resultado === filtroEstado);
      }
    }
    if (orden === "reciente")
      lista.sort((a, b) => (b.creadoEn || 0) - (a.creadoEn || 0));
    else if (orden === "nombre")
      lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
    else if (orden === "proxima")
      lista.sort((a, b) =>
        (a.proximaCalibracion || "9999").localeCompare(
          b.proximaCalibracion || "9999"
        )
      );
    return lista;
  }, [basculas, busqueda, filtroLinea, filtroArea, filtroEstado, orden]);

  const lineas = (catalogos as any)?.lineas ?? [];
  const departamentos = (catalogos as any)?.departamentos ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Package className="w-6 h-6 text-slate-400" />
            Básculas
          </h2>
          <p className="text-slate-500 mt-1 text-sm">
            {filtradas.length} báscula{filtradas.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => navigate(`${baseUrl}/equipos/escanear`)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:text-brand transition"
          >
            <ScanLine className="w-4 h-4" />
            Escanear QR
          </button>
          {esAdminOSup && (
            <button
              onClick={() => navigate(`${baseUrl}/equipos/generar-qr`)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition"
            >
              <Printer className="w-4 h-4" />
              Generar QRs
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre o ID..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
          />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Línea</label>
            <select value={filtroLinea} onChange={(e) => setFiltroLinea(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30">
              <option value="todas">Todas</option>
              {lineas.map((l: string) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Área</label>
            <select value={filtroArea} onChange={(e) => setFiltroArea(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30">
              <option value="todas">Todas</option>
              {departamentos.map((d: string) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Estado</label>
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30">
              <option value="todas">Todas</option>
              <option value="aprobado">Aprobado</option>
              <option value="condicional">Condicional</option>
              <option value="rechazado">Rechazado</option>
              <option value="vencida">Vencida</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Ordenar</label>
            <select value={orden} onChange={(e) => setOrden(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30">
              <option value="reciente">Más reciente</option>
              <option value="nombre">Nombre (A-Z)</option>
              <option value="proxima">Próxima calibración</option>
            </select>
          </div>
        </div>
      </div>

      {cargando ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          Cargando básculas...
        </div>
      ) : filtradas.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Package className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-slate-900 mb-2">
            {basculas.length === 0 ? "No hay básculas registradas" : "Sin resultados"}
          </h3>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 auto-rows-fr">
          {filtradas.map((b) => (
            <TarjetaBascula key={b.id} bascula={b} onClick={() => navigate(`/basculas/scan/${b.id}`)} />
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// TAB: EQUIPOS (Patrones / Procesos / Herramientas)
// ============================================================
function TabEquipos({ tabla }: { tabla: TablaEquipo }) {
  const navigate = useNavigate();
  const { usuario } = useAuthStore();
  const esAdminOSup = usuario?.rol === "admin" || usuario?.rol === "supervisor";
  const esAdmin = usuario?.rol === "admin";

  const [equipos, setEquipos] = useState<Equipo[]>([]);
  const [overrides, setOverrides] = useState<Record<string, OverrideEquipo>>({});
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("todos");
  const [orden, setOrden] = useState("nombre");
  const [mostrarEliminados, setMostrarEliminados] = useState(false);

  async function cargar() {
    setCargando(true);
    try {
      const [data, ovs] = await Promise.all([
        obtenerEquiposPorTabla(tabla),
        cargarTodosOverrides(),
      ]);
      setEquipos(data);
      setOverrides(ovs);
    } catch (e) {
      console.error(e);
      toast.error("Error al cargar equipos");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, [tabla]);

  // Fusionar y separar activos/eliminados
  const { activos, eliminados } = useMemo(() => {
    const activos: (Equipo & { _override?: OverrideEquipo })[] = [];
    const eliminados: (Equipo & { _override?: OverrideEquipo })[] = [];

    equipos.forEach((e) => {
      const override = overrides[`${tabla}__${e.tag.replace(/\//g, "_").replace(/[.#$[\]]/g, "_")}`] || null;
      const fusionado = fusionarEquipo(e, override);

      if (override?.eliminado) {
        eliminados.push(fusionado);
      } else {
        activos.push(fusionado);
      }
    });

    return { activos, eliminados };
  }, [equipos, overrides, tabla]);

  // Filtros sobre activos
  const filtrados = useMemo(() => {
    let lista = activos.slice();
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase();
      lista = lista.filter(
        (e) =>
          e.nombre.toLowerCase().includes(q) ||
          e.tag.toLowerCase().includes(q) ||
          e.numeroSerie.toLowerCase().includes(q)
      );
    }
    if (filtroTipo !== "todos") {
      lista = lista.filter((e) =>
        e.tipo.toUpperCase().includes(filtroTipo.toUpperCase())
      );
    }
    if (orden === "nombre") lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
    else if (orden === "tag") lista.sort((a, b) => a.tag.localeCompare(b.tag));
    else if (orden === "proxima")
      lista.sort((a, b) =>
        (a.fechaProximaVerificacion || "9999").localeCompare(
          b.fechaProximaVerificacion || "9999"
        )
      );
    return lista;
  }, [activos, busqueda, filtroTipo, orden]);

  const label = tabla.charAt(0).toUpperCase() + tabla.slice(1);

  async function eliminarRapido(equipo: Equipo) {
    if (!usuario || !confirm(`¿Eliminar "${equipo.nombre}"?`)) return;
    try {
      await eliminarEquipo(tabla, equipo.tag, {
        uid: usuario.uid,
        nombre: usuario.nombre,
      });
      toast.success("Equipo eliminado");
      cargar();
    } catch (e: any) {
      toast.error("Error: " + (e.message || "desconocido"));
    }
  }

  async function restaurarRapido(equipo: Equipo) {
    try {
      await restaurarEquipo(tabla, equipo.tag);
      toast.success("Equipo restaurado");
      cargar();
    } catch (e: any) {
      toast.error("Error: " + (e.message || "desconocido"));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Wrench className="w-6 h-6 text-slate-400" />
          {label}
        </h2>
        <p className="text-slate-500 mt-1 text-sm">
          {filtrados.length} equipo{filtrados.length === 1 ? "" : "s"}
          {eliminados.length > 0 && ` · ${eliminados.length} eliminado${eliminados.length === 1 ? "" : "s"}`}
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre, TAG o número de serie..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Tipo</label>
            <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30">
              <option value="todos">Todos</option>
              <option value="VERIFICACIÓN">Verificación</option>
              <option value="CALIBRACIÓN">Calibración</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Ordenar</label>
            <select value={orden} onChange={(e) => setOrden(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30">
              <option value="nombre">Nombre (A-Z)</option>
              <option value="tag">TAG (A-Z)</option>
              <option value="proxima">Próxima verificación</option>
            </select>
          </div>
        </div>
      </div>

      {cargando ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          Cargando equipos...
        </div>
      ) : filtrados.length === 0 && eliminados.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Wrench className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-slate-900 mb-2">Sin resultados</h3>
          <p className="text-slate-500 text-sm">Prueba con otros filtros.</p>
        </div>
      ) : (
        <>
          {/* Activos */}
          {filtrados.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 auto-rows-fr">
              {filtrados.map((e, idx) => (
                <div key={`${e.tag}-${idx}`} className="relative group">
                  <TarjetaEquipo equipo={e as any} />
                  {esAdminOSup && (
                    <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition">
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          navigate(`/equipos/${tabla}/${encodeURIComponent(e.tag)}`);
                        }}
                        className="p-1.5 rounded-lg bg-white shadow text-slate-600 hover:text-brand"
                        title="Ver"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {esAdmin && (
                        <button
                          onClick={(ev) => {
                            ev.stopPropagation();
                            eliminarRapido(e);
                          }}
                          className="p-1.5 rounded-lg bg-white shadow text-slate-600 hover:text-red-600"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Eliminados */}
          {eliminados.length > 0 && (
            <div className="pt-8 mt-8 border-t-2 border-dashed border-slate-300">
              <button
                onClick={() => setMostrarEliminados(!mostrarEliminados)}
                className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-700 transition mb-4"
              >
                {mostrarEliminados ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
                — De aquí para abajo se eliminaron ({eliminados.length}) —
              </button>

              {mostrarEliminados && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 opacity-70">
                  {eliminados.map((e, idx) => (
                    <div key={`${e.tag}-${idx}`} className="relative group">
                      <TarjetaEquipo equipo={e as any} />
                      {esAdmin && (
                        <button
                          onClick={() => restaurarRapido(e)}
                          className="absolute top-3 right-3 p-1.5 rounded-lg bg-white shadow text-slate-600 hover:text-green-600"
                          title="Restaurar"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ============================================================
// Tarjeta de báscula
// ============================================================
function TarjetaBascula({ bascula, onClick }: { bascula: Bascula; onClick: () => void }) {
  const hoy = new Date().toISOString().split("T")[0];
  const vencida = bascula.proximaCalibracion && bascula.proximaCalibracion < hoy;

  return (
    <button onClick={onClick}
      className="bg-white rounded-2xl border border-slate-200 overflow-hidden text-left hover:border-brand hover:shadow-lg hover:shadow-brand/5 transition group">
      <div className="relative h-40 bg-slate-100 overflow-hidden">
        {bascula.fotoBascula ? (
          <img src={urlOptimizada(bascula.fotoBascula, 400, 300)} alt={bascula.nombre}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 gap-2">
            <ImageOff className="w-10 h-10" />
            <span className="text-xs">Sin foto</span>
          </div>
        )}
        <div className="absolute top-2 right-2">
          {vencida ? (
            <span className="px-2 py-1 rounded-full text-xs font-semibold bg-red-600 text-white shadow-lg">Vencida</span>
          ) : bascula.resultado ? (
            <span className={cn("px-2 py-1 rounded-full text-xs font-semibold shadow-lg capitalize",
              bascula.resultado === "aprobado" && "bg-green-600 text-white",
              bascula.resultado === "condicional" && "bg-yellow-600 text-white",
              bascula.resultado === "rechazado" && "bg-red-600 text-white")}>
              {bascula.resultado}
            </span>
          ) : null}
        </div>
      </div>
      <div className="p-4 space-y-2">
        <div>
          <h3 className="font-bold text-slate-900 truncate">{bascula.nombre}</h3>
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
        </div>
      </div>
    </button>
  );
}

function formatearFecha(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}