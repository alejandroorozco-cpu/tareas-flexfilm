import { useEffect, useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2, Save, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { normalizarIdEmpleado } from '../hooks/useValesManuales';
import {
  valesManualesService,
  LINEAS_VALE,
  AREAS_VALE,
  ORGANIZACIONES_VALE,
  UNIDADES_VALE,
  JUSTIFICACIONES_VALE,
} from '../services/valesManualesService';
import type { ValeManualInput } from '../types';

type TipoCatalogo = 'linea' | 'area' | 'org' | 'justificacion';

interface CatalogosVale {
  lineas: string[];
  areas: string[];
  orgs: string[];
  justificaciones?: string[];
}

interface Props {
  empleadosMap: Record<string, string>;
  catalogos?: CatalogosVale;
  onAgregarCatalogo?: (tipo: TipoCatalogo, valor: string) => Promise<string>;
  onRegistrarEmpleado: (id: string, nombre: string) => Promise<unknown>;
  onCrearVale: (data: ValeManualInput) => Promise<unknown>;
}

const materialSchema = z
  .object({
    cantidad: z.coerce.number().positive('Cantidad > 0'),
    unidad: z.string().min(1, 'Unidad requerida'),
    codigo: z.string().trim().min(1, 'Código requerido'),
    descripcion: z.string().trim().min(2, 'Descripción requerida'),
    locacion: z.string().trim().optional(),
    ordenCompra: z.string().trim().optional(),
    idUrgencia: z.string().trim().optional(),
    justificacion: z.string().min(1, 'Justificación requerida'),
  })
  .refine(
    (m) => {
      const norm = m.justificacion
        .trim()
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return norm !== 'MATERIAL DE PRESTAMO' || Boolean(m.locacion && m.locacion.trim().length > 0);
    },
    {
      message: 'Locación obligatoria en material de préstamo',
      path: ['locacion'],
    }
  );

const valeSchema = z.object({
  numero_empleado: z.string().trim().min(1, 'No. de empleado requerido'),
  nombre_empleado: z.string().trim().min(2, 'Nombre del empleado requerido'),
  linea: z.string().min(1, 'Línea requerida'),
  area: z.string().min(1, 'Área requerida'),
  organizacion: z.string().min(1, 'Organización requerida'),
  comentarios: z.string().trim().optional(),
  materiales: z.array(materialSchema).min(1, 'Agrega al menos un material'),
});

type ValeFormValues = z.infer<typeof valeSchema>;

function extraerNombreEmpleado(rawId: string | undefined, mapa: Record<string, string>): string {
  const exacto = String(rawId || '').trim().toUpperCase();
  if (!exacto) return '';
  if (mapa[exacto]) return mapa[exacto].trim().toUpperCase();
  const normalizado = normalizarIdEmpleado(exacto);
  if (normalizado && mapa[normalizado]) return mapa[normalizado].trim().toUpperCase();
  return '';
}

export function FormularioValeManual({
  empleadosMap,
  catalogos,
  onAgregarCatalogo,
  onRegistrarEmpleado,
  onCrearVale,
}: Props) {
  const [empleadoNoEncontrado, setEmpleadoNoEncontrado] = useState(false);
  const [guardandoEmpleado, setGuardandoEmpleado] = useState(false);
  const [tipoAltaAbierto, setTipoAltaAbierto] = useState<TipoCatalogo | null>(null);
  const [indiceFilaJust, setIndiceFilaJust] = useState<number>(0);
  const [nuevoValorCatalogo, setNuevoValorCatalogo] = useState('');
  const [guardandoCatalogo, setGuardandoCatalogo] = useState(false);
  const [sugerenciasFila, setSugerenciasFila] = useState<{
    fila: number;
    items: Array<{ code: string; description: string }>;
  } | null>(null);
  const [stockPorFila, setStockPorFila] = useState<
    Record<
      number,
      {
        totalCantidad: number;
        sugerenciaOrigen: string;
        ubicaciones: Array<{ org: string; locator: string; quantity: number; uom: string; description: string }>;
      }
    >
  >({});

  const resolverMaterialPorCodigo = async (filaIdx: number, codigoRaw: string) => {
    const limpio = codigoRaw.trim().toUpperCase();
    if (limpio.length < 2) {
      setStockPorFila((prev) => {
        const copia = { ...prev };
        delete copia[filaIdx];
        return copia;
      });
      return;
    }

    const [descCatalogo, infoStock] = await Promise.all([
      valesManualesService.obtenerDescripcionCatalogoExacta(limpio),
      valesManualesService.consultarStockAlmacen(limpio),
    ]);

    const descripcionAuto = descCatalogo || infoStock.ubicaciones[0]?.description || '';
    if (descripcionAuto) {
      setValue(`materiales.${filaIdx}.descripcion`, descripcionAuto, { shouldValidate: true });
    }

    setStockPorFila((prev) => ({
      ...prev,
      [filaIdx]: infoStock,
    }));
  };

  const buscarSugerenciaMaterial = async (filaIdx: number, texto: string) => {
    const limpio = texto.trim();
    if (limpio.length < 2) {
      if (sugerenciasFila?.fila === filaIdx) setSugerenciasFila(null);
      return;
    }
    const items = await valesManualesService.buscarCatalogoHallazgos(limpio, 15);
    setSugerenciasFila({ fila: filaIdx, items });
  };

  const opcionesLinea = catalogos?.lineas?.length ? catalogos.lineas : [...LINEAS_VALE];
  const opcionesArea = catalogos?.areas?.length ? catalogos.areas : [...AREAS_VALE];
  const opcionesOrg = catalogos?.orgs?.length ? catalogos.orgs : [...ORGANIZACIONES_VALE];
  const opcionesJust = catalogos?.justificaciones?.length ? catalogos.justificaciones : [...JUSTIFICACIONES_VALE];

  const abrirAltaCatalogo = (tipo: TipoCatalogo, filaIdx = 0) => {
    setTipoAltaAbierto(tipo);
    setIndiceFilaJust(filaIdx);
    setNuevoValorCatalogo('');
  };

  const confirmarAltaCatalogo = async () => {
    if (!tipoAltaAbierto || !onAgregarCatalogo) return;
    const limpio = nuevoValorCatalogo.trim().toUpperCase();
    if (!limpio) {
      toast.error('Escribe un valor antes de guardar');
      return;
    }
    try {
      setGuardandoCatalogo(true);
      const guardada = await onAgregarCatalogo(tipoAltaAbierto, limpio);
      if (tipoAltaAbierto === 'linea') setValue('linea', guardada, { shouldValidate: true });
      if (tipoAltaAbierto === 'area') setValue('area', guardada, { shouldValidate: true });
      if (tipoAltaAbierto === 'org') setValue('organizacion', guardada, { shouldValidate: true });
      if (tipoAltaAbierto === 'justificacion') {
        setValue(`materiales.${indiceFilaJust}.justificacion`, guardada, { shouldValidate: true });
      }
      setTipoAltaAbierto(null);
      setNuevoValorCatalogo('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo agregar al catálogo');
    } finally {
      setGuardandoCatalogo(false);
    }
  };

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ValeFormValues>({
    resolver: zodResolver(valeSchema) as any,
    defaultValues: {
      numero_empleado: '',
      nombre_empleado: '',
      linea: LINEAS_VALE[0],
      area: AREAS_VALE[0],
      organizacion: ORGANIZACIONES_VALE[0],
      comentarios: '',
      materiales: [
        {
          cantidad: 1,
          unidad: UNIDADES_VALE[0],
          codigo: '',
          descripcion: '',
          locacion: '',
          ordenCompra: '',
          idUrgencia: '',
          justificacion: JUSTIFICACIONES_VALE[0],
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'materiales',
  });

  const numEmpWatch = watch('numero_empleado');
  const nombreEncontrado = extraerNombreEmpleado(numEmpWatch, empleadosMap);

  useEffect(() => {
    const idLimpio = String(numEmpWatch || '').trim();
    if (!idLimpio) {
      setEmpleadoNoEncontrado(false);
      setValue('nombre_empleado', '', { shouldValidate: false });
      return;
    }

    if (nombreEncontrado) {
      setEmpleadoNoEncontrado(false);
      setValue('nombre_empleado', nombreEncontrado, { shouldValidate: true });
    } else {
      setEmpleadoNoEncontrado(true);
    }
  }, [numEmpWatch, nombreEncontrado, setValue]);

  const handleAltaRapidaEmpleado = async () => {
    const idNorm = normalizarIdEmpleado(watch('numero_empleado'));
    const nomNorm = String(watch('nombre_empleado') || '').trim().toUpperCase();
    if (!idNorm || !nomNorm) {
      toast.error('Ingresa ID y nombre completo del empleado');
      return;
    }
    try {
      setGuardandoEmpleado(true);
      await onRegistrarEmpleado(idNorm, nomNorm);
      setEmpleadoNoEncontrado(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al registrar empleado');
    } finally {
      setGuardandoEmpleado(false);
    }
  };

  const onSubmit = async (values: ValeFormValues) => {
    try {
      if (empleadoNoEncontrado) {
        await onRegistrarEmpleado(values.numero_empleado, values.nombre_empleado);
      }
      await onCrearVale(values);
      reset({
        numero_empleado: '',
        nombre_empleado: '',
        linea: values.linea || opcionesLinea[0],
        area: values.area || opcionesArea[0],
        organizacion: values.organizacion || opcionesOrg[0],
        comentarios: '',
        materiales: [
          {
            cantidad: 1,
            unidad: UNIDADES_VALE[0],
            codigo: '',
            descripcion: '',
            locacion: '',
            ordenCompra: '',
            idUrgencia: '',
            justificacion: opcionesJust[0] || JUSTIFICACIONES_VALE[0],
          },
        ],
      });
      setEmpleadoNoEncontrado(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al guardar vale');
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 md:p-6 space-y-5">
      <div className="flex items-center justify-between border-b pb-3">
        <div>
          <h2 className="text-base font-bold text-slate-800">Nuevo Vale Manual / Almacén</h2>
          <p className="text-xs text-slate-500">Captura rápida con validación de solicitante y materiales</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-slate-600 mb-1">No. Empleado *</label>
          <input
            {...register('numero_empleado')}
            placeholder="Ej. 8 o 269"
            className="w-full border rounded-lg px-3 py-2 text-sm uppercase"
          />
          {errors.numero_empleado && (
            <p className="text-xs text-red-600 mt-1">{errors.numero_empleado.message}</p>
          )}
        </div>

        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre del Solicitante *</label>
          <div className="flex gap-2">
            <input
              {...register('nombre_empleado')}
              disabled={Boolean(nombreEncontrado)}
              placeholder="Nombre completo"
              className="w-full border rounded-lg px-3 py-2 text-sm uppercase disabled:bg-slate-100"
            />
            {empleadoNoEncontrado && (
              <button
                type="button"
                onClick={handleAltaRapidaEmpleado}
                disabled={guardandoEmpleado}
                className="px-3 py-2 bg-amber-500 text-white rounded-lg text-xs font-semibold hover:bg-amber-600 flex items-center gap-1 shrink-0"
                title="Registrar empleado nuevo"
              >
                <UserPlus className="w-4 h-4" />
                Alta
              </button>
            )}
          </div>
          {empleadoNoEncontrado && (
            <p className="text-xs text-amber-700 mt-1">
              ID no encontrado en catálogo: escribe el nombre y pulsa Alta (o se registrará al enviar).
            </p>
          )}
          {errors.nombre_empleado && (
            <p className="text-xs text-red-600 mt-1">{errors.nombre_empleado.message}</p>
          )}
        </div>

        <div className="md:col-span-4 grid grid-cols-3 gap-2">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-600">Línea *</label>
              {onAgregarCatalogo && (
                <button
                  type="button"
                  onClick={() => abrirAltaCatalogo('linea')}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 px-1"
                  title="Agregar nueva línea"
                >
                  +
                </button>
              )}
            </div>
            <select {...register('linea')} className="w-full border rounded-lg px-2 py-2 text-sm bg-white">
              {opcionesLinea.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-600">Área *</label>
              {onAgregarCatalogo && (
                <button
                  type="button"
                  onClick={() => abrirAltaCatalogo('area')}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 px-1"
                  title="Agregar nueva área"
                >
                  +
                </button>
              )}
            </div>
            <select {...register('area')} className="w-full border rounded-lg px-2 py-2 text-sm bg-white">
              {opcionesArea.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-600">Org *</label>
              {onAgregarCatalogo && (
                <button
                  type="button"
                  onClick={() => abrirAltaCatalogo('org')}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 px-1"
                  title="Agregar nueva organización"
                >
                  +
                </button>
              )}
            </div>
            <select {...register('organizacion')} className="w-full border rounded-lg px-2 py-2 text-sm bg-white">
              {opcionesOrg.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-700">Materiales Solicitados ({fields.length})</h3>
          <button
            type="button"
            onClick={() =>
              append({
                cantidad: 1,
                unidad: UNIDADES_VALE[0],
                codigo: '',
                descripcion: '',
                locacion: '',
                ordenCompra: '',
                idUrgencia: '',
                justificacion: JUSTIFICACIONES_VALE[0],
              })
            }
            className="px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold hover:bg-blue-100 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Agregar Fila
          </button>
        </div>

        {fields.map((field, index) => {
          const justActual = (watch(`materiales.${index}.justificacion`) || '')
            .trim()
            .toUpperCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
          const esPrestamo = justActual === 'MATERIAL DE PRESTAMO';
          const matErr = errors.materiales?.[index];
          return (
            <div key={field.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-2 items-start">
                <div className="col-span-1 lg:col-span-1">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cant *</label>
                  <input
                    type="number"
                    step="0.01"
                    {...register(`materiales.${index}.cantidad`)}
                    className="w-full border rounded-lg px-2 py-1.5 text-xs bg-white"
                  />
                  {matErr?.cantidad && <p className="text-[11px] text-red-600">{matErr.cantidad.message}</p>}
                </div>

                <div className="col-span-1 lg:col-span-1">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Und *</label>
                  <select
                    {...register(`materiales.${index}.unidad`)}
                    className="w-full border rounded-lg px-1.5 py-1.5 text-xs bg-white"
                  >
                    {UNIDADES_VALE.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2 lg:col-span-2 relative">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Código *</label>
                  <input
                    {...register(`materiales.${index}.codigo`, {
                      onChange: (e) => {
                        void buscarSugerenciaMaterial(index, e.target.value);
                        void resolverMaterialPorCodigo(index, e.target.value);
                      },
                    })}
                    onBlur={(e) => {
                      void resolverMaterialPorCodigo(index, e.target.value);
                    }}
                    placeholder="Ej. SP2500261"
                    autoComplete="off"
                    className="w-full border rounded-lg px-2 py-1.5 text-xs bg-white uppercase"
                  />
                  {matErr?.codigo && <p className="text-[11px] text-red-600">{matErr.codigo.message}</p>}
                </div>

                <div className="col-span-2 sm:col-span-3 lg:col-span-3 relative">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Descripción *</label>
                  <input
                    {...register(`materiales.${index}.descripcion`, {
                      onChange: (e) => void buscarSugerenciaMaterial(index, e.target.value),
                    })}
                    onFocus={(e) => void buscarSugerenciaMaterial(index, e.target.value)}
                    placeholder="Descripción del material"
                    autoComplete="off"
                    className="w-full border rounded-lg px-2 py-1.5 text-xs bg-white"
                  />
                  {matErr?.descripcion && <p className="text-[11px] text-red-600">{matErr.descripcion.message}</p>}
                  {stockPorFila[index] && stockPorFila[index].totalCantidad > 0 && (
                    <div className="mt-1.5 p-2 rounded-lg border border-blue-300 bg-blue-50 text-[11px] text-blue-950 space-y-0.5">
                      <div className="font-bold">
                        Hay {stockPorFila[index].totalCantidad} en el ERP, haz el vale electrónico.
                      </div>
                      <div>
                        Disponible en:{' '}
                        <span className="font-semibold">
                          {stockPorFila[index].ubicaciones
                            .map((u) => `${u.quantity} ${u.uom} en Org ${u.org} / Locación ${u.locator}`)
                            .join(' · ')}
                        </span>
                      </div>
                    </div>
                  )}
                  {sugerenciasFila?.fila === index && sugerenciasFila.items.length > 0 && (
                    <div className="absolute z-30 left-0 right-0 mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                      {sugerenciasFila.items.map((item) => (
                        <button
                          key={`${item.code}-${item.description.slice(0, 12)}`}
                          type="button"
                          onClick={() => {
                            setValue(`materiales.${index}.codigo`, item.code, { shouldValidate: true });
                            setValue(`materiales.${index}.descripcion`, item.description, { shouldValidate: true });
                            setSugerenciasFila(null);
                            void resolverMaterialPorCodigo(index, item.code);
                          }}
                          className="w-full text-left px-2.5 py-1.5 hover:bg-blue-50 transition"
                        >
                          <div className="text-[11px] font-bold text-blue-700">{item.code}</div>
                          <div className="text-[11px] text-slate-700 line-clamp-2">{item.description}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="col-span-1 lg:col-span-1">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Locación{esPrestamo ? ' *' : ''}
                  </label>
                  <input
                    {...register(`materiales.${index}.locacion`)}
                    placeholder="Rack/Área"
                    className={`w-full border rounded-lg px-2 py-1.5 text-xs bg-white ${
                      esPrestamo ? 'border-amber-400' : ''
                    }`}
                  />
                  {matErr?.locacion && <p className="text-[11px] text-red-600">{matErr.locacion.message}</p>}
                </div>

                <div className="col-span-1 lg:col-span-1">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">ID Urg</label>
                  <input
                    {...register(`materiales.${index}.idUrgencia`)}
                    placeholder="URG"
                    className="w-full border rounded-lg px-2 py-1.5 text-xs bg-white"
                  />
                </div>

                <div className="col-span-2 sm:col-span-2 lg:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-semibold text-slate-600">Justificación *</label>
                    {onAgregarCatalogo && (
                      <button
                        type="button"
                        onClick={() => abrirAltaCatalogo('justificacion', index)}
                        className="text-[11px] font-bold text-blue-600 hover:text-blue-800 px-1"
                        title="Agregar nueva justificación"
                      >
                        +
                      </button>
                    )}
                  </div>
                  <select
                    {...register(`materiales.${index}.justificacion`)}
                    className="w-full border rounded-lg px-1.5 py-1.5 text-xs bg-white"
                  >
                    {opcionesJust.map((j) => (
                      <option key={j} value={j}>{j}</option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-1 lg:col-span-1 flex items-end justify-end pt-5">
                  <button
                    type="button"
                    disabled={fields.length === 1}
                    onClick={() => remove(index)}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-30"
                    title="Eliminar fila"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {tipoAltaAbierto && (
        <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/70 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-blue-900">
            Nueva opción para {tipoAltaAbierto.toUpperCase()}:
          </span>
          <input
            type="text"
            value={nuevoValorCatalogo}
            onChange={(e) => setNuevoValorCatalogo(e.target.value)}
            placeholder="Escribe el nuevo valor..."
            className="flex-1 min-w-[180px] border border-blue-200 rounded-lg px-3 py-1.5 text-xs bg-white uppercase"
          />
          <button
            type="button"
            disabled={guardandoCatalogo}
            onClick={confirmarAltaCatalogo}
            className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            {guardandoCatalogo ? 'Guardando...' : 'Guardar en catálogo'}
          </button>
          <button
            type="button"
            onClick={() => {
              setTipoAltaAbierto(null);
              setNuevoValorCatalogo('');
            }}
            className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50"
          >
            Cancelar
          </button>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-600 mb-1">Observaciones / Comentarios</label>
        <input
          {...register('comentarios')}
          placeholder="Comentarios adicionales del vale (opcional)"
          className="w-full border rounded-lg px-3 py-2 text-sm"
        />
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2 shadow-sm"
        >
          <Save className="w-4 h-4" />
          {isSubmitting ? 'Guardando Vale...' : 'Guardar Vale Manual'}
        </button>
      </div>
    </form>
  );
}