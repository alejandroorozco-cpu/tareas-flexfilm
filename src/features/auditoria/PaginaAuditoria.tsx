import { useState } from 'react';
import { useAuditoria } from './hooks/useAuditoria';
import { KpiCards } from './components/KpiCards';
import { TablaHallazgos } from './components/TablaHallazgos';
import { GraficosAuditoria } from './components/GraficosAuditoria';
import { ModalEditarHallazgo } from './components/ModalEditarHallazgo';
import { ModalCrearHallazgo } from './components/ModalCrearHallazgo';
import { auditoriaService } from './services/auditoriaService';
import type { Hallazgo, HallazgoInput } from './types';

export function PaginaAuditoria() {
  const { hallazgos, hallazgosFiltrados, resumen, loading, error, filtros, setFiltros, recargar, usuarioActual } = useAuditoria();
  
  
  const [hallazgoSeleccionado, setHallazgoSeleccionado] = useState<Hallazgo | null>(null);
  const [modalEditarAbierto, setModalEditarAbierto] = useState(false);
  const [modalCrearAbierto, setModalCrearAbierto] = useState(false);

  const handleEditar = (id: number) => {
    const h = hallazgos.find(x => x.id === id);
    if (h) {
      setHallazgoSeleccionado(h);
      setModalEditarAbierto(true);
    }
  };

  const handleGuardar = async (id: number, cambios: Record<string, unknown>) => {
    await auditoriaService.updateHallazgo(id, cambios);
    setModalEditarAbierto(false);
    setHallazgoSeleccionado(null);
    recargar();
  };

  const handleCrear = async (data: HallazgoInput, crearUsuario: boolean) => {
    await auditoriaService.crearHallazgo(data, crearUsuario);
    setModalCrearAbierto(false);
    recargar();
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
        <button onClick={recargar} className="mt-4 bg-blue-600 text-white px-4 py-2 rounded">Reintentar</button>
      </div>
    );
  }

  // Determinamos si es auditor o admin
  const esPrivilegiado = usuarioActual.rol === 'admin' || usuarioActual.rol === 'supervisor' || usuarioActual.rol === 'auditor';
  const esAuditado = !esPrivilegiado;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            {esPrivilegiado ? 'Seguimiento de Hallazgos' : 'Mis No Conformidades'}
          </h1>
          <p className="text-slate-500 text-sm">
            {esPrivilegiado ? 'Auditoría de Procesos' : `Hola, ${usuarioActual.email}`}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={recargar} className="bg-white border text-slate-700 px-4 py-2 rounded-lg hover:bg-slate-50">↻ Actualizar</button>
          
          {/* Solo el auditor/admin puede crear hallazgos */}
          {esPrivilegiado && (
            <button onClick={() => setModalCrearAbierto(true)} className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 shadow-sm font-medium">
              + Nuevo Hallazgo
            </button>
          )}
        </div>
      </div>
      
      <KpiCards resumen={resumen} />
      
      {/* Solo el auditor/admin ve los gráficos globales */}
      {esPrivilegiado && <GraficosAuditoria resumen={resumen} />}
      
      <TablaHallazgos 
        hallazgos={hallazgosFiltrados} 
        filtros={filtros} 
        setFiltros={setFiltros} 
        onEditar={handleEditar} 
      />

      <ModalEditarHallazgo 
        hallazgo={hallazgoSeleccionado}
        onClose={() => { setModalEditarAbierto(false); setHallazgoSeleccionado(null); }}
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