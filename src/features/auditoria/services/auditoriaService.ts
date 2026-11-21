import { supabase } from '@/lib/supabase';
import { secondaryAuth, db } from '@/lib/firebase';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import type { Hallazgo, HallazgoUpdate, ResumenAuditoria, HallazgoInput, ProcedimientoAuditoria } from '../types';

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
    return data as Hallazgo[];
  },

  async updateHallazgo(id: number, cambios: HallazgoUpdate): Promise<void> {
    const { error } = await supabase
      .from('auditoria_hallazgos')
      .update({
        ...cambios,
        ultima_actualizacion: new Date().toISOString()
      })
      .eq('id', id);

    if (error) throw error;
  },

  async crearHallazgo(data: HallazgoInput, crearUsuario: boolean): Promise<void> {
    // 1. Si se solicitó, crear el usuario usando la App Secundaria
    if (crearUsuario && data.responsable_email) {
      try {
        // Usamos secondaryAuth para NO cerrar la sesión del auditor actual
        const tempPassword = Math.random().toString(36).slice(-10) + 'A1!';
        const userCredential = await createUserWithEmailAndPassword(secondaryAuth, data.responsable_email, tempPassword);
        const user = userCredential.user;

        // Guardamos su perfil en Firestore (usando la instancia principal de db)
        await setDoc(doc(db, 'users', user.uid), {
          nombre: data.responsable,
          email: data.responsable_email,
          rol: 'AUDITADO',
          activo: true,
          creadoEn: new Date().toISOString()
        });

        // Enviamos correo para que establezca su contraseña
        await sendPasswordResetEmail(secondaryAuth, data.responsable_email);
        
        // Cerramos la sesión en la app secundaria para limpiar el estado
        await signOut(secondaryAuth);
        
        console.log('Usuario creado e invitación enviada.');

      } catch (error: unknown) {
        const firebaseError = error as { code?: string, message?: string };
        if (firebaseError.code === 'auth/email-already-in-use') {
          console.log('El usuario ya existía en Firebase, se asignará el hallazgo.');
        } else {
          throw new Error('Error al crear usuario en Firebase: ' + firebaseError.message);
        }
      }
    }

    // 2. Insertar el hallazgo en Supabase
    const { error: supabaseError } = await supabase
      .from('auditoria_hallazgos')
      .insert([{
        ...data,
        evidencias: [],
        ultima_actualizacion: new Date().toISOString()
      }]);

    if (supabaseError) throw supabaseError;
  },

  calcularResumen(hallazgos: Hallazgo[]): ResumenAuditoria {
    const total = hallazgos.length;
    let completados = 0, enProgreso = 0, pendientes = 0, enEspera = 0, atrasados = 0;
    let sumaAvance = 0;
    const porArea: ResumenAuditoria['porArea'] = {};
    const porResponsable: ResumenAuditoria['porResponsable'] = {};

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    hallazgos.forEach(h => {
      const avance = Number(h.avance) || 0;
      sumaAvance += avance;

      if (h.estado === 'Completado') completados++;
      else if (h.estado === 'En progreso') enProgreso++;
      else if (h.estado === 'Pendiente') pendientes++;
      else enEspera++;

      if (h.estado !== 'Completado' && h.estado !== 'Cancelado' && h.fecha_compromiso) {
        const f = new Date(h.fecha_compromiso + 'T00:00:00');
        if (f < hoy) atrasados++;
      }

      const area = h.area || 'Sin área';
      if (!porArea[area]) porArea[area] = { total: 0, completados: 0, avancePromedio: 0, porcentajeCompletado: 0 };
      porArea[area].total++;
      if (h.estado === 'Completado') porArea[area].completados++;
      porArea[area].avancePromedio += avance;

      const resp = (h.responsable || '').trim() || 'Sin asignar';
      if (!porResponsable[resp]) porResponsable[resp] = { total: 0, completados: 0, avancePromedio: 0 };
      porResponsable[resp].total++;
      if (h.estado === 'Completado') porResponsable[resp].completados++;
      porResponsable[resp].avancePromedio += avance;
    });

    Object.keys(porArea).forEach(k => {
      porArea[k].avancePromedio = Math.round(porArea[k].avancePromedio / porArea[k].total);
      porArea[k].porcentajeCompletado = Math.round((porArea[k].completados / porArea[k].total) * 100);
    });

    Object.keys(porResponsable).forEach(k => {
      porResponsable[k].avancePromedio = Math.round(porResponsable[k].avancePromedio / porResponsable[k].total);
    });

    return {
      total, completados, enProgreso, pendientes, enEspera, atrasados,
      avancePromedio: total > 0 ? Math.round(sumaAvance / total) : 0,
      porcentajeCompletado: total > 0 ? Math.round((completados / total) * 100) : 0,
      porArea, porResponsable
    };
  }
};