import { useState, useEffect, useMemo } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { auditoriaService } from '../services/auditoriaService';
import type { Hallazgo, FiltrosAuditoria } from '../types';

export function useAuditoria() {
  const [hallazgos, setHallazgos] = useState<Hallazgo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtros, setFiltros] = useState<FiltrosAuditoria>({});
  
  // Estado para saber quién está logueado
  const [usuarioActual, setUsuarioActual] = useState<{ email: string | null, rol: string }>({ email: null, rol: 'cargando' });

  // 1. Escuchar el estado de autenticación y obtener el rol
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user && user.email) {
        try {
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          const rol = userDoc.exists() ? userDoc.data().rol : 'auditado'; // Por defecto asumimos auditado
          setUsuarioActual({ email: user.email, rol });
        } catch (err) {
          console.error("Error obteniendo rol:", err);
          setUsuarioActual({ email: user.email, rol: 'auditado' });
        }
      } else {
        setUsuarioActual({ email: null, rol: 'anonimo' });
      }
    });
    return () => unsubscribe();
  }, []);

  // 2. Cargar los datos cuando sepamos quién es el usuario
  const cargarDatos = async () => {
    if (usuarioActual.rol === 'cargando') return; // Esperar a saber el rol

    try {
      setLoading(true);
      setError(null);
      const data = await auditoriaService.getHallazgos();
      setHallazgos(data);
    } catch (err: unknown) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Error al cargar hallazgos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioActual.rol]); // Se vuelve a ejecutar si cambia el rol

  // 3. Filtrar por permisos (Auditor/Admin ven todo, Auditado ve lo suyo)
  const hallazgosPermitidos = useMemo(() => {
    if (usuarioActual.rol === 'admin' || usuarioActual.rol === 'supervisor' || usuarioActual.rol === 'auditor') {
      return hallazgos;
    }
    // Si es auditado, solo sus hallazgos
    return hallazgos.filter(h => h.responsable_email === usuarioActual.email);
  }, [hallazgos, usuarioActual]);

  // 4. Aplicar los filtros de la UI (estado, área, texto, etc.)
  const hallazgosFiltrados = useMemo(() => {
    return hallazgosPermitidos.filter(h => {
      if (filtros.estado && h.estado !== filtros.estado) return false;
      if (filtros.area && h.area !== filtros.area) return false;
      if (filtros.responsable && h.responsable !== filtros.responsable) return false;
      if (filtros.texto) {
        const t = filtros.texto.toLowerCase();
        const match = (h.accion + ' ' + h.area + ' ' + (h.responsable || '')).toLowerCase().includes(t);
        if (!match) return false;
      }
      return true;
    });
  }, [hallazgosPermitidos, filtros]);

  // 5. Calcular resumen SOLO con los datos permitidos
  const resumen = useMemo(() => {
    return auditoriaService.calcularResumen(hallazgosPermitidos);
  }, [hallazgosPermitidos]);

  return { 
    hallazgos: hallazgosPermitidos, 
    hallazgosFiltrados, 
    resumen, 
    loading: loading || usuarioActual.rol === 'cargando', 
    error, 
    filtros, 
    setFiltros, 
    recargar: cargarDatos,
    usuarioActual
  };
}