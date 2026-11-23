import { useState, useEffect } from "react";
import { X, Plus } from "lucide-react";
import type { CampoTransporte, Consignatario, LineaTransporte } from "../types";

interface Props {
  abierto: boolean;
  campo: CampoTransporte | null;
  consignatarios?: Consignatario[];
  lineasTransporte?: LineaTransporte[];
  onAgregar: (
    valor: string,
    extra?: {
      direccion?: string;
      consignatarioId?: number | null;
      lineaTransporteId?: number | null;
      rfc?: string;
      autorizacion_ambiental?: string;
      vigencia_autorizacion?: string;
      permiso_sct?: string;
      autorizacion_transporte_ambiental?: string;
    }
  ) => void;
  onCancelar: () => void;
}

const TITULOS: Record<CampoTransporte, string> = {
  caja_no: "Agregar Nuevo No. de Caja",
  placas_caja: "Agregar Nuevas Placas de Caja",
  conductor: "Agregar Nuevo Conductor",
  consignatario: "Agregar Nuevo Consignatario",
  linea_transporte: "Agregar Nueva Línea de Transporte",
};

const PLACEHOLDERS: Record<CampoTransporte, string> = {
  caja_no: "Ej. 5 o R-12",
  placas_caja: "Ej. 89AB12C",
  conductor: "Ej. JUAN PEREZ",
  consignatario: "Ej. RECICLADORA DEL NORTE SA DE CV",
  linea_transporte: "Ej. TRANSPORTES INDUSTRIALES DEL GOLFO",
};

export function ModalAgregarOpcion({
  abierto,
  campo,
  consignatarios = [],
  lineasTransporte = [],
  onAgregar,
  onCancelar,
}: Props) {
  const [valor, setValor] = useState("");
  const [direccion, setDireccion] = useState("");
  const [rfc, setRfc] = useState("");
  const [autorizacionAmbiental, setAutorizacionAmbiental] = useState("");
  const [vigenciaAutorizacion, setVigenciaAutorizacion] = useState("");
  const [permisoSct, setPermisoSct] = useState("");
  const [consignatarioId, setConsignatarioId] = useState<string>("");
  const [lineaTransporteId, setLineaTransporteId] = useState<string>("");

  useEffect(() => {
    if (abierto) {
      setValor("");
      setDireccion("");
      setRfc("");
      setAutorizacionAmbiental("");
      setVigenciaAutorizacion("");
      setPermisoSct("");
      setConsignatarioId(consignatarios[0]?.id ? String(consignatarios[0].id) : "");
      setLineaTransporteId(lineasTransporte[0]?.id ? String(lineasTransporte[0].id) : "");
    }
  }, [abierto, consignatarios, lineasTransporte]);

  if (!abierto || !campo) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valor.trim()) return;
    if (campo === "consignatario" && !direccion.trim()) return;

    onAgregar(valor, {
      direccion: campo === "consignatario" ? direccion : undefined,
      consignatarioId: campo === "conductor" && consignatarioId ? Number(consignatarioId) : null,
      lineaTransporteId: campo === "conductor" && lineaTransporteId ? Number(lineaTransporteId) : null,
      rfc: rfc || undefined,
      autorizacion_ambiental: campo === "consignatario" ? autorizacionAmbiental || undefined : undefined,
      autorizacion_transporte_ambiental: campo === "linea_transporte" ? autorizacionAmbiental || undefined : undefined,
      vigencia_autorizacion: vigenciaAutorizacion || undefined,
      permiso_sct: campo === "linea_transporte" ? permisoSct || undefined : undefined,
    });
    setValor("");
    setDireccion("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-slate-900">{TITULOS[campo]}</h3>
          <button
            type="button"
            onClick={onCancelar}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {campo === "consignatario" ? "Razón Social / Nombre *" : "Nombre / Valor *"}
            </label>
            <input
              type="text"
              autoFocus
              value={valor}
              onChange={(e) =>
                setValor(campo === "consignatario" || campo === "linea_transporte" ? e.target.value : e.target.value.toUpperCase())
              }
              placeholder={PLACEHOLDERS[campo]}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
            />
          </div>

          {campo === "consignatario" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Dirección Completa *</label>
                <textarea
                  rows={2}
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                  placeholder="Calle, Número, Colonia, Ciudad, Estado, C.P."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">RFC (Opcional)</label>
                  <input
                    type="text"
                    value={rfc}
                    onChange={(e) => setRfc(e.target.value.toUpperCase())}
                    placeholder="Ej. RIM980101ABC"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Vigencia Autorización (Opc.)</label>
                  <input
                    type="date"
                    value={vigenciaAutorizacion}
                    onChange={(e) => setVigenciaAutorizacion(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Autorización SEMARNAT / SEDUMA (Opcional)
                </label>
                <input
                  type="text"
                  value={autorizacionAmbiental}
                  onChange={(e) => setAutorizacionAmbiental(e.target.value.toUpperCase())}
                  placeholder="Ej. SEDUMA-RME-28-001"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg uppercase"
                />
              </div>
            </>
          )}

          {campo === "linea_transporte" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">RFC (Opcional)</label>
                  <input
                    type="text"
                    value={rfc}
                    onChange={(e) => setRfc(e.target.value.toUpperCase())}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Permiso SCT (Opcional)</label>
                  <input
                    type="text"
                    value={permisoSct}
                    onChange={(e) => setPermisoSct(e.target.value.toUpperCase())}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Autorización Ambiental (Opc.)</label>
                  <input
                    type="text"
                    value={autorizacionAmbiental}
                    onChange={(e) => setAutorizacionAmbiental(e.target.value.toUpperCase())}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Vigencia (Opcional)</label>
                  <input
                    type="date"
                    value={vigenciaAutorizacion}
                    onChange={(e) => setVigenciaAutorizacion(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </>
          )}

          {campo === "conductor" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Consignatario Asignado por Defecto
                </label>
                <select
                  value={consignatarioId}
                  onChange={(e) => setConsignatarioId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
                >
                  <option value="">-- Sin asignar --</option>
                  {consignatarios.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Línea de Transporte por Defecto
                </label>
                <select
                  value={lineaTransporteId}
                  onChange={(e) => setLineaTransporteId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
                >
                  <option value="">-- Sin asignar --</option>
                  {lineasTransporte.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onCancelar}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!valor.trim() || (campo === "consignatario" && !direccion.trim())}
              className="flex items-center gap-1 px-4 py-2 text-sm font-semibold text-white bg-brand hover:bg-brand-dark disabled:opacity-50 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" /> Guardar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}