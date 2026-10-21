import { useState, useEffect } from 'react';
import type { Hallazgo, EstadoHallazgo, EvidenciaItem } from '../types';
import { ESTADOS } from '../lib/constants';
import { cloudinaryService } from '../services/cloudinaryService';
import { useUsuarios } from '../hooks/useUsuarios';

interface Props {
  hallazgo: Hallazgo | null;
  onClose: () => void;
  onGuardar: (id: number, cambios: Record<string, unknown>) => Promise<void>;
}

export function ModalEditarHallazgo({ hallazgo, onClose, onGuardar }: Props) {
  const [formData, setFormData] = useState<Partial<Hallazgo>>({});
  const [guardando, setGuardando] = useState(false);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  
  const { usuarios } = useUsuarios();

  useEffect(() => {
    if (hallazgo) {
      setFormData({
        estado: hallazgo.estado,
        avance: hallazgo.avance,
        fecha_compromiso: hallazgo.fecha_compromiso,
        proximo_paso: hallazgo.proximo_paso || '',
        bloqueadores: hallazgo.bloqueadores || '',
        comentarios: hallazgo.comentarios || '',
        evidencias: hallazgo.evidencias || [],
        responsable: hallazgo.responsable || '',
        responsable_email: hallazgo.responsable_email || '',
        // Ya no cargamos evidencia_url
      });
      setArchivos([]);
    }
  }, [hallazgo]);

  if (!hallazgo) return null;

  const handleChange = (campo: keyof Hallazgo, valor: string | number | null) => {
    setFormData(prev => ({ ...prev, [campo]: valor }));
  };

  const handleResponsableChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const emailSeleccionado = e.target.value;
    const usuario = usuarios.find(u => u.email === emailSeleccionado);
    if (usuario) {
      setFormData(prev => ({ 
        ...prev, 
        responsable: usuario.nombre,
        responsable_email: usuario.email 
      }));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setArchivos(Array.from(e.target.files));
    }
  };

  const handleSubmit = async () => {
    try {
      setGuardando(true);
      let nuevasEvidencias = formData.evidencias || [];

      if (archivos.length > 0) {
        setSubiendo(true);
        const urlsSubidas = await Promise.all(
          archivos.map(async (file) => {
            const url = await cloudinaryService.subirEvidencia(file);
            const nuevaEv: EvidenciaItem = {
              url,
              nombre: file.name,
              provider: 'cloudinary',
              subidoEn: new Date().toISOString(),
            };
            return nuevaEv;
          })
        );
        nuevasEvidencias = [...nuevasEvidencias, ...urlsSubidas];
        setSubiendo(false);
      }

      await onGuardar(hallazgo.id, {
        ...formData,
        evidencias: nuevasEvidencias,
      });
    } catch (err) {
      alert('Error al guardar: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="text-lg font-bold text-slate-800">Editar Hallazgo #{hallazgo.id_original || hallazgo.id}</h2>
          <button onClick={onClose} disabled={guardando} className="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          <div className="bg-slate-50 p-3 rounded text-sm text-slate-700">
            <strong>Acción:</strong> {hallazgo.accion}
            <br />
            <strong>Área:</strong> {hallazgo.area}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Asignar Responsable</label>
            <select 
              className="w-full border rounded p-2 text-sm"
              value={formData.responsable_email || ''}
              onChange={handleResponsableChange}
            >
              <option value="">Selecciona un usuario...</option>
              {usuarios.map(u => (
                <option key={u.id} value={u.email}>{u.nombre} ({u.email})</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Estado</label>
              <select className="w-full border rounded p-2 text-sm" value={formData.estado || ''} onChange={e => handleChange('estado', e.target.value as EstadoHallazgo)}>
                {ESTADOS.map(est => <option key={est} value={est}>{est}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">% Avance</label>
              <input type="number" min="0" max="100" step="5" className="w-full border rounded p-2 text-sm" value={formData.avance ?? 0} onChange={e => handleChange('avance', Number(e.target.value))} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha Compromiso</label>
            <input type="date" className="w-full border rounded p-2 text-sm" value={formData.fecha_compromiso || ''} onChange={e => handleChange('fecha_compromiso', e.target.value)} />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Próximo Paso Concreto</label>
            <textarea className="w-full border rounded p-2 text-sm h-20" value={formData.proximo_paso || ''} onChange={e => handleChange('proximo_paso', e.target.value)}></textarea>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Bloqueadores</label>
            <input type="text" className="w-full border rounded p-2 text-sm" value={formData.bloqueadores || ''} onChange={e => handleChange('bloqueadores', e.target.value)} />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Comentarios</label>
            <textarea className="w-full border rounded p-2 text-sm h-20" value={formData.comentarios || ''} onChange={e => handleChange('comentarios', e.target.value)}></textarea>
          </div>

          {/* Sección de Evidencias (Solo Cloudinary) */}
          <div className="bg-slate-50 border border-slate-200 p-4 rounded-lg">
            <h4 className="font-semibold text-sm text-slate-700 mb-2">Evidencias adjuntas (Cloudinary)</h4>
            
            {formData.evidencias && formData.evidencias.length > 0 ? (
              <ul className="mb-3 space-y-1">
                {formData.evidencias.map((ev, i) => (
                  <li key={i} className="text-sm text-blue-600 truncate">
                    <a href={ev.url} target="_blank" rel="noreferrer" className="hover:underline">
                      📎 {ev.nombre || 'Archivo'}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500 mb-3">No hay evidencias subidas.</p>
            )}

            <input 
              type="file" 
              multiple 
              onChange={handleFileChange}
              className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
            {archivos.length > 0 && (
              <p className="text-xs text-blue-600 mt-2">{archivos.length} archivo(s) seleccionado(s) para subir al guardar.</p>
            )}
          </div>
        </div>

        <div className="p-4 border-t bg-slate-50 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-200 rounded" disabled={guardando}>
            Cancelar
          </button>
          <button onClick={handleSubmit} className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50" disabled={guardando}>
            {subiendo ? 'Subiendo evidencias...' : guardando ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </div>
    </div>
  );
}