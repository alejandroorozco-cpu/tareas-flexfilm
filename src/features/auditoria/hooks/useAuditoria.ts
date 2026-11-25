import { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { auditoriaService } from '../services/auditoriaService';
import type { FiltrosAuditoria } from '../types';

export function useAuditoria() {
  const queryClient = useQueryClient();
  const [filtros, setFiltros] = useState<FiltrosAuditoria>({});
  const [usuarioActual, setUsuarioActual] = useState<{ email: string | null; rol: string }>({
    email: null,
    rol: 'cargando',
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user && user.email) {
        try {
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          const rolRaw = userDoc.exists() ? String(userDoc.data().rol || 'auditado') : 'auditado';
          setUsuarioActual({ email: user.email, rol: rolRaw.toLowerCase().trim() });
        } catch (err) {
          console.error('Error obteniendo rol:', err);
          setUsuarioActual({ email: user.email, rol: 'auditado' });
        }
      } else {
        setUsuarioActual({ email: null, rol: 'anonimo' });
      }
    });
    return () => unsubscribe();
  }, []);

  const {
    data: hallazgos = [],
    isLoading: loadingQuery,
    error: queryError,
  } = useQuery({
    queryKey: ['auditoria_hallazgos'],
    enabled: usuarioActual.rol !== 'cargando',
    queryFn: () => auditoriaService.getHallazgos(),
  });

  const recargar = () => {
    queryClient.invalidateQueries({ queryKey: ['auditoria_hallazgos'] });
  };

  const hallazgosPermitidos = useMemo(() => {
    if (usuarioActual.rol === 'admin' || usuarioActual.rol === 'auditor') {
      return hallazgos;
    }
    const emailNorm = (usuarioActual.email || '').toLowerCase().trim();
    return hallazgos.filter(
      (h) => (h.responsable_email || '').toLowerCase().trim() === emailNorm
    );
  }, [hallazgos, usuarioActual]);

  const hallazgosFiltrados = useMemo(() => {
    return hallazgosPermitidos.filter((h) => {
      if (filtros.estado && h.estado !== filtros.estado) return false;
      if (filtros.area && h.area !== filtros.area) return false;
      if (filtros.origen && h.origen !== filtros.origen) return false;
      if (filtros.responsable && h.responsable !== filtros.responsable) return false;
      if (filtros.texto) {
        const t = filtros.texto.toLowerCase();
        const match = (
          (h.accion || '') +
          ' ' +
          (h.area || '') +
          ' ' +
          (h.clausula_iso || '') +
          ' ' +
          (h.responsable || '')
        )
          .toLowerCase()
          .includes(t);
        if (!match) return false;
      }
      return true;
    });
  }, [hallazgosPermitidos, filtros]);

  const resumen = useMemo(() => {
    return auditoriaService.calcularResumen(hallazgosPermitidos);
  }, [hallazgosPermitidos]);

  return {
    hallazgos: hallazgosPermitidos,
    hallazgosFiltrados,
    resumen,
    loading: loadingQuery || usuarioActual.rol === 'cargando',
    error: queryError instanceof Error ? queryError.message : null,
    filtros,
    setFiltros,
    recargar,
    usuarioActual,
  };
}