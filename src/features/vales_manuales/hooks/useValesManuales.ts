import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  valesManualesService,
  LINEAS_VALE,
  AREAS_VALE,
  ORGANIZACIONES_VALE,
  JUSTIFICACIONES_VALE,
} from '../services/valesManualesService';
import type { ValeManualInput, EstadoVale } from '../types';

export function normalizarIdEmpleado(id?: string | null): string {
  if (!id) return '';
  return String(id).trim().toUpperCase().replace(/^0+/, '') || String(id).trim().toUpperCase();
}

function useDebounceLocal<T>(value: T, delayMs = 200): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

function obtenerSesionActual(): { uid: string | null; email: string | null } {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
        const parsed = JSON.parse(localStorage.getItem(k) || 'null');
        const user = parsed?.user || parsed?.currentSession?.user;
        if (user) {
          return { uid: user.id || null, email: user.email || null };
        }
      }
    }
  } catch {
    // ignorar errores de lectura de sesión
  }
  return { uid: null, email: null };
}

export function useValesManuales() {
  const queryClient = useQueryClient();
  const sesion = useMemo(() => obtenerSesionActual(), []);

  const [filtroEstado, setFiltroEstado] = useState<EstadoVale | ''>('');
  const [busqueda, setBusqueda] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [ordenAscendente, setOrdenAscendente] = useState(false);
  const busquedaDebounced = useDebounceLocal(busqueda, 200);

  const {
    data: vales = [],
    isLoading: cargando,
    refetch: recargarVales,
  } = useQuery({
    queryKey: ['vales_manuales_registros'],
    queryFn: () => valesManualesService.getVales(),
    staleTime: 60_000,
    gcTime: 300_000,
  });

  const { data: empleados = [] } = useQuery({
    queryKey: ['vales_manuales_empleados'],
    queryFn: () => valesManualesService.getEmpleados(),
    staleTime: 300_000,
    gcTime: 600_000,
  });

  const {
    data: catalogos = {
      lineas: [...LINEAS_VALE],
      areas: [...AREAS_VALE],
      orgs: [...ORGANIZACIONES_VALE],
      justificaciones: [...JUSTIFICACIONES_VALE],
    },
    refetch: recargarCatalogos,
  } = useQuery({
    queryKey: ['vales_manuales_catalogos'],
    queryFn: () => valesManualesService.obtenerCatalogos(),
    staleTime: 300_000,
    gcTime: 600_000,
  });

  const empleadosMap = useMemo<Record<string, string>>(() => {
    const record: Record<string, string> = {};
    for (const emp of empleados) {
      if (emp.id && emp.nombre) {
        record[String(emp.id).trim().toUpperCase()] = emp.nombre;
        const norm = normalizarIdEmpleado(emp.id);
        if (norm) record[norm] = emp.nombre;
      }
    }
    return record;
  }, [empleados]);

  const buscarNombreEmpleado = (id: string) => {
    if (!id) return undefined;
    return (
      empleadosMap[String(id).trim().toUpperCase()] ||
      empleadosMap[normalizarIdEmpleado(id)]
    );
  };

  const valesFiltrados = useMemo(() => {
    const q = busquedaDebounced.trim().toLowerCase();
    const desdeTime = fechaDesde ? new Date(`${fechaDesde}T00:00:00`).getTime() : null;
    const hastaTime = fechaHasta ? new Date(`${fechaHasta}T23:59:59.999`).getTime() : null;

    const filtrados = vales.filter((v) => {
      if (filtroEstado && v.estado !== filtroEstado) return false;

      if (desdeTime !== null || hastaTime !== null) {
        const fechaRaw = v.creado_en || '';
        const t = fechaRaw ? new Date(fechaRaw).getTime() : NaN;
        if (Number.isNaN(t)) return false;
        if (desdeTime !== null && t < desdeTime) return false;
        if (hastaTime !== null && t > hastaTime) return false;
      }

      if (!q) return true;

      const textoMateriales = Array.isArray(v.materiales)
        ? v.materiales
            .map((m) => `${m.codigo || ''} ${m.descripcion || ''} ${m.locacion || ''} ${m.ordenCompra || ''}`)
            .join(' ')
        : '';

      const campos = [
        String(v.numero_vale ?? ''),
        `#${v.numero_vale ?? ''}`,
        v.numero_empleado || '',
        v.nombre_empleado || '',
        v.linea || '',
        v.area || '',
        v.organizacion || '',
        v.estado || '',
        v.comentarios || '',
        v.creado_por || '',
        v.cerrado_por || '',
        textoMateriales,
      ]
        .join(' ')
        .toLowerCase();

      return campos.includes(q);
    });

    return [...filtrados].sort((a, b) => {
      const diff = (Number(a.numero_vale) || 0) - (Number(b.numero_vale) || 0);
      return ordenAscendente ? diff : -diff;
    });
  }, [vales, filtroEstado, busquedaDebounced, fechaDesde, fechaHasta, ordenAscendente]);

  const estadisticas = useMemo(() => {
    const total = vales.length;
    const abiertos = vales.filter((v) => v.estado === 'Abierto').length;
    const cerrados = vales.filter((v) => v.estado === 'Cerrado').length;
    return { total, abiertos, cerrados };
  }, [vales]);

  const crearValeMutation = useMutation({
    mutationFn: (input: ValeManualInput) =>
      valesManualesService.crearVale(input, {
        userId: sesion.uid,
        creadoPor: sesion.email,
      }),
    onSuccess: (creado) => {
      queryClient.invalidateQueries({ queryKey: ['vales_manuales_registros'] });
      queryClient.invalidateQueries({ queryKey: ['vales_manuales_empleados'] });
      toast.success(`Vale #${creado.numero_vale} registrado correctamente`);
    },
  });

  const crearVale = async (input: ValeManualInput) => crearValeMutation.mutateAsync(input);

  const registrarEmpleado = async (id: string, nombre: string) => {
    const emp = await valesManualesService.registrarEmpleado(id, nombre, {
      userId: sesion.uid,
      creadoPor: sesion.email,
    });
    queryClient.invalidateQueries({ queryKey: ['vales_manuales_empleados'] });
    return emp;
  };

  const agregarOpcionCatalogo = async (tipo: 'linea' | 'area' | 'org' | 'justificacion', valor: string) => {
    const guardada = await valesManualesService.agregarOpcionCatalogo(tipo, valor, sesion.email);
    await queryClient.invalidateQueries({ queryKey: ['vales_manuales_catalogos'] });
    toast.success(`Agregado "${guardada}" a ${tipo.toUpperCase()}`);
    return guardada;
  };

  const actualizarComentario = async (id: number, comentarios: string) => {
    await valesManualesService.actualizarComentario(id, comentarios, {
      usuario: sesion.email,
    });
    queryClient.invalidateQueries({ queryKey: ['vales_manuales_registros'] });
    toast.success('Comentario actualizado');
  };

  const cambiarEstadoVale = async (id: number, estado: EstadoVale) => {
    await valesManualesService.cambiarEstadoVale(id, estado, {
      usuario: sesion.email,
    });
    queryClient.invalidateQueries({ queryKey: ['vales_manuales_registros'] });
    toast.success(estado === 'Cerrado' ? 'Vale marcado como Cerrado' : 'Vale reabierto');
  };

  const recargar = async () => {
    await recargarVales();
  };

  return {
    vales,
    valesFiltrados,
    cargando,
    estadisticas,
    filtroEstado,
    setFiltroEstado,
    busqueda,
    setBusqueda,
    fechaDesde,
    setFechaDesde,
    fechaHasta,
    setFechaHasta,
    ordenAscendente,
    setOrdenAscendente,
    catalogos,
    recargarCatalogos,
    agregarOpcionCatalogo,
    empleadosMap,
    buscarNombreEmpleado,
    crearVale,
    registrarEmpleado,
    actualizarComentario,
    cambiarEstadoVale,
    cambiarEstado: cambiarEstadoVale,
    recargarVales,
    recargar,
  };
}