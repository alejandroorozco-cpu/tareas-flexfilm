import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import { auth } from '@/lib/firebase';
import { auditoriaService } from '../services/auditoriaService';
import { cloudinaryService } from '../services/cloudinaryService';
import type { EstatusRequisito, PeriodicidadRequisito, IncidenteFlash } from '../types';

interface Props {
  esPrivilegiado: boolean;
  usuarioEmail: string | null;
}

const requisitoSchema = z.object({
  codigo: z.string().trim().min(2, 'Código requerido'),
  requisito: z.string().trim().min(4, 'Requisito u obligación requerida'),
  norma_o_autoridad: z.string().trim().min(2, 'Norma o autoridad requerida'),
  area: z.string().trim().min(2, 'Área requerida'),
  periodicidad: z.enum(['Mensual', 'Trimestral', 'Semestral', 'Anual']),
  fecha_vencimiento: z.string().min(1, 'Fecha de vencimiento requerida'),
  responsable: z.string().trim().min(2, 'Responsable requerido'),
});

type RequisitoFormValues = z.infer<typeof requisitoSchema>;

const incidenteSchema = z.object({
  titulo: z.string().trim().min(3, 'Título requerido'),
  area: z.string().trim().min(2, 'Área requerida'),
  tipo: z.enum(['Incidente', 'Derrame / Ambiental', 'Condicion insegura', 'MOC']),
  severidad: z.enum(['Baja', 'Media', 'Alta', 'Critica']),
  detalle: z.string().trim().min(5, 'Describe lo ocurrido o el cambio solicitado'),
});

type IncidenteFormValues = z.infer<typeof incidenteSchema>;

const BADGE_REQ: Record<EstatusRequisito, string> = {
  Cumple: 'bg-emerald-100 text-emerald-800',
  'En tiempo': 'bg-blue-100 text-blue-800',
  'Por vencer': 'bg-amber-100 text-amber-800',
  Vencido: 'bg-red-100 text-red-800',
};

export function SeccionRequisitosIncidentes({ esPrivilegiado, usuarioEmail }: Props) {
  const queryClient = useQueryClient();
  const [filtroEstatus, setFiltroEstatus] = useState<string>('');
  const [archivoEvidencia, setArchivoEvidencia] = useState<File | null>(null);
  const [subiendoEv, setSubiendoEv] = useState(false);

  const { data: requisitos = [], isLoading: cargandoReq } = useQuery({
    queryKey: ['auditoria_requisitos'],
    queryFn: () => auditoriaService.getRequisitos(),
  });

  const { data: incidentes = [], isLoading: cargandoInc } = useQuery({
    queryKey: ['auditoria_incidentes_flash'],
    queryFn: () => auditoriaService.getIncidentesFlash(),
  });

  const formReq = useForm<RequisitoFormValues>({
    resolver: zodResolver(requisitoSchema) as any,
    defaultValues: {
      codigo: '',
      requisito: '',
      norma_o_autoridad: 'ISO 9001:2015',
      area: '',
      periodicidad: 'Mensual' as PeriodicidadRequisito,
      fecha_vencimiento: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      responsable: '',
    },
  });

  const formInc = useForm<IncidenteFormValues>({
    resolver: zodResolver(incidenteSchema) as any,
    defaultValues: {
      titulo: '',
      area: '',
      tipo: 'Incidente',
      severidad: 'Media',
      detalle: '',
    },
  });

  const requisitosFiltrados = requisitos.filter((r) =>
    filtroEstatus ? r.estatus === filtroEstatus : true
  );

  async function onCrearRequisito(values: RequisitoFormValues) {
    try {
      const currentUser = auth.currentUser;
      await auditoriaService.crearRequisito(
        {
          ...values,
          estatus: 'En tiempo',
        },
        {
          userId: currentUser?.uid || 'anonimo',
          creadoPor: currentUser?.email || usuarioEmail || null,
        }
      );
      queryClient.invalidateQueries({ queryKey: ['auditoria_requisitos'] });
      formReq.reset();
      toast.success('Requisito guardado en Supabase');
    } catch (e) {
      toast.error('Error al guardar requisito: ' + (e instanceof Error ? e.message : String(e)));
    }
  }

  async function onCrearIncidente(values: IncidenteFormValues) {
    try {
      let evidenciaUrl: string | null = null;
      if (archivoEvidencia) {
        setSubiendoEv(true);
        evidenciaUrl = await cloudinaryService.subirEvidencia(archivoEvidencia);
        setSubiendoEv(false);
      }

      const currentUser = auth.currentUser;
      await auditoriaService.crearIncidenteFlash(
        {
          ...values,
          estado: values.tipo === 'MOC' ? 'Pendiente aprobacion' : 'Abierto',
          reportado_por: currentUser?.email || usuarioEmail || 'usuario_planta',
          evidencia_url: evidenciaUrl,
        },
        {
          userId: currentUser?.uid || 'anonimo',
          creadoPor: currentUser?.email || usuarioEmail || null,
        }
      );

      queryClient.invalidateQueries({ queryKey: ['auditoria_incidentes_flash'] });
      formInc.reset();
      setArchivoEvidencia(null);
      toast.success(values.tipo === 'MOC' ? 'Solicitud MOC guardada en Supabase' : 'Reporte Flash guardado en Supabase');
    } catch (e) {
      setSubiendoEv(false);
      toast.error('Error al registrar: ' + (e instanceof Error ? e.message : String(e)));
    }
  }

  async function handleEstatusReq(id: number, estatus: EstatusRequisito) {
    await auditoriaService.cambiarEstatusRequisito(id, estatus);
    queryClient.invalidateQueries({ queryKey: ['auditoria_requisitos'] });
    toast.success(`Requisito marcado como ${estatus}`);
  }

  function exportarMatrizExcel() {
    if (requisitosFiltrados.length === 0) {
      toast.warning('No hay requisitos para exportar');
      return;
    }
    const ws = XLSX.utils.json_to_sheet(requisitosFiltrados);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Matriz_Requisitos');
    XLSX.writeFile(wb, `Matriz_Requisitos_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success('Matriz de requisitos exportada a Excel');
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-800 text-base">
              Matriz de Requisitos, Vencimientos y Periodicidad
            </h3>
            <p className="text-xs text-slate-500">
              Control preventivo de obligaciones normativas, legales y de calidad en planta
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              className="border rounded-lg px-2.5 py-1.5 text-xs bg-white"
              value={filtroEstatus}
              onChange={(e) => setFiltroEstatus(e.target.value)}
            >
              <option value="">Todos los estatus</option>
              <option value="Cumple">Cumple</option>
              <option value="En tiempo">En tiempo</option>
              <option value="Por vencer">Por vencer</option>
              <option value="Vencido">Vencido</option>
            </select>
            <button
              type="button"
              onClick={exportarMatrizExcel}
              className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700"
            >
              Exportar Matriz
            </button>
          </div>
        </div>

        {esPrivilegiado && (
          <form
            onSubmit={formReq.handleSubmit(onCrearRequisito)}
            className="grid grid-cols-1 md:grid-cols-6 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200"
          >
            <input
              {...formReq.register('codigo')}
              placeholder="Código (REQ-01)"
              className="border rounded-lg px-2.5 py-1.5 text-xs bg-white uppercase"
            />
            <input
              {...formReq.register('requisito')}
              placeholder="Requisito / Obligación"
              className="border rounded-lg px-2.5 py-1.5 text-xs bg-white md:col-span-2"
            />
            <input
              {...formReq.register('area')}
              placeholder="Área"
              className="border rounded-lg px-2.5 py-1.5 text-xs bg-white"
            />
            <input
              type="date"
              {...formReq.register('fecha_vencimiento')}
              className="border rounded-lg px-2.5 py-1.5 text-xs bg-white"
            />
            <button
              type="submit"
              disabled={formReq.formState.isSubmitting}
              className="bg-blue-600 text-white rounded-lg px-3 py-1.5 text-xs font-bold hover:bg-blue-700 disabled:opacity-50"
            >
              + Requisito
            </button>
            <input
              {...formReq.register('norma_o_autoridad')}
              placeholder="Norma / Autoridad"
              className="border rounded-lg px-2.5 py-1.5 text-xs bg-white md:col-span-2"
            />
            <select
              {...formReq.register('periodicidad')}
              className="border rounded-lg px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="Mensual">Mensual</option>
              <option value="Trimestral">Trimestral</option>
              <option value="Semestral">Semestral</option>
              <option value="Anual">Anual</option>
            </select>
            <input
              {...formReq.register('responsable')}
              placeholder="Responsable"
              className="border rounded-lg px-2.5 py-1.5 text-xs bg-white md:col-span-3"
            />
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b">
              <tr>
                <th className="p-2.5">Código</th>
                <th className="p-2.5">Requisito</th>
                <th className="p-2.5">Norma / Fuente</th>
                <th className="p-2.5">Área</th>
                <th className="p-2.5">Vence</th>
                <th className="p-2.5">Estatus</th>
                {esPrivilegiado && <th className="p-2.5 text-right">Cambiar Estatus</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cargandoReq ? (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-400">
                    Cargando requisitos...
                  </td>
                </tr>
              ) : requisitosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-400">
                    Sin requisitos registrados
                  </td>
                </tr>
              ) : (
                requisitosFiltrados.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="p-2.5 font-mono font-bold text-blue-700">{r.codigo}</td>
                    <td className="p-2.5 font-medium text-slate-800">{r.requisito}</td>
                    <td className="p-2.5 text-slate-600">{r.norma_o_autoridad}</td>
                    <td className="p-2.5 text-slate-600">{r.area}</td>
                    <td className="p-2.5 whitespace-nowrap">{r.fecha_vencimiento}</td>
                    <td className="p-2.5">
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${BADGE_REQ[r.estatus]}`}>
                        {r.estatus}
                      </span>
                    </td>
                    {esPrivilegiado && (
                      <td className="p-2.5 text-right">
                        <select
                          value={r.estatus}
                          onChange={(e) => handleEstatusReq(r.id, e.target.value as EstatusRequisito)}
                          className="border rounded px-2 py-1 text-xs bg-white"
                        >
                          <option value="Cumple">Cumple</option>
                          <option value="En tiempo">En tiempo</option>
                          <option value="Por vencer">Por vencer</option>
                          <option value="Vencido">Vencido</option>
                        </select>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-4 space-y-4">
        <div>
          <h3 className="font-bold text-slate-800 text-base">
            Reporte Flash de Incidentes / Desviaciones y Control de Cambios (MOC)
          </h3>
          <p className="text-xs text-slate-500">
            Captura rápida en piso de incidentes, condiciones inseguras o solicitudes MOC
          </p>
        </div>

        <form
          onSubmit={formInc.handleSubmit(onCrearIncidente)}
          className="grid grid-cols-1 md:grid-cols-6 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200"
        >
          <select
            {...formInc.register('tipo')}
            className="border rounded-lg px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="Incidente">Incidente</option>
            <option value="Derrame / Ambiental">Derrame / Ambiental</option>
            <option value="Condicion insegura">Condición insegura</option>
            <option value="MOC">MOC (Cambio)</option>
          </select>
          <select
            {...formInc.register('severidad')}
            className="border rounded-lg px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="Baja">Severidad Baja</option>
            <option value="Media">Severidad Media</option>
            <option value="Alta">Severidad Alta</option>
            <option value="Critica">Severidad Crítica</option>
          </select>
          <input
            {...formInc.register('area')}
            placeholder="Área de planta"
            className="border rounded-lg px-2.5 py-1.5 text-xs bg-white"
          />
          <input
            {...formInc.register('titulo')}
            placeholder="Título corto (ej. Fuga / Cambio insumo)"
            className="border rounded-lg px-2.5 py-1.5 text-xs bg-white md:col-span-2"
          />
          <button
            type="submit"
            disabled={formInc.formState.isSubmitting || subiendoEv}
            className="bg-slate-900 text-white rounded-lg px-3 py-1.5 text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
          >
            {subiendoEv ? 'Subiendo...' : 'Enviar Reporte'}
          </button>
          <input
            {...formInc.register('detalle')}
            placeholder="Detalle de lo ocurrido o justificación del cambio..."
            className="border rounded-lg px-2.5 py-1.5 text-xs bg-white md:col-span-4"
          />
          <input
            type="file"
            onChange={(e) => setArchivoEvidencia(e.target.files?.[0] || null)}
            className="text-xs text-slate-600 md:col-span-2"
          />
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {cargandoInc ? (
            <div className="col-span-full text-xs text-slate-400 py-4 text-center">
              Cargando reportes...
            </div>
          ) : incidentes.length === 0 ? (
            <div className="col-span-full text-xs text-slate-400 py-4 text-center">
              Sin reportes flash registrados aún.
            </div>
          ) : (
            incidentes.map((inc: IncidenteFlash) => (
              <div key={inc.id} className="border border-slate-200 rounded-xl p-3 space-y-1.5 bg-slate-50/40">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-blue-700">{inc.folio}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-semibold">
                    {inc.tipo} · {inc.severidad}
                  </span>
                </div>
                <div className="font-bold text-sm text-slate-800">{inc.titulo}</div>
                <div className="text-xs text-slate-500">
                  Área: <strong>{inc.area}</strong> · Estado: <strong>{inc.estado}</strong>
                </div>
                <p className="text-xs text-slate-600">{inc.detalle}</p>
                {inc.evidencia_url && (
                  <a
                    href={inc.evidencia_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-xs text-blue-600 hover:underline pt-1"
                  >
                    Ver evidencia adjunta
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}