import { useEffect, useState, useMemo } from "react";
import {
  obtenerPedidos,
  eliminarPedido,
  limpiarPedidosViejos,
} from "@/lib/pedidos";
import { ModalCrearPedido } from "./ModalCrearPedido";
import { ModalEditarPedido } from "./ModalEditarPedido";
import { useUsuarios } from "@/hooks/useUsuarios";
import { useAuthStore } from "@/store/authStore";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Loader2,
  Plus,
  ShoppingCart,
  Search,
  Pencil,
  Trash2,
  Package,
  Truck,
} from "lucide-react";
import type { Pedido, TipoCarga } from "@/types";

const TIPO_LABEL: Record<TipoCarga, string> = {
  sencillo: "Sencillo",
  full: "Full",
  no_aplica: "No aplica",
};

const TIPO_COLOR: Record<TipoCarga, string> = {
  sencillo: "bg-blue-100 text-blue-700",
  full: "bg-purple-100 text-purple-700",
  no_aplica: "bg-slate-100 text-slate-600",
};

export function PaginaPedidos() {
  const { usuario } = useAuthStore();
  const { usuarios } = useUsuarios();
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [modalCrear, setModalCrear] = useState(false);
  const [pedidoEditar, setPedidoEditar] = useState<Pedido | null>(null);

  const esSupervisor =
    usuario?.rol === "admin" || usuario?.rol === "supervisor";

  async function cargar() {
    setCargando(true);
    try {
      await limpiarPedidosViejos();
      const items = await obtenerPedidos(3);
      setPedidos(items);
    } catch (e) {
      console.error(e);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  const filtrados = useMemo(() => {
    if (!busqueda.trim()) return pedidos;
    const q = busqueda.toLowerCase();
    return pedidos.filter(
      (p) =>
        p.material.toLowerCase().includes(q) ||
        p.solicitadoPorNombre.toLowerCase().includes(q) ||
        p.montacargas.toLowerCase().includes(q) ||
        p.notas.toLowerCase().includes(q)
    );
  }, [pedidos, busqueda]);

  async function handleEliminar(p: Pedido) {
    if (!confirm("Eliminar pedido de " + p.material + "?")) return;
    try {
      await eliminarPedido(p.id);
      toast.success("Pedido eliminado");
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
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
              <ShoppingCart className="w-8 h-8 text-slate-400" />
              Pedidos
            </h1>
            <p className="text-slate-500 mt-1">
              {filtrados.length} pedido{filtrados.length !== 1 ? "s" : ""} ·
              ultimos 3 dias
            </p>
          </div>
          <button
            onClick={() => setModalCrear(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition"
          >
            <Plus className="w-4 h-4" />
            Nuevo pedido
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por material, persona, montacargas..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand/40"
            />
          </div>
        </div>

        {cargando ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-brand" />
          </div>
        ) : filtrados.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center">
            <ShoppingCart className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-700 font-semibold">
              No hay pedidos
            </p>
            <p className="text-slate-400 text-sm mt-1">
              Los pedidos se guardan por 3 dias.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {/* Header tabla */}
            <div className="hidden lg:grid grid-cols-[140px,1fr,80px,110px,1fr,140px,80px] gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <div>Solicitado por</div>
              <div>Material</div>
              <div className="text-center">Cantidad</div>
              <div className="text-center">Tipo</div>
              <div>Notas</div>
              <div>Fecha</div>
              {esSupervisor && <div className="text-center">Acciones</div>}
            </div>

            <div className="divide-y divide-slate-100">
              {filtrados.map((p) => {
                const color = usuarios[p.solicitadoPorUid]?.colorTarjeta ?? "#64748b";
                const iniciales = p.solicitadoPorNombre
                  .split(" ")
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();
                const fecha = new Date(p.creadoEn);

                return (
                  <div
                    key={p.id}
                    className="grid grid-cols-1 lg:grid-cols-[140px,1fr,80px,110px,1fr,140px,80px] gap-3 px-4 py-3 items-center hover:bg-slate-50 transition"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: color }}
                      >
                        {iniciales}
                      </div>
                      <span className="text-xs font-semibold text-slate-700 truncate">
                        {p.solicitadoPorNombre}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">
                        {p.material}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Truck className="w-3 h-3" />
                        {p.montacargas}
                      </div>
                    </div>

                    <div className="text-center">
                      <span className="font-mono font-bold text-slate-700">
                        {p.cantidad.toLocaleString()}
                      </span>
                    </div>

                    <div className="text-center">
                      <span
                        className={cn(
                          "text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full",
                          TIPO_COLOR[p.tipoCarga]
                        )}
                      >
                        {TIPO_LABEL[p.tipoCarga]}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <span className="text-xs text-slate-500 truncate block">
                        {p.notas || "—"}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500">
                      <div className="font-semibold text-slate-700">
                        {fecha.toLocaleTimeString("es-MX", {
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        })}
                      </div>
                      <div className="text-[10px]">
                        {fecha.toLocaleDateString("es-MX", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </div>
                      {p.editadoPorNombre && (
                        <div className="text-[9px] text-slate-400 mt-0.5">
                          Editado: {p.editadoPorNombre}
                        </div>
                      )}
                    </div>

                    {esSupervisor && (
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => setPedidoEditar(p)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-brand hover:bg-brand/10 transition"
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleEliminar(p)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <ModalCrearPedido
        abierto={modalCrear}
        onCerrar={() => setModalCrear(false)}
        onCreado={cargar}
      />
      <ModalEditarPedido
        pedido={pedidoEditar}
        onCerrar={() => setPedidoEditar(null)}
        onActualizado={cargar}
      />
    </>
  );
}
