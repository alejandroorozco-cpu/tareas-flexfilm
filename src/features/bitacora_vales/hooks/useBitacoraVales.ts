import { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { onAuthStateChanged } from 'firebase/auth';
import { toast } from 'sonner';
import { auth } from '@/lib/firebase';
import { valesManualesService } from '@/features/vales_manuales/services/valesManualesService';
import { normalizarIdEmpleado } from '@/features/vales_manuales/hooks/useValesManuales';
import { bitacoraService } from '../services/bitacoraService';
import type { BitacoraInput, EstadoBitacora } from '../types';

export function useBitacoraVales() {
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<EstadoBitacora | ''>('');
  const [sesion, setSesion] = useState<{ uid: string | null; email: string | null }>({
    uid: auth.currentUser?.uid || null,
    email: auth.currentUser?.email || null,
  });

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setSesion({ uid: user?.uid || null, email: user?.email || null });
    });
    return () => unsub();
  }, []);

  const { data: registros = [], isLoading: cargandoBitacora } = useQuery({
    queryKey: ['vales_manuales_bitacora'],
    queryFn: () => bitacoraService.getRegistros(),
  });

  const { data: empleados = [], isLoading: cargandoEmpleados } = useQuery({
    queryKey: ['vales_manuales_empleados'],
    queryFn: () => valesManualesService.getEmpleados(),
  });

  const empleadosMap = useMemo(() => {
    const mapa: Record<string, string> = {};
    empleados.forEach((e) => {
      const nombre = String(e.nombre || '').trim().toUpperCase();
      if (!nombre) return;
      const raw = String(e.id || '').trim().toUpperCase();
      const norm = normalizarIdEmpleado(raw);
      if (raw) mapa[raw] = nombre;
      if (norm) mapa[norm] = nombre;
    });
    return mapa;
  }, [empleados]);

  const registrosFiltrados = useMemo(() => {
    return registros.filter((r) => {
      if (filtroEstado && r.estado !== filtroEstado) return false;
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase();
        const texto = `${r.numero_vale} ${r.numero_empleado} ${r.nombre_empleado} ${r.linea} ${r.area} ${r.organizacion} ${r.cerrado_por || ''} ${r.comentarios || ''}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [registros, filtroEstado, busqueda]);

  const crearRegistro = async (input: BitacoraInput) => {
    const creado = await bitacoraService.crearRegistro(input, {
      userId: sesion.uid,
      creadoPor: sesion.email,
    });
    queryClient.invalidateQueries({ queryKey: ['vales_manuales_bitacora'] });
    toast.success(`BitÃ¡cora registrada para vale #${creado.numero_vale}`);
    return creado;
  };

  const registrarEmpleado = async (id: string, nombre: string) => {
    const emp = await valesManualesService.registrarEmpleado(id, nombre, {
      userId: sesion.uid,
      creadoPor: sesion.email,
    });
    queryClient.invalidateQueries({ queryKey: ['vales_manuales_empleados'] });
    toast.success(`Empleado ${emp.nombre} registrado`);
    return emp;
  };

  const actualizarComentario = async (id: number, comentarios: string) => {
    await bitacoraService.actualizarComentario(id, comentarios, {
      usuario: sesion.email,
    });
    queryClient.invalidateQueries({ queryKey: ['vales_manuales_bitacora'] });
    toast.success('Comentario de bitÃ¡cora actualizado');
  };

  const cambiarEstado = async (id: number, estado: EstadoBitacora) => {
    await bitacoraService.cambiarEstado(id, estado, {
      usuario: sesion.email,
    });
    queryClient.invalidateQueries({ queryKey: ['vales_manuales_bitacora'] });
    toast.success(`Registro marcado como ${estado}`);
  };

  return {
    registros,
    registrosFiltrados,
    empleadosMap,
    cargando: cargandoBitacora || cargandoEmpleados,
    busqueda,
    setBusqueda,
    filtroEstado,
    setFiltroEstado,
    crearRegistro,
    registrarEmpleado,
    actualizarComentario,
    cambiarEstado,
  };
}