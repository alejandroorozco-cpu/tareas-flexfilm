import { useState, useEffect, useMemo } from 'react';
import { auditoriaService } from '../services/auditoriaService';
import { cloudinaryService } from '../services/cloudinaryService';
import type { ProcedimientoAuditoria } from '../types';

interface Props {
  esPrivilegiado: boolean;
  usuarioEmail: string | null;
}

export function SeccionProcedimientos({ esPrivilegiado, usuarioEmail }: Props) {
  const [procedimientos, setProcedimientos] = useState<ProcedimientoAuditoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtroArea, setFiltroArea] = useState('');

  // Modal de subida
  const [modalAbierto, setModalAbierto] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [form, setForm] = useState({
    codigo: '',
    titulo: '',
    area: '',
    version: 'Rev. 01',
    descripcion: '',
  });

  const cargar = async () => {
    try {
      setLoading(true);
      const data = await auditoriaService.getProcedimientos();
      setProcedimientos(data);
    } catch (err) {
      console.error('Error cargando procedimientos:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  const areasUnicas = useMemo(
    () => Array.from(new Set(procedimientos.map(p => p.area).filter(Boolean))).sort(),
    [procedimientos]
  );

  const filtrados = useMemo(() => {
    return procedimientos.filter(p => {
      if (filtroArea && p.area !== filtroArea) return false;
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase();
        const texto = `${p.codigo} ${p.titulo} ${p.area} ${p.version} ${p.descripcion || ''}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [procedimientos, filtroArea, busqueda]);

  const handleSubir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archivo || !form.codigo.trim() || !form.titulo.trim() || !form.area.trim()) {
      alert('Completa Código, Título, Área y selecciona un archivo.');
      return;
    }

    try {
      setSubiendo(true);
      const url = await cloudinaryService.subirEvidencia(archivo);
      await auditoriaService.crearProcedimiento({
        codigo: form.codigo.trim().toUpperCase(),
        titulo: form.titulo.trim(),
        area: form.area.trim(),
        version: form.version.trim() || 'Rev. 01',
        descripcion: form.descripcion.trim() || null,
        archivo_url: url,
        archivo_nombre: archivo.name,
        subido_por: usuarioEmail,
      });
      setModalAbierto(false);
      setArchivo(null);
      setForm({ codigo: '', titulo: '', area: '', version: 'Rev. 01', descripcion: '' });
      await cargar();
    } catch (err) {
      alert('Error al subir procedimiento: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setSubiendo(false);
    }
  };

  const handleEliminar = async (proc: ProcedimientoAuditoria) => {
    if (!window.confirm(`¿Eliminar el procedimiento "${proc.codigo} - ${proc.titulo}"?`)) return;
    try {
      await auditoriaService.eliminarProcedimiento(proc.id);
      setProcedimientos(prev => prev.filter(p => p.id !== proc.id));
    } catch (err) {
      alert('Error al eliminar: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800 text-base">📘 Procedimientos e Instructivos de Trabajo</h3>
          <p className="text-xs text-slate-500">Consulta y descarga documentos normativos vigentes por área</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            className="border rounded-lg px-2.5 py-1.5 text-sm text-slate-700"
            value={filtroArea}
            onChange={e => setFiltroArea(e.target.value)}
          >
            <option value="">Todas las áreas</option>
            {areasUnicas.map(a => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Buscar código o título..."
            className="border rounded-lg px-3 py-1.5 text-sm w-48"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
          />

          {esPrivilegiado && (
            <button
              type="button"
              onClick={() => setModalAbierto(true)}
              className="bg-blue-600 text-white px-3.5 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm"
            >
              + Subir Procedimiento
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">Cargando procedimientos...</div>
      ) : filtrados.length === 0 ? (
        <div className="py-10 text-center border-2 border-dashed border-slate-200 rounded-xl text-sm text-slate-500">
          No hay procedimientos registrados con los filtros actuales.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtrados.map(proc => (
            <div key={proc.id} className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:border-blue-300 transition bg-slate-50/40">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                    {proc.codigo}
                  </span>
                  <span className="text-[11px] font-semibold bg-slate-200 text-slate-700 px-2 py-0.5 rounded">
                    {proc.version}
                  </span>
                </div>

                <h4 className="font-bold text-slate-800 text-sm leading-snug">{proc.titulo}</h4>

                <div className="text-xs font-medium text-indigo-700">Área: {proc.area}</div>

                {proc.descripcion && (
                  <p className="text-xs text-slate-600 line-clamp-2">{proc.descripcion}</p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 truncate max-w-[140px]" title={proc.archivo_nombre}>
                  📄 {proc.archivo_nombre}
                </span>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={proc.archivo_url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 bg-emerald-600 text-white rounded text-xs font-semibold hover:bg-emerald-700"
                  >
                    Ver / Descargar
                  </a>
                  {esPrivilegiado && (
                    <button
                      type="button"
                      onClick={() => handleEliminar(proc)}
                      className="px-2 py-1 text-red-600 hover:bg-red-50 rounded text-xs font-semibold"
                      title="Eliminar procedimiento"
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalAbierto && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="flex justify-between items-center p-4 border-b">
              <h3 className="text-base font-bold text-slate-800">Subir Nuevo Procedimiento</h3>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                disabled={subiendo}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubir} className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Código *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. PRO-ALM-001"
                    className="w-full border rounded p-2 text-sm font-mono uppercase"
                    value={form.codigo}
                    onChange={e => setForm({ ...form, codigo: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Revisión / Versión</label>
                  <input
                    type="text"
                    placeholder="Ej. Rev. 01"
                    className="w-full border rounded p-2 text-sm"
                    value={form.version}
                    onChange={e => setForm({ ...form, version: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Título del Procedimiento *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Procedimiento de Conteo Cíclico y Ajustes"
                  className="w-full border rounded p-2 text-sm"
                  value={form.titulo}
                  onChange={e => setForm({ ...form, titulo: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Área / Departamento *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Almacén / Calidad / Mantenimiento"
                  className="w-full border rounded p-2 text-sm"
                  value={form.area}
                  onChange={e => setForm({ ...form, area: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Descripción breve</label>
                <textarea
                  rows={2}
                  placeholder="Alcance o notas de esta revisión..."
                  className="w-full border rounded p-2 text-sm"
                  value={form.descripcion}
                  onChange={e => setForm({ ...form, descripcion: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Archivo (PDF, Word, Excel, Imagen) *</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                  onChange={e => setArchivo(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  disabled={subiendo}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={subiendo}
                  className="px-4 py-2 text-sm bg-blue-600 text-white rounded font-semibold hover:bg-blue-700 disabled:opacity-50"
                >
                  {subiendo ? 'Subiendo documento...' : 'Guardar Procedimiento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}