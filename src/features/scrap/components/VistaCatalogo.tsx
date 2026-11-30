import { useState, useEffect, useMemo } from "react";
import { Plus, Pencil, Trash2, Check, X } from "lucide-react";
import { toast } from "sonner";
import type { Material, NuevoMaterialForm } from "../types";
import { actualizarMaterial } from "../services/scrapService";

interface Props {
  materiales: Material[];
  nuevoMaterial: NuevoMaterialForm;
  setNuevoMaterial: React.Dispatch<React.SetStateAction<NuevoMaterialForm>>;
  editandoId: number | null;
  setEditandoId: React.Dispatch<React.SetStateAction<number | null>>;
  editForm: Material | null;
  setEditForm: React.Dispatch<React.SetStateAction<Material | null>>;
  agregarMaterial: () => void;
  guardarEdicion: () => void;
  solicitarEliminarMaterial: (id: number) => void;
  cargarMateriales?: () => Promise<void> | void;
}

const OPCION_AGREGAR_TIPO = "__AGREGAR_TIPO__";
const TIPOS_OPERACION_BASE = ["VENTA", "SERVICIO"];

function bloquearTeclasInvalidas(e: React.KeyboardEvent<HTMLInputElement>) {
  if (["-", "+", "e", "E"].includes(e.key)) {
    e.preventDefault();
  }
}

export function VistaCatalogo({
  materiales,
  nuevoMaterial,
  setNuevoMaterial,
  editandoId,
  setEditandoId,
  editForm,
  setEditForm,
  agregarMaterial,
  guardarEdicion,
  solicitarEliminarMaterial,
  cargarMateriales,
}: Props) {
  const [listaMateriales, setListaMateriales] = useState<Material[]>(materiales);
  const [tiposExtra, setTiposExtra] = useState<string[]>([]);
  const [agregandoTipoEn, setAgregandoTipoEn] = useState<"nuevo" | "editar" | "fila" | null>(null);
  const [filaAgregandoId, setFilaAgregandoId] = useState<number | null>(null);
  const [guardandoFilaId, setGuardandoFilaId] = useState<number | null>(null);
  const [textoNuevoTipo, setTextoNuevoTipo] = useState("");

  useEffect(() => {
    setListaMateriales(materiales);
  }, [materiales]);

  useEffect(() => {
    if (cargarMateriales) {
      void cargarMateriales();
    }
  }, [cargarMateriales]);

  const opcionesTipoOperacion = useMemo(() => {
    const deMateriales = listaMateriales
      .map((m) => (m.tipo_operacion || "").trim().toUpperCase())
      .filter(Boolean);
    return Array.from(new Set([...TIPOS_OPERACION_BASE, ...tiposExtra, ...deMateriales]));
  }, [listaMateriales, tiposExtra]);

  useEffect(() => {
    if (!nuevoMaterial.tipo_operacion) {
      setNuevoMaterial((prev) => ({
        ...prev,
        tipo_operacion: prev.tipo_operacion || "VENTA",
      }));
    }
  }, [nuevoMaterial.tipo_operacion, setNuevoMaterial]);

  async function guardarTipoEnFila(mat: Material, nuevoValor: string) {
    const limpio = nuevoValor.trim().toUpperCase() || "VENTA";
    const anterior = mat.tipo_operacion ?? null;

    setListaMateriales((prev) =>
      prev.map((item) => (item.id === mat.id ? { ...item, tipo_operacion: limpio } : item))
    );

    setGuardandoFilaId(mat.id);
    try {
      const { error } = await actualizarMaterial({
        id: mat.id,
        codigo: mat.codigo,
        nombre_comun: mat.nombre_comun,
        unidad: mat.unidad,
        precio: mat.precio,
        tipo_residuo: mat.tipo_residuo || "RME",
        clave_semarnat: mat.clave_semarnat || null,
        tipo_operacion: limpio,
      });
      if (error) throw error;
      toast.success(`${mat.codigo} actualizado a ${limpio}`);
      if (cargarMateriales) {
        await cargarMateriales();
      }
    } catch (e: any) {
      setListaMateriales((prev) =>
        prev.map((item) => (item.id === mat.id ? { ...item, tipo_operacion: anterior } : item))
      );
      toast.error("No se pudo actualizar: " + (e.message || ""));
    } finally {
      setGuardandoFilaId(null);
    }
  }

  function handleSelectTipoNuevo(valor: string) {
    if (valor === OPCION_AGREGAR_TIPO) {
      setTextoNuevoTipo("");
      setFilaAgregandoId(null);
      setAgregandoTipoEn("nuevo");
      return;
    }
    setNuevoMaterial({ ...nuevoMaterial, tipo_operacion: valor });
  }

  function handleSelectTipoEditar(valor: string) {
    if (!editForm) return;
    if (valor === OPCION_AGREGAR_TIPO) {
      setTextoNuevoTipo("");
      setFilaAgregandoId(null);
      setAgregandoTipoEn("editar");
      return;
    }
    setEditForm({ ...editForm, tipo_operacion: valor });
  }

  function handleSelectTipoFila(mat: Material, valor: string) {
    if (valor === OPCION_AGREGAR_TIPO) {
      setTextoNuevoTipo("");
      setFilaAgregandoId(mat.id);
      setAgregandoTipoEn("fila");
      return;
    }
    void guardarTipoEnFila(mat, valor);
  }

  async function confirmarNuevoTipo(matFila?: Material) {
    const limpio = textoNuevoTipo.trim().toUpperCase();
    if (!limpio) return;
    if (!tiposExtra.includes(limpio)) {
      setTiposExtra((prev) => [...prev, limpio]);
    }
    if (agregandoTipoEn === "nuevo") {
      setNuevoMaterial({ ...nuevoMaterial, tipo_operacion: limpio });
    } else if (agregandoTipoEn === "editar" && editForm) {
      setEditForm({ ...editForm, tipo_operacion: limpio });
    } else if (agregandoTipoEn === "fila" && matFila) {
      await guardarTipoEnFila(matFila, limpio);
    }
    setTextoNuevoTipo("");
    setAgregandoTipoEn(null);
    setFilaAgregandoId(null);
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3">+ Agregar Nuevo Material</h2>
        <div className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Código *</label>
            <input
              type="text"
              value={nuevoMaterial.codigo}
              onChange={(e) => setNuevoMaterial({ ...nuevoMaterial, codigo: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre Común *</label>
            <input
              type="text"
              value={nuevoMaterial.nombre_comun}
              onChange={(e) => setNuevoMaterial({ ...nuevoMaterial, nombre_comun: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Unidad</label>
            <select
              value={nuevoMaterial.unidad}
              onChange={(e) => setNuevoMaterial({ ...nuevoMaterial, unidad: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
            >
              <option value="KG">KG</option>
              <option value="PIEZA">PIEZA</option>
              <option value="EA">EA</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Precio</label>
            <input
              type="number"
              min="0"
              step="any"
              onKeyDown={bloquearTeclasInvalidas}
              value={nuevoMaterial.precio}
              onChange={(e) => setNuevoMaterial({ ...nuevoMaterial, precio: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Clasificación (Opcional)</label>
            <select
              value={nuevoMaterial.tipo_residuo || "RME"}
              onChange={(e) =>
                setNuevoMaterial({ ...nuevoMaterial, tipo_residuo: e.target.value as "RME" | "RP" | "SUBPRODUCTO" })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
            >
              <option value="RME">RME (Manejo Especial)</option>
              <option value="SUBPRODUCTO">Subproducto / Reciclable</option>
              <option value="RP">RP (Residuo Peligroso)</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Clave SEMARNAT / SEDUMA (Opcional)</label>
            <input
              type="text"
              value={nuevoMaterial.clave_semarnat || ""}
              onChange={(e) => setNuevoMaterial({ ...nuevoMaterial, clave_semarnat: e.target.value.toUpperCase() })}
              placeholder="Ej. RI-01 / O-01"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none uppercase"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Tipo de Operación</label>
            {agregandoTipoEn === "nuevo" ? (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={textoNuevoTipo}
                  onChange={(e) => setTextoNuevoTipo(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void confirmarNuevoTipo();
                    }
                  }}
                  placeholder="Ej. RECOLECCIÓN"
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none uppercase"
                />
                <button
                  type="button"
                  onClick={() => void confirmarNuevoTipo()}
                  className="p-2 bg-emerald-100 text-emerald-700 rounded-lg hover:bg-emerald-200 transition-colors"
                  title="Confirmar tipo de operación"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAgregandoTipoEn(null);
                    setTextoNuevoTipo("");
                  }}
                  className="p-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-colors"
                  title="Cancelar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <select
                value={(nuevoMaterial.tipo_operacion || "VENTA").toUpperCase()}
                onChange={(e) => handleSelectTipoNuevo(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none bg-white font-semibold"
              >
                {opcionesTipoOperacion.map((op) => (
                  <option key={op} value={op}>
                    {op === "VENTA" ? "Venta" : op === "SERVICIO" ? "Servicio" : op}
                  </option>
                ))}
                <option value={OPCION_AGREGAR_TIPO}>+ Agregar...</option>
              </select>
            )}
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="button"
              onClick={agregarMaterial}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition-colors"
            >
              <Plus className="w-4 h-4" /> Guardar
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr className="text-xs font-bold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Nombre Común</th>
                <th className="px-4 py-3">Tipo / Clave</th>
                <th className="px-4 py-3">Tipo de Operación</th>
                <th className="px-4 py-3">Unidad</th>
                <th className="px-4 py-3 text-right">Precio</th>
                <th className="px-4 py-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listaMateriales.map((m) => {
                const valorActual = (m.tipo_operacion || "VENTA").toUpperCase();
                return (
                  <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                    {editandoId === m.id && editForm ? (
                      <>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={editForm.codigo}
                            onChange={(e) => setEditForm({ ...editForm, codigo: e.target.value.toUpperCase() })}
                            className="w-full p-1 border rounded text-sm"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={editForm.nombre_comun}
                            onChange={(e) => setEditForm({ ...editForm, nombre_comun: e.target.value })}
                            className="w-full p-1 border rounded text-sm"
                          />
                        </td>
                        <td className="px-4 py-2 space-y-1">
                          <select
                            value={editForm.tipo_residuo || "RME"}
                            onChange={(e) =>
                              setEditForm({ ...editForm, tipo_residuo: e.target.value as "RME" | "RP" | "SUBPRODUCTO" })
                            }
                            className="w-full p-1 border rounded text-xs"
                          >
                            <option value="RME">RME</option>
                            <option value="SUBPRODUCTO">SUBPRODUCTO</option>
                            <option value="RP">RP</option>
                          </select>
                          <input
                            type="text"
                            value={editForm.clave_semarnat || ""}
                            onChange={(e) => setEditForm({ ...editForm, clave_semarnat: e.target.value.toUpperCase() })}
                            placeholder="Clave"
                            className="w-full p-1 border rounded text-xs uppercase"
                          />
                        </td>
                        <td className="px-4 py-2">
                          {agregandoTipoEn === "editar" ? (
                            <div className="flex gap-1">
                              <input
                                type="text"
                                autoFocus
                                value={textoNuevoTipo}
                                onChange={(e) => setTextoNuevoTipo(e.target.value.toUpperCase())}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void confirmarNuevoTipo();
                                  }
                                }}
                                className="w-full p-1 border rounded text-xs uppercase"
                              />
                              <button
                                type="button"
                                onClick={() => void confirmarNuevoTipo()}
                                className="p-1 bg-emerald-100 text-emerald-700 rounded hover:bg-emerald-200"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAgregandoTipoEn(null);
                                  setTextoNuevoTipo("");
                                }}
                                className="p-1 bg-slate-100 text-slate-600 rounded hover:bg-slate-200"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <select
                              value={(editForm.tipo_operacion || "VENTA").toUpperCase()}
                              onChange={(e) => handleSelectTipoEditar(e.target.value)}
                              className="w-full p-1 border rounded text-xs bg-white font-semibold"
                            >
                              {opcionesTipoOperacion.map((op) => (
                                <option key={op} value={op}>
                                  {op === "VENTA" ? "Venta" : op === "SERVICIO" ? "Servicio" : op}
                                </option>
                              ))}
                              <option value={OPCION_AGREGAR_TIPO}>+ Agregar...</option>
                            </select>
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <select
                            value={editForm.unidad}
                            onChange={(e) => setEditForm({ ...editForm, unidad: e.target.value })}
                            className="w-full p-1 border rounded text-sm"
                          >
                            <option value="KG">KG</option>
                            <option value="PIEZA">PIEZA</option>
                            <option value="EA">EA</option>
                          </select>
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            onKeyDown={bloquearTeclasInvalidas}
                            value={editForm.precio}
                            onChange={(e) => setEditForm({ ...editForm, precio: Number(e.target.value) })}
                            className="w-full p-1 border rounded text-right text-sm"
                          />
                        </td>
                        <td className="px-4 py-2 flex justify-center gap-2">
                          <button
                            type="button"
                            onClick={guardarEdicion}
                            className="p-1.5 bg-green-100 text-green-700 rounded hover:bg-green-200 transition-colors"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditandoId(null);
                              setEditForm(null);
                              setAgregandoTipoEn(null);
                            }}
                            className="p-1.5 bg-slate-100 text-slate-600 rounded hover:bg-slate-200 transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-3 font-mono font-semibold text-brand">{m.codigo}</td>
                        <td className="px-4 py-3">{m.nombre_comun}</td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold ${
                              m.tipo_residuo === "RP"
                                ? "bg-red-100 text-red-700"
                                : m.tipo_residuo === "SUBPRODUCTO"
                                ? "bg-blue-100 text-blue-700"
                                : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {m.tipo_residuo || "RME"}
                          </span>
                          {m.clave_semarnat && <span className="ml-1.5 font-mono text-slate-500">{m.clave_semarnat}</span>}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {agregandoTipoEn === "fila" && filaAgregandoId === m.id ? (
                            <div className="flex gap-1">
                              <input
                                type="text"
                                autoFocus
                                value={textoNuevoTipo}
                                onChange={(e) => setTextoNuevoTipo(e.target.value.toUpperCase())}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void confirmarNuevoTipo(m);
                                  }
                                }}
                                placeholder="Nuevo tipo..."
                                className="w-28 px-2 py-1 border rounded text-xs uppercase bg-white"
                              />
                              <button
                                type="button"
                                onClick={() => void confirmarNuevoTipo(m)}
                                className="p-1 bg-emerald-100 text-emerald-700 rounded hover:bg-emerald-200"
                                title="Guardar nuevo tipo"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAgregandoTipoEn(null);
                                  setFilaAgregandoId(null);
                                  setTextoNuevoTipo("");
                                }}
                                className="p-1 bg-slate-100 text-slate-600 rounded hover:bg-slate-200"
                                title="Cancelar"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <select
                              value={valorActual}
                              disabled={guardandoFilaId === m.id}
                              onChange={(e) => handleSelectTipoFila(m, e.target.value)}
                              className={`px-2.5 py-1 rounded-lg border text-xs font-bold outline-none cursor-pointer disabled:opacity-50 ${
                                valorActual === "VENTA"
                                  ? "border-amber-300 bg-amber-50 text-amber-800"
                                  : valorActual === "SERVICIO"
                                  ? "border-purple-300 bg-purple-50 text-purple-800"
                                  : "border-slate-300 bg-slate-100 text-slate-700"
                              }`}
                            >
                              {opcionesTipoOperacion.map((op) => (
                                <option key={op} value={op}>
                                  {op === "VENTA" ? "Venta" : op === "SERVICIO" ? "Servicio" : op}
                                </option>
                              ))}
                              <option value={OPCION_AGREGAR_TIPO}>+ Agregar...</option>
                            </select>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-500">{m.unidad}</td>
                        <td className="px-4 py-3 text-right font-semibold">${m.precio.toFixed(2)}</td>
                        <td className="px-4 py-3 flex justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditandoId(m.id);
                              setEditForm({ ...m, tipo_operacion: valorActual });
                            }}
                            className="p-1.5 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => solicitarEliminarMaterial(m.id)}
                            className="p-1.5 bg-red-100 text-red-700 rounded hover:bg-red-200 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}