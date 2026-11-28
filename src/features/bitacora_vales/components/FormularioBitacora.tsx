import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Save, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { normalizarIdEmpleado } from '@/features/vales_manuales/hooks/useValesManuales';
import { LINEAS_VALE, AREAS_VALE, ORGANIZACIONES_VALE } from '@/features/vales_manuales/services/valesManualesService';
import type { BitacoraInput } from '../types';

interface Props {
  empleadosMap: Record<string, string>;
  onRegistrarEmpleado: (id: string, nombre: string) => Promise<unknown>;
  onCrearRegistro: (data: BitacoraInput) => Promise<unknown>;
  lineas?: string[];
  areas?: string[];
  organizaciones?: string[];
}

const schema = z.object({
  numero_vale: z.coerce.number().int().positive('Folio de vale requerido'),
  numero_empleado: z.string().trim().min(1, 'No. de empleado requerido'),
  nombre_empleado: z.string().trim().min(2, 'Nombre requerido'),
  linea: z.string().min(1, 'Línea requerida'),
  area: z.string().min(1, 'Área requerida'),
  organizacion: z.string().min(1, 'ORG requerida'),
  comentarios: z.string().trim().optional(),
});

type FormValues = z.infer<typeof schema>;

function buscarNombre(rawId: string | undefined, mapa: Record<string, string>): string {
  const exacto = String(rawId || '').trim().toUpperCase();
  if (!exacto) return '';
  if (mapa[exacto]) return mapa[exacto].trim().toUpperCase();
  const norm = normalizarIdEmpleado(exacto);
  return norm && mapa[norm] ? mapa[norm].trim().toUpperCase() : '';
}

export function FormularioBitacora({ empleadosMap, onRegistrarEmpleado, onCrearRegistro, lineas, areas, organizaciones }: Props) {
  const [noEncontrado, setNoEncontrado] = useState(false);
  const opcionesLinea = lineas?.length ? lineas : [...LINEAS_VALE];
  const opcionesArea = areas?.length ? areas : [...AREAS_VALE];
  const opcionesOrg = organizaciones?.length ? organizaciones : [...ORGANIZACIONES_VALE];

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema) as any,
    defaultValues: {
      numero_vale: '' as any,
      numero_empleado: '',
      nombre_empleado: '',
      linea: opcionesLinea[0] || '',
      area: opcionesArea[0] || '',
      organizacion: opcionesOrg[0] || '',
      comentarios: '',
    },
  });

  const idWatch = watch('numero_empleado');
  const nombreHallado = buscarNombre(idWatch, empleadosMap);

  useEffect(() => {
    if (!String(idWatch || '').trim()) {
      setNoEncontrado(false);
      setValue('nombre_empleado', '', { shouldValidate: false });
      return;
    }
    if (nombreHallado) {
      setNoEncontrado(false);
      setValue('nombre_empleado', nombreHallado, { shouldValidate: true });
    } else {
      setNoEncontrado(true);
    }
  }, [idWatch, nombreHallado, setValue]);

  const handleAltaEmpleado = async () => {
const idNorm = normalizarIdEmpleado(watch('numero_empleado'));
const nom = String(watch('nombre_empleado') || '').trim().toUpperCase();
if (!idNorm || !nom) {
  toast.error('Ingresa ID y nombre del empleado');
  return;
}
try {
  await onRegistrarEmpleado(idNorm, nom);
  setNoEncontrado(false);
} catch (e) {
  toast.error(e instanceof Error ? e.message : 'No se pudo registrar el empleado');
}
};

  const onSubmit = async (values: FormValues) => {
    try {
      if (noEncontrado) {
        await onRegistrarEmpleado(values.numero_empleado, values.nombre_empleado);
      }
      await onCrearRegistro(values);
      reset({
        numero_vale: '' as any,
        numero_empleado: '',
        nombre_empleado: '',
        linea: values.linea,
        area: values.area,
        organizacion: values.organizacion,
        comentarios: '',
      });
      setNoEncontrado(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al registrar bitácora');
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 md:p-6 space-y-4">
      <div className="border-b pb-3">
        <h2 className="text-base font-bold text-slate-800">Registro de Bitácora de Vales</h2>
        <p className="text-xs text-slate-500">Control operativo por turno, folio, área, línea y comentarios</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Número de Vale *</label>
          <input
            type="number"
            {...register('numero_vale')}
            placeholder="217181"
            className="w-full border rounded-lg px-3 py-2 text-sm"
          />
          {errors.numero_vale && <p className="text-xs text-red-600 mt-1">{errors.numero_vale.message}</p>}
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 mb-1">No. Empleado *</label>
          <input
            {...register('numero_empleado')}
            placeholder="269"
            className="w-full border rounded-lg px-3 py-2 text-sm uppercase"
          />
          {errors.numero_empleado && <p className="text-xs text-red-600 mt-1">{errors.numero_empleado.message}</p>}
        </div>

        <div className="md:col-span-4">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre *</label>
          <div className="flex gap-2">
            <input
              {...register('nombre_empleado')}
              disabled={Boolean(nombreHallado)}
              placeholder="Nombre completo"
              className="w-full border rounded-lg px-3 py-2 text-sm uppercase disabled:bg-slate-100"
            />
            {noEncontrado && (
              <button
                type="button"
                onClick={handleAltaEmpleado}
                className="px-3 py-2 bg-amber-500 text-white rounded-lg text-xs font-semibold hover:bg-amber-600 flex items-center gap-1 shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                Alta
              </button>
            )}
          </div>
          {errors.nombre_empleado && <p className="text-xs text-red-600 mt-1">{errors.nombre_empleado.message}</p>}
        </div>

        <div className="md:col-span-4 grid grid-cols-3 gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Línea *</label>
            <select {...register('linea')} className="w-full border rounded-lg px-2 py-2 text-sm bg-white">
              {opcionesLinea.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Área *</label>
            <select {...register('area')} className="w-full border rounded-lg px-2 py-2 text-sm bg-white">
              {opcionesArea.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">ORG *</label>
            <select {...register('organizacion')} className="w-full border rounded-lg px-2 py-2 text-sm bg-white">
              {opcionesOrg.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-12">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Comentarios</label>
          <input
            {...register('comentarios')}
            placeholder="Lugar de entrega u observaciones..."
            className="w-full border rounded-lg px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          {isSubmitting ? 'Guardando...' : 'Guardar en Bitácora'}
        </button>
      </div>
    </form>
  );
}