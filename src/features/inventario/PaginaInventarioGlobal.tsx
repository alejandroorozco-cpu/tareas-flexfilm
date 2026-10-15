import { useEffect, useState, useMemo } from "react";
import {
  obtenerTodosProductos,
  limpiarMovimientosViejos,
  registrarMovimiento,
  eliminarProducto,
} from "@/lib/inventario";
import { ModalVerHistorial } from "./ModalVerHistorial";
import { useUsuarios } from "@/hooks/useUsuarios";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { formatFechaInteligente } from "@/lib/tiempo";
import {
  Loader2,
  Package,
  Search,
  Users,
  Filter,
  History,
  Trash2,
} from "lucide-react";
import type { ProductoInventario } from "@/types";

export function PaginaInventarioGlobal() {
  const { usuario } = useAuthStore();
  const { usuarios } = useUsuarios();
  const [productos, setProductos] = useState<ProductoInventario[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [filtroOperador, setFiltroOperador] = useState<string>("todos");
  const [filtroLinea, setFiltroLinea] = useState<string>("todas");
  const [productoHistorial, setProductoHistorial] =
    useState<ProductoInventario | null>(null);
  const [cantidades, setCantidades] = useState<Record<string, string>>({});
  const [procesando, setProcesando] = useState<string | null>(null);

  const esAdmin =
    usuario?.rol === "admin" || usuario?.rol === "supervisor";

  async function cargar() {
    setCargando(true);
    try {
      const items = await obtenerTodosProductos();
      setProductos(items);
    } catch (e) {
      console.error(e);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
    limpiarMovimientosViejos().catch(() => {});
  }, []);

  const filtrados = useMemo(() => {
    return productos.filter((p) => {
      if (filtroOperador !== "todos" && p.operadorUid !== filtroOperador)
        return false;
      if (filtroLinea !== "todas" && p.linea !== filtroLinea) return false;
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase();
        return (
          p.descripcion.toLowerCase().includes(q) ||
          p.linea.toLowerCase().includes(q) ||
          p.operadorNombre.toLowerCase().includes(q) ||
          p.montacargas.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [productos, filtroOperador, filtroLinea, busqueda]);

  const lineas = useMemo(
    () => Array.from(new Set(productos.map((p) => p.linea))).sort(),
    [productos]
  );

  const operadoresConInv = useMemo(() => {
    const set = new Set<string>();
    productos.forEach((p) => set.add(p.operadorUid));
    return Array.from(set)
      .map((uid) => ({
        uid,
        nombre:
          usuarios[uid]?.nombre ??
          productos.find((p) => p.operadorUid === uid)?.operadorNombre ??
          "—",
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [productos, usuarios]);

  async function registrar(p: ProductoInventario, tipo: "entrada" | "salida") {
    if (!usuario) return;
    const cant = parseFloat(cantidades[p.id] ?? "");
    if (isNaN(cant) || cant <= 0) {
      toast.error("Ingresa una cantidad valida");
      return;
    }
    if (tipo === "salida" && cant > p.stockActual) {
      toast.error("No hay suficiente stock");
      return;
    }

    setProcesando(p.id + "-" + tipo);
    try {
      await registrarMovimiento({
        productoId: p.id,
        tipo,
        cantidad: cant,
        motivo:
          tipo === "entrada"
            ? "Entrada desde inventario general"
            : "Entrega desde inventario general",
        uid: usuario.uid,
        nombre: usuario.nombre,
      });
      toast.success(
        (tipo === "entrada" ? "+" : "-") +
          cant +
          " " +
          (p.unidadMedida === "kg" ? "kg" : "pz")
      );
      setCantidades((prev) => ({ ...prev, [p.id]: "" }));
      await cargar();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al registrar");
    } finally {
      setProcesando(null);
    }
  }

  async function handleEliminar(p: ProductoInventario) {
    if (
      !confirm(
        "Eliminar \"" +
          p.descripcion +
          "\" de " +
          p.operadorNombre +
          "?\n\nEsta accion no se puede deshacer."
      )
    )
      return;
    try {
      await eliminarProducto(p.id);
      toast.success("Producto eliminado");
      await cargar();
    } catch (e) {
      console.error(e);
      toast.error("Error al eliminar");
    }
  }

  if (!usuario) return null;

  return (
    <>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Users className="w-8 h-8 text-slate-400" />
            Inventario general
          </h1>
          <p className="text-slate-500 mt-1">
            {filtrados.length} producto{filtrados.length !== 1 ? "s" : ""} ·{" "}
            {new Set(filtrados.map((p) => p.operadorUid)).size} operador
            {new Set(filtrados.map((p) => p.operadorUid)).size !== 1
              ? "es"
              : ""}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por descripcion, linea, operador, montacargas..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand/40"
            />
          </div>

          <div className="flex flex-wrap gap-4">
            <div className="flex-1 min-w-[180px]">
              <div className="flex items-center gap-1.5 mb-1.5">
                <Users className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Operador
                </span>
              </div>
              <select
                value={filtroOperador}
                onChange={(e) => setFiltroOperador(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                <option value="todos">Todos</option>
                {operadoresConInv.map((o) => (
                  <option key={o.uid} value={o.uid}>
                    {o.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 min-w-[180px]">
              <div className="flex items-center gap-1.5 mb-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Línea
                </span>
              </div>
              <select
                value={filtroLinea}
                onChange={(e) => setFiltroLinea(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                <option value="todas">Todas</option>
                {lineas.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {cargando ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-brand" />
          </div>
        ) : filtrados.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center">
            <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-700 font-semibold">
              No hay inventarios registrados
            </p>
            <p className="text-slate-400 text-sm mt-1">
              Cuando los operadores creen productos aparecerán aquí.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="hidden lg:grid grid-cols-[140px,1fr,120px,120px,180px,80px] gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <div>Operador</div>
              <div>Producto</div>
              <div>Linea</div>
              <div className="text-right">Stock</div>
              <div className="text-center">Registrar</div>
              <div className="text-center">Acciones</div>
            </div>

            <div className="divide-y divide-slate-100">
              {filtrados.map((p) => {
                const op = usuarios[p.operadorUid];
                const color = op?.colorTarjeta ?? "#64748b";
                const iniciales = (op?.nombre ?? p.operadorNombre)
                  .split(" ")
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();
                const unidad = p.unidadMedida === "kg" ? "kg" : "pz";
                const stockBajo = p.stockActual <= 100;
                const cant = cantidades[p.id] ?? "";

                return (
                  <div
                    key={p.id}
                    className="grid grid-cols-1 lg:grid-cols-[140px,1fr,120px,120px,180px,80px] gap-3 px-4 py-3 items-center hover:bg-slate-50 transition"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: color }}
                      >
                        {iniciales}
                      </div>
                      <span className="text-xs font-semibold text-slate-700 truncate">
                        {op?.nombre ?? p.operadorNombre}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">
                        {p.descripcion}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Ultimo cambio: {p.ultimoEnModificarNombre}
                        {p.ultimoEnModificarFecha ? " · " + formatFechaInteligente(p.ultimoEnModificarFecha) : ""}
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-brand bg-brand/10 px-2 py-0.5 rounded-full">
                        {p.linea}
                      </span>
                    </div>

                    <div className="text-right">
                      <div
                        className={cn(
                          "font-mono text-base font-bold tabular-nums",
                          stockBajo ? "text-red-600" : "text-green-700"
                        )}
                      >
                        {p.stockActual.toLocaleString()}{" "}
                        <span className="text-[10px] font-normal">
                          {unidad}
                        </span>
                      </div>
                      {p.totalEntregado > 0 && (
                        <div className="text-[10px] text-slate-400">
                          -{p.totalEntregado.toLocaleString()} entregado
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={cant}
                        onChange={(e) =>
                          setCantidades((prev) => ({
                            ...prev,
                            [p.id]: e.target.value,
                          }))
                        }
                        placeholder="Cant."
                        className="w-16 px-2 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 font-mono"
                      />
                      <button
                        onClick={() => registrar(p, "entrada")}
                        disabled={procesando === p.id + "-entrada" || !cant}
                        className="w-8 h-8 rounded-lg bg-blue-500 text-white hover:bg-blue-600 transition disabled:opacity-40 flex items-center justify-center font-bold text-lg leading-none"
                        title="Sumar"
                      >
                        {procesando === p.id + "-entrada" ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          "+"
                        )}
                      </button>
                      <button
                        onClick={() => registrar(p, "salida")}
                        disabled={procesando === p.id + "-salida" || !cant}
                        className="w-8 h-8 rounded-lg bg-brand text-white hover:bg-brand-dark transition disabled:opacity-40 flex items-center justify-center font-bold text-lg leading-none"
                        title="Restar"
                      >
                        {procesando === p.id + "-salida" ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          "−"
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={() => setProductoHistorial(p)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-brand hover:bg-brand/10 transition"
                        title="Ver historial"
                      >
                        <History className="w-4 h-4" />
                      </button>
                      {esAdmin && (
                        <button
                          onClick={() => handleEliminar(p)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                          title="Eliminar producto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <ModalVerHistorial
        producto={productoHistorial}
        onCerrar={() => setProductoHistorial(null)}
      />
    </>
  );
}

