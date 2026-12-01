import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Mail, Plus, Search, Trash2, X } from "lucide-react";
import {
  buscarValesRelacionadosParaStock,
  construirCuerpoCorreoVales,
  type ValeCandidatoStock,
} from "../utils/valesStockMatchService";

interface BuscadorValesLoteModalProps {
  abierto: boolean;
  codigoInicial?: string;
  descripcionInicial?: string;
  onCerrar: () => void;
}

export function BuscadorValesLoteModal({
  abierto,
  codigoInicial = "",
  descripcionInicial = "",
  onCerrar,
}: BuscadorValesLoteModalProps) {
  const [codigo, setCodigo] = useState(codigoInicial);
  const [descripcion, setDescripcion] = useState(descripcionInicial);
  const [referenciaExtra, setReferenciaExtra] = useState("");
  const [candidatos, setCandidatos] = useState<ValeCandidatoStock[]>([]);
  const [cargando, setCargando] = useState(false);
  const [loteCorreo, setLoteCorreo] = useState<ValeCandidatoStock[]>([]);
  const [destinatario, setDestinatario] = useState("");

  const ejecutarBusqueda = async (c: string, d: string, ref: string) => {
    setCargando(true);
    try {
      const res = await buscarValesRelacionadosParaStock({
        codigo: c,
        descripcion: d,
        referenciaExtra: ref,
      });
      setCandidatos(res);
    } catch (e) {
      toast.error("Error buscando vales: " + (e as Error).message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (!abierto) return;
    setCodigo(codigoInicial);
    setDescripcion(descripcionInicial);
    setReferenciaExtra("");
    void ejecutarBusqueda(codigoInicial, descripcionInicial, "");
  }, [abierto, codigoInicial, descripcionInicial]);

  if (!abierto) return null;

  const agregarAlLote = (vale: ValeCandidatoStock) => {
    setLoteCorreo((prev) => {
      if (prev.some((x) => x.numeroVale === vale.numeroVale)) return prev;
      return [...prev, vale];
    });
    toast.success(`Vale #${vale.numeroVale} agregado al lote`);
  };

  const quitarDelLote = (numeroVale: number) => {
    setLoteCorreo((prev) => prev.filter((x) => x.numeroVale !== numeroVale));
  };

  const textoCorreo = construirCuerpoCorreoVales(loteCorreo);

  const copiarTexto = async () => {
    if (!loteCorreo.length) {
      toast.info("Agrega al menos un vale al lote primero");
      return;
    }
    try {
      await navigator.clipboard.writeText(textoCorreo);
      toast.success("Resumen de vales copiado al portapapeles");
    } catch {
      toast.error("No se pudo copiar al portapapeles");
    }
  };

  const abrirMailto = () => {
    if (!loteCorreo.length) {
      toast.info("Agrega al menos un vale al lote primero");
      return;
    }
    const asunto = encodeURIComponent(
      `Vales manuales (${loteCorreo.map((v) => `#${v.numeroVale}`).join(", ")})`
    );
    const cuerpo = encodeURIComponent(textoCorreo);
    const para = encodeURIComponent(destinatario.trim());
    window.location.href = `mailto:${para}?subject=${asunto}&body=${cuerpo}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Relacionar Vales Manuales y Armar Envío en Lote
            </h3>
            <p className="text-[11px] text-slate-500">
              Busca por código, palabras de descripción o PO/referencia y junta varios vales para correo.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Código
              </label>
              <input
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                placeholder="Ej. SP2480251"
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white uppercase"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Descripción / Palabras clave
              </label>
              <input
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Ej. MALLA ROLADA, CHROME PLATED..."
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                PO / Referencia extra
              </label>
              <div className="flex gap-1.5">
                <input
                  value={referenciaExtra}
                  onChange={(e) => setReferenciaExtra(e.target.value)}
                  placeholder="PO o folio"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white uppercase"
                />
                <button
                  type="button"
                  onClick={() => void ejecutarBusqueda(codigo, descripcion, referenciaExtra)}
                  disabled={cargando}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 shrink-0 inline-flex items-center gap-1"
                >
                  <Search className="w-3.5 h-3.5" />
                  Buscar
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="font-bold text-slate-700">
                Vales encontrados ({candidatos.length})
              </div>
              {cargando ? (
                <div className="text-slate-400 py-4">Buscando coincidencias en vales…</div>
              ) : candidatos.length === 0 ? (
                <div className="text-slate-400 border border-dashed border-slate-200 rounded-xl p-4">
                  Sin coincidencias. Intenta agregar palabras de la descripción o una PO/referencia.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {candidatos.map((v) => {
                    const yaEnLote = loteCorreo.some((x) => x.numeroVale === v.numeroVale);
                    return (
                      <div
                        key={v.id}
                        className="border border-slate-200 rounded-xl p-2.5 bg-white space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900">#{v.numeroVale}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                v.estado === "Abierto"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {v.estado}
                            </span>
                            <span className="text-[11px] text-blue-700 font-semibold">
                              {v.motivoCoincidencia}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={yaEnLote}
                            onClick={() => agregarAlLote(v)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-40 inline-flex items-center gap-1 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {yaEnLote ? "En lote" : "Agregar"}
                          </button>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {v.solicitante} · {v.area} / {v.linea}
                        </div>
                        <div className="text-[11px] text-slate-500 space-y-0.5">
                          {v.materialesResumen.slice(0, 3).map((m, idx) => (
                            <div key={idx} className="truncate">• {m}</div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">
                  Lote para correo ({loteCorreo.length} vales)
                </span>
                {loteCorreo.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLoteCorreo([])}
                    className="text-[11px] text-red-600 hover:underline font-semibold"
                  >
                    Limpiar lote
                  </button>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Para (opcional, separa con coma)
                </label>
                <input
                  value={destinatario}
                  onChange={(e) => setDestinatario(e.target.value)}
                  placeholder="correo@empresa.com"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                />
              </div>

              {loteCorreo.length === 0 ? (
                <div className="text-slate-400 text-[11px] py-4">
                  Selecciona vales de la izquierda para juntarlos aquí y enviarlos juntos.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {loteCorreo.map((v) => (
                    <div
                      key={v.numeroVale}
                      className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                    >
                      <span className="font-semibold text-slate-800">
                        #{v.numeroVale} — {v.solicitante}
                      </span>
                      <button
                        type="button"
                        onClick={() => quitarDelLote(v.numeroVale)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void copiarTexto()}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold hover:bg-slate-100 inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copiar resumen
                </button>
                <button
                  type="button"
                  onClick={abrirMailto}
                  className="px-3 py-2 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 inline-flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Abrir correo
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}