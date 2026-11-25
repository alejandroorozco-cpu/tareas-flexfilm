import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ESTADOS } from '../lib/constants';
import type { HallazgoInput, OrigenHallazgo } from '../types';

interface Props {
  onClose: () => void;
  onCrear: (data: HallazgoInput, crearUsuario: boolean) => Promise<void>;
}

const ORIGENES: OrigenHallazgo[] = [
  'Auditoria Interna',
  'Auditoria Externa',
  'Cliente',
  'Seguridad / EHS',
  'Operacion / Planta',
];

const crearHallazgoSchema = z.object({
  area: z.string().trim().min(2, 'El área es obligatoria'),
  origen: z.enum([
    'Auditoria Interna',
    'Auditoria Externa',
    'Cliente',
    'Seguridad / EHS',
    'Operacion / Planta',
  ]),
  clausula_iso: z.string().trim().optional(),
  accion: z.string().trim().min(5, 'Describe el hallazgo o no conformidad'),
  causa_raiz: z.string().trim().optional(),
  responsable: z.string().trim().min(2, 'El responsable es obligatorio'),
  responsable_email: z.string().trim().email('Ingresa un correo válido'),
  fecha_compromiso: z.string().optional(),
  estado: z.enum(['Pendiente', 'En progreso', 'Completado', 'En espera', 'Cancelado']),
  avance: z.coerce.number().min(0).max(100),
  proximo_paso: z.string().trim().optional(),
  bloqueadores: z.string().trim().optional(),
  comentarios: z.string().trim().optional(),
});

type CrearHallazgoFormValues = z.infer<typeof crearHallazgoSchema>;

export function ModalCrearHallazgo({ onClose, onCrear }: Props) {
  const [crearUsuario, setCrearUsuario] = useState(true);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CrearHallazgoFormValues>({
    resolver: zodResolver(crearHallazgoSchema) as any,
    defaultValues: {
      area: '',
      origen: 'Auditoria Interna',
      clausula_iso: 'ISO 9001 - 10.2',
      accion: '',
      causa_raiz: '',
      responsable: '',
      responsable_email: '',
      fecha_compromiso: new Date().toISOString().split('T')[0],
      estado: 'Pendiente',
      avance: 0,
      proximo_paso: '',
      bloqueadores: '',
      comentarios: '',
    },
  });

  async function onSubmit(values: CrearHallazgoFormValues) {
    try {
      await onCrear(
        {
          area: values.area,
          origen: values.origen,
          clausula_iso: values.clausula_iso || null,
          accion: values.accion,
          causa_raiz: values.causa_raiz || null,
          responsable: values.responsable,
          responsable_email: values.responsable_email.toLowerCase(),
          fecha_compromiso: values.fecha_compromiso || null,
          estado: values.estado,
          avance: values.avance,
          proximo_paso: values.proximo_paso || null,
          bloqueadores: values.bloqueadores || null,
          comentarios: values.comentarios || null,
        },
        crearUsuario
      );
      toast.success('Hallazgo registrado correctamente');
    } catch (err: unknown) {
      toast.error('Error al crear hallazgo: ' + (err instanceof Error ? err.message : String(err)));
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex justify-between items-center p-4 border-b">
          <div>
            <h2 className="text-lg font-bold text-slate-800">Registrar Hallazgo / No Conformidad</h2>
            <p className="text-xs text-slate-500">Trazabilidad ISO 9001 y seguimiento de planta</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="text-slate-400 hover:text-slate-600 text-xl font-bold"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-4 overflow-y-auto flex-1 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Área / Proceso *</label>
              <input
                type="text"
                {...register('area')}
                className="w-full border rounded p-2 text-sm"
                placeholder="Ej. Mantenimiento"
              />
              {errors.area && <p className="text-xs text-red-600 mt-1">{errors.area.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Origen *</label>
              <select {...register('origen')} className="w-full border rounded p-2 text-sm bg-white">
                {ORIGENES.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Cláusula / Norma</label>
              <input
                type="text"
                {...register('clausula_iso')}
                className="w-full border rounded p-2 text-sm"
                placeholder="Ej. ISO 9001 - 8.5.2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Descripción del Hallazgo / No Conformidad *
            </label>
            <textarea
              {...register('accion')}
              className="w-full border rounded p-2 text-sm h-20"
              placeholder="Describe la desviación o requisito incumplido..."
            />
            {errors.accion && <p className="text-xs text-red-600 mt-1">{errors.accion.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Análisis de Causa Raíz (CAPA)
            </label>
            <input
              type="text"
              {...register('causa_raiz')}
              className="w-full border rounded p-2 text-sm"
              placeholder="Ej. Falta de verificación en cambio de turno o procedimiento desactualizado"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Responsable *</label>
              <input
                type="text"
                {...register('responsable')}
                className="w-full border rounded p-2 text-sm"
                placeholder="Ej. Juan Pérez"
              />
              {errors.responsable && <p className="text-xs text-red-600 mt-1">{errors.responsable.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Correo del Responsable *</label>
              <input
                type="email"
                {...register('responsable_email')}
                className="w-full border rounded p-2 text-sm"
                placeholder="correo@flexfilm.com"
              />
              {errors.responsable_email && (
                <p className="text-xs text-red-600 mt-1">{errors.responsable_email.message}</p>
              )}
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={crearUsuario}
                onChange={(e) => setCrearUsuario(e.target.checked)}
                className="w-4 h-4 text-blue-600"
              />
              <span className="text-sm text-blue-800 font-medium">
                Crear cuenta y enviar invitación si no existe en el sistema
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha Compromiso</label>
              <input type="date" {...register('fecha_compromiso')} className="w-full border rounded p-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Estado Inicial</label>
              <select {...register('estado')} className="w-full border rounded p-2 text-sm bg-white">
                {ESTADOS.map((est) => (
                  <option key={est} value={est}>{est}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">% Avance</label>
              <input
                type="number"
                min="0"
                max="100"
                step="5"
                {...register('avance')}
                className="w-full border rounded p-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Observaciones del Auditor</label>
            <textarea
              {...register('comentarios')}
              className="w-full border rounded p-2 text-sm h-16"
              placeholder="Notas o evidencia inicial..."
            />
          </div>

          <div className="pt-3 border-t flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded"
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded font-semibold hover:bg-blue-700 disabled:opacity-50"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creando...' : 'Crear Hallazgo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}