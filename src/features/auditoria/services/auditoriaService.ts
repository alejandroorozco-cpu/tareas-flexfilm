import { supabase } from '@/lib/supabase';
import { secondaryAuth, db } from '@/lib/firebase';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import type {
  Hallazgo,
  HallazgoUpdate,
  ResumenAuditoria,
  HallazgoInput,
  ProcedimientoAuditoria,
  RegistroAuditoriaLog,
  RequisitoNormativo,
  IncidenteFlash,
} from '../types';

const LS_REQUISITOS = 'erp_auditoria_requisitos_v1';
const LS_INCIDENTES = 'erp_auditoria_incidentes_v1';

const REQUISITOS_INICIALES: RequisitoNormativo[] = [];

function leerLocal<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T[];
  } catch {
    return fallback;
  }
}

function guardarLocal<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignorar si almacenamiento no disponible
  }
}

export const auditoriaService = {
  async getProcedimientos(): Promise<ProcedimientoAuditoria[]> {
    const { data, error } = await supabase
      .from('auditoria_procedimientos')
      .select('*')
      .order('creado_en', { ascending: false });
    if (error) throw error;
    return (data || []) as ProcedimientoAuditoria[];
  },

  async crearProcedimiento(proc: Omit<ProcedimientoAuditoria, 'id' | 'creado_en'>): Promise<void> {
    const { error } = await supabase
      .from('auditoria_procedimientos')
      .insert([proc]);
    if (error) throw error;
  },

  async eliminarProcedimiento(id: number): Promise<void> {
    const { error } = await supabase
      .from('auditoria_procedimientos')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  async getHallazgos(): Promise<Hallazgo[]> {
    const { data, error } = await supabase
      .from('auditoria_hallazgos')
      .select('*')
      .order('id_original', { ascending: true });

    if (error) throw error;
    return (data || []) as Hallazgo[];
  },

  async updateHallazgo(id: number, cambios: HallazgoUpdate): Promise<void> {
    const { _motivoCambio, _usuarioEmail, ...payload } = cambios;

    const { data: actual } = await supabase
      .from('auditoria_hallazgos')
      .select('historial_auditoria, estado, avance')
      .eq('id', id)
      .maybeSingle();

    const historialPrevio: RegistroAuditoriaLog[] = Array.isArray(actual?.historial_auditoria)
      ? actual.historial_auditoria
      : [];

    const nuevoLog: RegistroAuditoriaLog = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fecha: new Date().toISOString(),
      accion:
        payload.estado === 'Completado' && actual?.estado !== 'Completado'
          ? 'CIERRE'
          : actual?.estado === 'Completado' && payload.estado && payload.estado !== 'Completado'
          ? 'REAPERTURA'
          : 'EDITAR',
      usuario: _usuarioEmail || 'sistema',
      motivo: _motivoCambio || 'Actualización de seguimiento',
      resumen: `Estado: ${payload.estado ?? actual?.estado ?? '-'} · Avance: ${payload.avance ?? actual?.avance ?? 0}%`,
    };

    const { error } = await supabase
      .from('auditoria_hallazgos')
      .update({
        ...payload,
        historial_auditoria: [nuevoLog, ...historialPrevio],
        ultima_actualizacion: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) throw error;
  },

  async crearHallazgo(data: HallazgoInput, crearUsuario: boolean, creadorEmail?: string | null): Promise<void> {
    if (crearUsuario && data.responsable_email) {
      try {
        const tempPassword = Math.random().toString(36).slice(-10) + 'A1!';
        const userCredential = await createUserWithEmailAndPassword(
          secondaryAuth,
          data.responsable_email,
          tempPassword
        );
        const user = userCredential.user;

        await setDoc(doc(db, 'users', user.uid), {
          nombre: data.responsable,
          email: data.responsable_email,
          rol: 'auditado',
          activo: true,
          creadoEn: new Date().toISOString(),
        });

        await sendPasswordResetEmail(secondaryAuth, data.responsable_email);
        await signOut(secondaryAuth);
      } catch (error: unknown) {
        const firebaseError = error as { code?: string; message?: string };
        if (firebaseError.code !== 'auth/email-already-in-use') {
          throw new Error('Error al crear usuario en Firebase: ' + firebaseError.message);
        }
      }
    }

    const logInicial: RegistroAuditoriaLog = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fecha: new Date().toISOString(),
      accion: 'CREAR',
      usuario: creadorEmail || 'auditor',
      motivo: 'Registro inicial de hallazgo / no conformidad',
      resumen: `Área: ${data.area} · Origen: ${data.origen || 'Auditoria Interna'}`,
    };

    const { error: supabaseError } = await supabase
      .from('auditoria_hallazgos')
      .insert([{
        ...data,
        evidencias: [],
        historial_auditoria: [logInicial],
        ultima_actualizacion: new Date().toISOString(),
      }]);

    if (supabaseError) throw supabaseError;
  },

  async getRequisitos(): Promise<RequisitoNormativo[]> {
    const { data, error } = await supabase
      .from('auditoria_requisitos')
      .select('*')
      .order('fecha_vencimiento', { ascending: true });
    if (!error && Array.isArray(data)) {
      return data as RequisitoNormativo[];
    }
    return leerLocal<RequisitoNormativo>(LS_REQUISITOS, REQUISITOS_INICIALES);
  },

  async crearRequisito(
    item: Omit<RequisitoNormativo, 'id'>,
    meta?: { userId?: string | null; creadoPor?: string | null }
  ): Promise<void> {
    const payload = {
      ...item,
      user_id: meta?.userId || 'anonimo',
      creado_por: meta?.creadoPor || null,
    };
    const { error } = await supabase.from('auditoria_requisitos').insert([payload]);
    if (error) {
      const actuales = leerLocal<RequisitoNormativo>(LS_REQUISITOS, REQUISITOS_INICIALES);
      const maxId = actuales.reduce((m, r) => Math.max(m, r.id), 0);
      guardarLocal(LS_REQUISITOS, [{ ...item, id: maxId + 1 }, ...actuales]);
      throw error;
    }
  },

  async cambiarEstatusRequisito(id: number, estatus: RequisitoNormativo['estatus']): Promise<void> {
    const { error } = await supabase
      .from('auditoria_requisitos')
      .update({ estatus })
      .eq('id', id);
    if (!error) return;
    const actuales = leerLocal<RequisitoNormativo>(LS_REQUISITOS, REQUISITOS_INICIALES);
    guardarLocal(
      LS_REQUISITOS,
      actuales.map((r) => (r.id === id ? { ...r, estatus } : r))
    );
  },

  async getIncidentesFlash(): Promise<IncidenteFlash[]> {
    const { data, error } = await supabase
      .from('auditoria_incidentes_flash')
      .select('*')
      .order('creado_en', { ascending: false });
    if (!error && Array.isArray(data)) {
      return data as IncidenteFlash[];
    }
    return leerLocal<IncidenteFlash>(LS_INCIDENTES, []);
  },

  async crearIncidenteFlash(
    item: Omit<IncidenteFlash, 'id' | 'folio' | 'creado_en'>,
    meta?: { userId?: string | null; creadoPor?: string | null }
  ): Promise<void> {
    const nuevo = {
      ...item,
      user_id: meta?.userId || 'anonimo',
      creado_por: meta?.creadoPor || item.reportado_por || null,
      folio: `FL-${String(Math.floor(1000 + Math.random() * 9000))}`,
      creado_en: new Date().toISOString(),
    };
    const { error } = await supabase.from('auditoria_incidentes_flash').insert([nuevo]);
    if (error) {
      const actuales = leerLocal<IncidenteFlash>(LS_INCIDENTES, []);
      const maxId = actuales.reduce((m, r) => Math.max(m, r.id), 0);
      guardarLocal(LS_INCIDENTES, [{ ...nuevo, id: maxId + 1 }, ...actuales]);
      throw error;
    }
  },

  calcularResumen(hallazgos: Hallazgo[]): ResumenAuditoria {
    const total = hallazgos.length;
    let completados = 0,
      enProgreso = 0,
      pendientes = 0,
      enEspera = 0,
      cancelados = 0,
      porVencer = 0,
      atrasados = 0;
    let sumaAvance = 0;
    const porArea: ResumenAuditoria['porArea'] = {};
    const porResponsable: ResumenAuditoria['porResponsable'] = {};

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const limitePorVencer = new Date(hoy);
    limitePorVencer.setDate(limitePorVencer.getDate() + 7);

    hallazgos.forEach((h) => {
      const avance = Number(h.avance) || 0;
      sumaAvance += avance;

      if (h.estado === 'Completado') completados++;
      else if (h.estado === 'En progreso') enProgreso++;
      else if (h.estado === 'Pendiente') pendientes++;
      else if (h.estado === 'Cancelado') cancelados++;
      else enEspera++;

      if (h.estado !== 'Completado' && h.estado !== 'Cancelado' && h.fecha_compromiso) {
        const f = new Date(h.fecha_compromiso + 'T00:00:00');
        if (f < hoy) atrasados++;
        else if (f <= limitePorVencer) porVencer++;
      }

      const area = h.area || 'Sin área';
      if (!porArea[area]) {
        porArea[area] = { total: 0, completados: 0, avancePromedio: 0, porcentajeCompletado: 0 };
      }
      porArea[area].total++;
      if (h.estado === 'Completado') porArea[area].completados++;
      porArea[area].avancePromedio += avance;

      const resp = (h.responsable || '').trim() || 'Sin asignar';
      if (!porResponsable[resp]) {
        porResponsable[resp] = { total: 0, completados: 0, avancePromedio: 0 };
      }
      porResponsable[resp].total++;
      if (h.estado === 'Completado') porResponsable[resp].completados++;
      porResponsable[resp].avancePromedio += avance;
    });

    Object.keys(porArea).forEach((k) => {
      porArea[k].avancePromedio = Math.round(porArea[k].avancePromedio / porArea[k].total);
      porArea[k].porcentajeCompletado = Math.round((porArea[k].completados / porArea[k].total) * 100);
    });

    Object.keys(porResponsable).forEach((k) => {
      porResponsable[k].avancePromedio = Math.round(porResponsable[k].avancePromedio / porResponsable[k].total);
    });

    return {
      total,
      completados,
      enProgreso,
      pendientes,
      enEspera,
      cancelados,
      porVencer,
      atrasados,
      avancePromedio: total > 0 ? Math.round(sumaAvance / total) : 0,
      porcentajeCompletado: total > 0 ? Math.round((completados / total) * 100) : 0,
      porArea,
      porResponsable,
    };
  },
};