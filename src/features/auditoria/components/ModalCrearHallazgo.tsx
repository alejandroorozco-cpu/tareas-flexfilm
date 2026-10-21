import { useState } from 'react';
import { ESTADOS } from '../lib/constants';
import type { HallazgoInput, EstadoHallazgo } from '../types';

interface Props {
  onClose: () => void;
  onCrear: (data: HallazgoInput, crearUsuario: boolean) => Promise<void>;
}

export function ModalCrearHallazgo({ onClose, onCrear }: Props) {
  const [guardando, setGuardando] = useState(false);
  const [crearUsuario, setCrearUsuario] = useState(true);
  const [formData, setFormData] = useState<HallazgoInput>({
    area: '',
    accion: '',
    responsable: '',
    responsable_email: '',
    fecha_compromiso: new Date().toISOString().split('T')[0],
    estado: 'Pendiente',
    avance: 0,
    proximo_paso: '',
    bloqueadores: '',
    comentarios: ''
  });

  const handleChange = (campo: keyof HallazgoInput, valor: string | number | null) => {
    setFormData((prev: HallazgoInput) => ({ ...prev, [campo]: valor }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.area || !formData.accion || !formData.responsable || !formData.responsable_email) {
      alert("Por favor llena los campos obligatorios (Área, Acción, Responsable y Correo).");
      return;
    }
    try {
      setGuardando(true);
      await onCrear(formData, crearUsuario);
    } catch (err: unknown) {
      alert('Error al crear el hallazgo: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="text-lg font-bold text-slate-800">Crear Nuevo Hallazgo</h2>
          <button onClick={onClose} disabled={guardando} className="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 overflow-y-auto flex-1 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Área *</label>
              <input type="text" required className="w-full border rounded p-2 text-sm" value={formData.area} onChange={e => handleChange('area', e.target.value)} placeholder="Ej. Mantenimiento" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha Compromiso</label>
              <input type="date" className="w-full border rounded p-2 text-sm" value={formData.fecha_compromiso || ''} onChange={e => handleChange('fecha_compromiso', e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Acción / No Conformidad *</label>
            <textarea required className="w-full border rounded p-2 text-sm h-20" value={formData.accion} onChange={e => handleChange('accion', e.target.value)} placeholder="Detalle de lo que se encontró mal..."></textarea>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre del Responsable *</label>
              <input type="text" required className="w-full border rounded p-2 text-sm" value={formData.responsable} onChange={e => handleChange('responsable', e.target.value)} placeholder="Ej. Juan Pérez" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Correo Electrónico *</label>
              <input type="email" required className="w-full border rounded p-2 text-sm" value={formData.responsable_email || ''} onChange={e => handleChange('responsable_email', e.target.value)} placeholder="correo@flexfilm.com" />
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={crearUsuario} onChange={e => setCrearUsuario(e.target.checked)} className="w-4 h-4 text-blue-600" />
              <span className="text-sm text-blue-800 font-medium">Crear cuenta y enviar invitación a este correo automáticamente</span>
            </label>
            <p className="text-xs text-blue-600 mt-1 ml-6">Si se desmarca, el usuario deberá existir previamente.</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Estado Inicial</label>
              <select className="w-full border rounded p-2 text-sm" value={formData.estado} onChange={e => handleChange('estado', e.target.value as EstadoHallazgo)}>
                {ESTADOS.map(est => <option key={est} value={est}>{est}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">% Avance</label>
              <input type="number" min="0" max="100" step="5" className="w-full border rounded p-2 text-sm" value={formData.avance} onChange={e => handleChange('avance', Number(e.target.value))} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Observaciones del Auditor</label>
            <textarea className="w-full border rounded p-2 text-sm h-16" value={formData.comentarios || ''} onChange={e => handleChange('comentarios', e.target.value)} placeholder="Notas iniciales..."></textarea>
          </div>
        </form>

        <div className="p-4 border-t bg-slate-50 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-200 rounded" disabled={guardando}>Cancelar</button>
          <button onClick={handleSubmit} className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50" disabled={guardando}>
            {guardando ? 'Creando...' : 'Crear Hallazgo'}
          </button>
        </div>
      </div>
    </div>
  );
}