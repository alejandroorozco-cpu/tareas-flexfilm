import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { obtenerMovimientosProducto } from "@/lib/inventario";
import { formatFecha, formatHora } from "@/lib/tiempo";
import { Loader2, PackagePlus, PackageMinus, Clock } from "lucide-react";
import type { MovimientoInventario, ProductoInventario } from "@/types";
import { cn } from "@/lib/utils";

interface Props {
  producto: ProductoInventario | null;
  onCerrar: () => void;
}

export function ModalVerHistorial({ producto, onCerrar }: Props) {
  const [movimientos, setMovimientos] = useState<MovimientoInventario[]>([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    if (!producto) return;
    setCargando(true);
    obtenerMovimientosProducto(producto.id, 5)
      .then(setMovimientos)
      .catch((e) => console.error(e))
      .finally(() => setCargando(false));
  }, [producto]);

  if (!producto) return null;

  const unidadTexto =
    producto.unidadMedida === "kg" ? "kg" : "pz";

  return (
    <Modal
      abierto={!!producto}
      onCerrar={onCerrar}
      titulo={"Historial · " + producto.descripcion}
      subtitulo={
        producto.linea + " · " + producto.operadorNombre + " · " + producto.montacargas
      }
      ancho="lg"
    >
      <div className="p-6 space-y-4">
        {/* Resumen del producto */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-slate-50 rounded-lg p-3">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
              Inicial
            </div>
            <div className="text-lg font-bold text-slate-700 tabular-nums">
              {producto.cantidadInicial.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-500">{unidadTexto}</div>
          </div>
          <div className="bg-green-50 rounded-lg p-3">
            <div className="text-[10px] font-bold uppercase tracking-wide text-green-700">
              Stock actual
            </div>
            <div className="text-lg font-bold text-green-700 tabular-nums">
              {producto.stockActual.toLocaleString()}
            </div>
            <div className="text-[10px] text-green-700">{unidadTexto}</div>
          </div>
          <div className="bg-brand/5 rounded-lg p-3">
            <div className="text-[10px] font-bold uppercase tracking-wide text-brand">
              Total entregado
            </div>
            <div className="text-lg font-bold text-brand tabular-nums">
              {producto.totalEntregado.toLocaleString()}
            </div>
            <div className="text-[10px] text-brand">{unidadTexto}</div>
          </div>
        </div>

        {/* Lista de movimientos */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Ultimos 5 dias
            </span>
          </div>

          {cargando ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-brand" />
            </div>
          ) : movimientos.length === 0 ? (
            <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-6 text-center">
              <p className="text-slate-500 text-sm">
                Sin movimientos en los ultimos 5 dias
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {movimientos.map((m) => {
                const esEntrada = m.tipo === "entrada";
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-lg border",
                      esEntrada
                        ? "bg-blue-50 border-blue-200"
                        : "bg-amber-50 border-amber-200"
                    )}
                  >
                    <div
                      className={cn(
                        "w-9 h-9 rounded-lg flex items-center justify-center shrink-0",
                        esEntrada ? "bg-blue-500" : "bg-amber-500"
                      )}
                    >
                      {esEntrada ? (
                        <PackagePlus className="w-4 h-4 text-white" />
                      ) : (
                        <PackageMinus className="w-4 h-4 text-white" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "text-sm font-bold",
                            esEntrada ? "text-blue-700" : "text-amber-700"
                          )}
                        >
                          {esEntrada ? "+" : "-"}
                          {m.cantidad.toLocaleString()} {unidadTexto}
                        </span>
                        <span className="text-xs text-slate-500">
                          {esEntrada ? "Entrada" : "Entrega"}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {m.motivo} · <b>{m.nombre}</b>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-semibold text-slate-700">
                        {formatHora(m.fecha)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {formatFecha(m.fecha)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
