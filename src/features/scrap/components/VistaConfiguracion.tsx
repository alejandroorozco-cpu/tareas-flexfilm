import { useState, useEffect } from "react";
import { Plus, Trash2, Mail, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import type { ScrapCorreo } from "../types";
import {
  listarCorreos,
  agregarCorreo,
  eliminarCorreo,
  listarCorreosPlan,
  agregarCorreoPlan,
  eliminarCorreoPlan,
} from "../services/scrapService";

export function VistaConfiguracion() {
  const [correos, setCorreos] = useState<ScrapCorreo[]>([]);
  const [nuevoCorreo, setNuevoCorreo] = useState("");

  const [correosPlan, setCorreosPlan] = useState<ScrapCorreo[]>([]);
  const [nuevoCorreoPlan, setNuevoCorreoPlan] = useState("");
  const [nuevoNombrePlan, setNuevoNombrePlan] = useState("");

  const [cargando, setCargando] = useState(true);

  async function cargar() {
    setCargando(true);
    try {
      const [cRem, cPlan] = await Promise.all([listarCorreos(), listarCorreosPlan()]);
      setCorreos(cRem);
      setCorreosPlan(cPlan);
    } catch {
      toast.error("Error al cargar correos");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function handleAgregar(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevoCorreo.trim() || !nuevoCorreo.includes("@")) {
      toast.error("Ingresa un correo válido");
      return;
    }
    try {
      const { error } = await agregarCorreo(nuevoCorreo);
      if (error) throw error;
      toast.success("Correo de remisiones agregado");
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

  async function handleAgregarPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevoCorreoPlan.trim() || !nuevoCorreoPlan.includes("@")) {
      toast.error("Ingresa un correo válido para el Plan Diario");
      return;
    }
    try {
      const { error } = await agregarCorreoPlan(nuevoCorreoPlan, nuevoNombrePlan);
      if (error) throw error;
      toast.success("Destinatario del Plan Diario agregado");
      setNuevoCorreoPlan("");
      setNuevoNombrePlan("");
      cargar();
    } catch (e: any) {
      toast.error("Error: " + e.message);
    }
  }

  async function handleEliminarPlan(id: number) {
    try {
      const { error } = await eliminarCorreoPlan(id);
      if (error) throw error;
      toast.success("Destinatario eliminado");
      cargar();
    } catch (e: any) {
      toast.error("Error: " + e.message);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* LISTA 1: REMISIONES */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 bg-blue-100 text-blue-700 rounded-lg">
            <Mail className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Correos de Remisión (Salida Real)</h2>
            <p className="text-xs text-slate-500">Reciben el PDF 1:1 y las fotos de los tickets cuando se genera una remisión.</p>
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
          <button type="submit" className="px-4 py-2 bg-brand text-white font-bold rounded-lg hover:bg-brand-dark transition flex items-center gap-1.5 text-sm">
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

      {/* LISTA 2: PLAN DIARIO (ANTES DE LAS 4 PM) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 bg-amber-100 text-amber-700 rounded-lg">
            <CalendarClock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Correos del Plan Diario (Antes de 4:00 PM)</h2>
            <p className="text-xs text-slate-500">Reciben el programa de salidas del día siguiente para coordinar proveedor y logística.</p>
          </div>
        </div>

        <form onSubmit={handleAgregarPlan} className="space-y-2 mb-6">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={nuevoNombrePlan}
              onChange={(e) => setNuevoNombrePlan(e.target.value)}
              placeholder="Nombre / Área (opcional)"
              className="sm:w-44 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
            />
            <input
              type="email"
              value={nuevoCorreoPlan}
              onChange={(e) => setNuevoCorreoPlan(e.target.value)}
              placeholder="logistica@flexfilm.com"
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
            />
            <button type="submit" className="px-4 py-2 bg-amber-600 text-white font-bold rounded-lg hover:bg-amber-700 transition flex items-center justify-center gap-1.5 text-sm">
              <Plus className="w-4 h-4" /> Agregar
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {cargando ? (
            <p className="text-sm text-slate-500 text-center py-4">Cargando...</p>
          ) : correosPlan.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-4">Aún no hay destinatarios para el Plan Diario.</p>
          ) : (
            correosPlan.map((c) => (
              <div key={c.id} className="flex justify-between items-center p-3 bg-amber-50/40 border border-amber-200 rounded-lg">
                <div>
                  <div className="text-sm font-semibold text-slate-800">{c.correo}</div>
                  {c.nombre && <div className="text-[11px] text-slate-500">{c.nombre}</div>}
                </div>
                <button onClick={() => handleEliminarPlan(c.id)} className="p-1.5 text-red-500 hover:bg-red-100 rounded transition">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}