import { useState } from 'react';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import { useAuditoria } from './hooks/useAuditoria';
import { KpiCards } from './components/KpiCards';
import { TablaHallazgos } from './components/TablaHallazgos';
import { GraficosAuditoria } from './components/GraficosAuditoria';
import { ModalEditarHallazgo } from './components/ModalEditarHallazgo';
import { ModalCrearHallazgo } from './components/ModalCrearHallazgo';
import { SeccionProcedimientos } from './components/SeccionProcedimientos';
import { SeccionRequisitosIncidentes } from './components/SeccionRequisitosIncidentes';
import { auditoriaService } from './services/auditoriaService';
import type { Hallazgo, HallazgoInput } from './types';

export function PaginaAuditoria() {
  const {
    hallazgos,
    hallazgosFiltrados,
    resumen,
    loading,
    error,
    filtros,
    setFiltros,
    recargar,
    usuarioActual,
  } = useAuditoria();

  const [modalEditarAbierto, setModalEditarAbierto] = useState(false);
  const [hallazgoSeleccionado, setHallazgoSeleccionado] = useState<Hallazgo | null>(null);
  const [modalCrearAbierto, setModalCrearAbierto] = useState(false);
  const [tabActiva, setTabActiva] = useState<'hallazgos' | 'cumplimiento' | 'procedimientos'>('hallazgos');

  const handleEditar = (id: number) => {
    const h = hallazgos.find((x) => x.id === id);
    if (h) {
      setHallazgoSeleccionado(h);
      setModalEditarAbierto(true);
    }
  };

  const handleGuardar = async (id: number, cambios: Record<string, unknown>) => {
    await auditoriaService.updateHallazgo(id, {
      ...cambios,
      _usuarioEmail: usuarioActual.email,
    });
    setModalEditarAbierto(false);
    setHallazgoSeleccionado(null);
    recargar();
  };

  const handleCrear = async (data: HallazgoInput, crearUsuario: boolean) => {
    await auditoriaService.crearHallazgo(data, crearUsuario, usuarioActual.email);
    setModalCrearAbierto(false);
    recargar();
  };

  const handleExportarExcel = () => {
    if (hallazgosFiltrados.length === 0) {
      toast.warning('No hay hallazgos para exportar con los filtros actuales.');
      return;
    }

    const filas = hallazgosFiltrados.map((h) => ({
      ID: h.id_original || h.id,
      Área: h.area,
      Origen: h.origen || 'Auditoria Interna',
      'Cláusula ISO': h.clausula_iso || '',
      'Hallazgo / Acción': h.accion,
      'Causa Raíz': h.causa_raiz || '',
      Responsable: h.responsable || '',
      'Correo Responsable': h.responsable_email || '',
      'Fecha Compromiso': h.fecha_compromiso || '',
      Estado: h.estado,
      '% Avance': h.avance,
      'Verificación Eficacia': h.verificacion_eficacia || '',
      'Próximo Paso': h.proximo_paso || '',
      Bloqueadores: h.bloqueadores || '',
    }));

    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Auditoria_ISO9001');
    XLSX.writeFile(wb, `Auditoria_Hallazgos_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success(`Exportados ${filas.length} hallazgos a Excel.`);
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center text-red-500">
        <p>Error al cargar datos: {error}</p>
        <button onClick={recargar} className="mt-4 bg-blue-600 text-white px-4 py-2 rounded">
          Reintentar
        </button>
      </div>
    );
  }

  const esPrivilegiado = usuarioActual.rol === 'admin' || usuarioActual.rol === 'auditor';

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            {esPrivilegiado ? 'Control de Cumplimiento y Auditoría (ISO 9001)' : 'Mis No Conformidades'}
          </h1>
          <p className="text-slate-500 text-sm">
            {esPrivilegiado
              ? 'Hallazgos CAPA, matriz de requisitos, incidentes flash y procedimientos de planta'
              : `Hola, ${usuarioActual.email}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportarExcel}
            className="bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 shadow-sm text-sm font-medium"
          >
            Exportar Excel
          </button>
          <button
            type="button"
            onClick={recargar}
            className="bg-white border text-slate-700 px-4 py-2 rounded-lg hover:bg-slate-50 text-sm"
          >
            Actualizar
          </button>

          {esPrivilegiado && (
            <button
              type="button"
              onClick={() => setModalCrearAbierto(true)}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 shadow-sm text-sm font-medium"
            >
              + Nuevo Hallazgo
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTabActiva('hallazgos')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tabActiva === 'hallazgos'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border hover:bg-slate-50'
          }`}
        >
          Hallazgos y CAPA
        </button>
        <button
          type="button"
          onClick={() => setTabActiva('cumplimiento')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tabActiva === 'cumplimiento'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border hover:bg-slate-50'
          }`}
        >
          Requisitos, Incidentes y MOC
        </button>
        <button
          type="button"
          onClick={() => setTabActiva('procedimientos')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tabActiva === 'procedimientos'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border hover:bg-slate-50'
          }`}
        >
          Procedimientos Controlados
        </button>
      </div>

      {tabActiva === 'procedimientos' ? (
        <SeccionProcedimientos
          esPrivilegiado={esPrivilegiado}
          usuarioEmail={usuarioActual.email}
        />
      ) : tabActiva === 'cumplimiento' ? (
        <SeccionRequisitosIncidentes
          esPrivilegiado={esPrivilegiado}
          usuarioEmail={usuarioActual.email}
        />
      ) : (
        <>
          <KpiCards resumen={resumen} />

          {esPrivilegiado && <GraficosAuditoria resumen={resumen} />}

          <TablaHallazgos
            hallazgos={hallazgosFiltrados}
            filtros={filtros}
            setFiltros={setFiltros}
            onEditar={handleEditar}
          />
        </>
      )}

      <ModalEditarHallazgo
        hallazgo={hallazgoSeleccionado}
        onClose={() => {
          setModalEditarAbierto(false);
          setHallazgoSeleccionado(null);
        }}
        onGuardar={handleGuardar}
      />

      {modalCrearAbierto && (
        <ModalCrearHallazgo
          onClose={() => setModalCrearAbierto(false)}
          onCrear={handleCrear}
        />
      )}
    </div>
  );
}