import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import {
  obtenerProductosOperador,
  limpiarMovimientosViejos,
  registrarMovimiento,
  eliminarProducto,
} from "@/lib/inventario";
import { ModalCrearProducto } from "./ModalCrearProducto";
import { ModalVerHistorial } from "./ModalVerHistorial";
import { toast } from "sonner";
import { formatFechaInteligente } from "@/lib/tiempo";
import { cn } from "@/lib/utils";
import {
  Loader2,
  Plus,
  Package,
  AlertCircle,
  History,
  Trash2,
} from "lucide-react";
import type { ProductoInventario } from "@/types";

export function PaginaInventarioPersonal() {
  const { usuario } = useAuthStore();
  const [productos, setProductos] = useState<ProductoInventario[]>([]);
  const [cargando, setCargando] = useState(true);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [productoHistorial, setProductoHistorial] =
    useState<ProductoInventario | null>(null);
  const [cantidades, setCantidades] = useState<Record<string, string>>({});
  const [procesando, setProcesando] = useState<string | null>(null);

  const esAdmin =
    usuario?.rol === "admin" || usuario?.rol === "supervisor";

  async function cargar() {
    if (!usuario) return;
    setCargando(true);
    try {
      const items = await obtenerProductosOperador(usuario.uid);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario?.uid]);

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
            ? "Entrada al inventario"
            : "Entrega desde inventario",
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
        "Eliminar \"" + p.descripcion + "\" del inventario?\n\nEsta accion no se puede deshacer."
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

  if (!usuario.montacargasAsignado) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto">
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center">
          <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-amber-800">
            Sin montacargas asignado
          </h2>
          <p className="text-amber-700 mt-1 text-sm">
            Asigna tu montacargas en el panel principal antes de usar el
            inventario.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
              <Package className="w-8 h-8 text-slate-400" />
              Mi inventario
            </h1>
            <p className="text-slate-500 mt-1">
              {productos.length} producto{productos.length !== 1 ? "s" : ""} en{" "}
              <span className="font-mono font-semibold">
                {usuario.montacargasAsignado}
              </span>
            </p>
          </div>
          <button
            onClick={() => setModalAbierto(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition"
          >
            <Plus className="w-4 h-4" />
            Nuevo producto
          </button>
        </div>

        {cargando ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-brand" />
          </div>
        ) : productos.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center">
            <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-700 font-semibold">
              No tienes productos en tu inventario
            </p>
            <p className="text-slate-400 text-sm mt-1">
              Crea el primero con el boton de arriba.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="hidden lg:grid grid-cols-[140px,1fr,120px,120px,180px,80px] gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <div>Linea</div>
              <div>Producto</div>
              <div>Unidad</div>
              <div className="text-right">Stock</div>
              <div className="text-center">Registrar</div>
              <div className="text-center">Acciones</div>
            </div>

            <div className="divide-y divide-slate-100">
              {productos.map((p) => {
                const unidad = p.unidadMedida === "kg" ? "kg" : "pz";
                const stockBajo = p.stockActual <= 100;
                const cant = cantidades[p.id] ?? "";

                return (
                  <div
                    key={p.id}
                    className="grid grid-cols-1 lg:grid-cols-[140px,1fr,120px,120px,180px,80px] gap-3 px-4 py-3 items-center hover:bg-slate-50 transition"
                  >
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-brand bg-brand/10 px-2 py-0.5 rounded-full">
                        {p.linea}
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
                      <span className="text-xs text-slate-500">
                        {p.unidadMedida === "kg" ? "Kilos" : "Unidades"}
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
                        title="Sumar al stock"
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
                        title="Restar del stock"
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

      <ModalCrearProducto
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        onCreado={cargar}
      />
      <ModalVerHistorial
        producto={productoHistorial}
        onCerrar={() => setProductoHistorial(null)}
      />
    </>
  );
}

