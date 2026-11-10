// src/features/scrap/components/VistaConfiguracion.tsx
import { useState, useEffect } from "react";
import { Plus, Trash2, Mail } from "lucide-react";
import { toast } from "sonner";
import type { ScrapCorreo } from "../types";
import { listarCorreos, agregarCorreo, eliminarCorreo } from "../services/scrapService";

export function VistaConfiguracion() {
  const [correos, setCorreos] = useState<ScrapCorreo[]>([]);
  const [nuevoCorreo, setNuevoCorreo] = useState("");
  const [cargando, setCargando] = useState(true);

  async function cargar() {
    setCargando(true);
    try {
      const data = await listarCorreos();
      setCorreos(data);
    } catch {
      toast.error("Error al cargar correos");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { cargar(); }, []);

  async function handleAgregar(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevoCorreo.trim() || !nuevoCorreo.includes("@")) {
      toast.error("Ingresa un correo válido");
      return;
    }
    try {
      const { error } = await agregarCorreo(nuevoCorreo);
      if (error) throw error;
      toast.success("Correo agregado");
      setNuevoCorreo("");
      cargar();
    } catch (e: any) {
      toast.error("Error: " + e.message);
    }
  }

  async function handleEliminar(id: number) {
    try {
      const { error } = await eliminarCorreo(id);
      if (error) throw error;
      toast.success("Correo eliminado");
      cargar();
    } catch (e: any) {
      toast.error("Error: " + e.message);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-blue-100 text-blue-700 rounded-lg">
          <Mail className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">Destinatarios de Correo</h2>
          <p className="text-sm text-slate-500">Estas personas recibirán un correo cada vez que se guarde una remisión.</p>
        </div>
      </div>

      <form onSubmit={handleAgregar} className="flex gap-2 mb-6">
        <input
          type="email"
          value={nuevoCorreo}
          onChange={(e) => setNuevoCorreo(e.target.value)}
          placeholder="ejemplo@flexfilm.com"
          className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
        />
        <button type="submit" className="px-4 py-2 bg-brand text-white font-bold rounded-lg hover:bg-brand-dark transition flex items-center gap-2">
          <Plus className="w-4 h-4" /> Agregar
        </button>
      </form>

      <div className="space-y-2">
        {cargando ? (
          <p className="text-sm text-slate-500 text-center py-4">Cargando...</p>
        ) : correos.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-4">No hay correos configurados.</p>
        ) : (
          correos.map((c) => (
            <div key={c.id} className="flex justify-between items-center p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-sm font-semibold text-slate-700">{c.correo}</span>
              <button onClick={() => handleEliminar(c.id)} className="p-1.5 text-red-500 hover:bg-red-100 rounded transition">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
