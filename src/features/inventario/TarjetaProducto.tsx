import { useState } from "react";
import { toast } from "sonner";
import { Loader2, History, Package, PackageMinus, PackagePlus } from "lucide-react";
import { registrarMovimiento } from "@/lib/inventario";
import { cn } from "@/lib/utils";
import type { ProductoInventario } from "@/types";
import { useAuthStore } from "@/store/authStore";

interface Props {
  producto: ProductoInventario;
  onActualizado?: () => void;
  onVerHistorial?: (p: ProductoInventario) => void;
  mostrarOperador?: boolean;
}

export function TarjetaProducto({
  producto,
  onActualizado,
  onVerHistorial,
  mostrarOperador,
}: Props) {
  const { usuario } = useAuthStore();
  const [cantidadEntregar, setCantidadEntregar] = useState("");
  const [procesando, setProcesando] = useState(false);

  const unidadTexto =
    producto.unidadMedida === "kg" ? "kg" : producto.unidadMedida === "unidad" ? "pz" : "";

  async function handleSalida() {
    if (!usuario) return;
    const cant = parseFloat(cantidadEntregar);
    if (isNaN(cant) || cant <= 0) {
      toast.error("Ingresa una cantidad valida");
      return;
    }
    if (cant > producto.stockActual) {
      toast.error("No hay suficiente stock");
      return;
    }

    setProcesando(true);
    try {
      await registrarMovimiento({
        productoId: producto.id,
        tipo: "salida",
        cantidad: cant,
        motivo: "Entrega desde inventario",
        uid: usuario.uid,
        nombre: usuario.nombre,
      });
      toast.success("Entrega registrada: " + cant + " " + unidadTexto);
      setCantidadEntregar("");
      onActualizado?.();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al registrar");
    } finally {
      setProcesando(false);
    }
  }

  async function handleEntrada() {
    if (!usuario) return;
    const cant = parseFloat(cantidadEntregar);
    if (isNaN(cant) || cant <= 0) {
      toast.error("Ingresa una cantidad valida");
      return;
    }

    setProcesando(true);
    try {
      await registrarMovimiento({
        productoId: producto.id,
        tipo: "entrada",
        cantidad: cant,
        motivo: "Entrada al inventario",
        uid: usuario.uid,
        nombre: usuario.nombre,
      });
      toast.success("Entrada registrada: " + cant + " " + unidadTexto);
      setCantidadEntregar("");
      onActualizado?.();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al registrar");
    } finally {
      setProcesando(false);
    }
  }

  const stockBajo =
    producto.stockActual <= producto.cantidadInicial * 0.2;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 hover:border-slate-300 transition overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-brand bg-brand/10 px-2 py-0.5 rounded-full">
            {producto.linea}
          </span>
          {mostrarOperador && (
            <span className="text-xs text-slate-500">
              · {producto.operadorNombre}
            </span>
          )}
        </div>
        {onVerHistorial && (
          <button
            onClick={() => onVerHistorial(producto)}
            className="text-xs text-slate-500 hover:text-brand flex items-center gap-1 font-semibold"
          >
            <History className="w-3 h-3" />
            Historial
          </button>
        )}
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900 leading-tight">
              {producto.descripcion}
            </h3>
            <div className="text-xs text-slate-500 mt-0.5">
              Inicial: {producto.cantidadInicial.toLocaleString()} {unidadTexto}
            </div>
          </div>
          <div className={cn(
            "text-right shrink-0 px-2.5 py-1.5 rounded-lg",
            stockBajo ? "bg-red-50" : "bg-green-50"
          )}>
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
              Stock
            </div>
            <div className={cn(
              "text-lg font-extrabold tabular-nums leading-none",
              stockBajo ? "text-red-600" : "text-green-700"
            )}>
              {producto.stockActual.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-500 font-semibold">
              {unidadTexto}
            </div>
          </div>
        </div>

        {producto.totalEntregado > 0 && (
          <div className="text-xs text-slate-500 bg-slate-50 rounded-lg px-2 py-1.5 flex items-center justify-between">
            <span>Total entregado (historico)</span>
            <span className="font-mono font-bold text-slate-700">
              {producto.totalEntregado.toLocaleString()} {unidadTexto}
            </span>
          </div>
        )}

        {/* Input de entrega + botones */}
        <div className="grid grid-cols-[1fr,auto,auto] gap-2 items-stretch">
          <input
            type="number"
            step="0.01"
            min="0"
            value={cantidadEntregar}
            onChange={(e) => setCantidadEntregar(e.target.value)}
            placeholder={"Cantidad " + unidadTexto}
            className="px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 font-mono text-sm"
          />
          <button
            onClick={handleEntrada}
            disabled={procesando || !cantidadEntregar}
            className="px-3 rounded-lg bg-blue-500 text-white font-semibold hover:bg-blue-600 transition disabled:opacity-50 flex items-center justify-center"
            title="Registrar entrada"
          >
            {procesando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <PackagePlus className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={handleSalida}
            disabled={procesando || !cantidadEntregar}
            className="px-3 rounded-lg bg-brand text-white font-semibold hover:bg-brand-dark transition disabled:opacity-50 flex items-center justify-center"
            title="Registrar entrega (salida)"
          >
            {procesando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <PackageMinus className="w-4 h-4" />
            )}
          </button>
        </div>

        {producto.ultimoEnModificarUid && (
          <div className="text-[10px] text-slate-400 text-right">
            Ultimo cambio: {producto.ultimoEnModificarNombre}
          </div>
        )}
      </div>
    </div>
  );
}
