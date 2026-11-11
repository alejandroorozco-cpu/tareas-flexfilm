// src/features/empaque/PaginaEmpaque.tsx
import { useState } from "react";
import { Package, ArrowLeftRight, Search, Loader2, Database } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { useEmpaque } from "./hooks/useEmpaque";
import { eliminarMaterial } from "./services/empaqueApi";
import { VistaInventario } from "./components/VistaInventario";
import { VistaMovimientos } from "./components/VistaMovimientos";
import { VistaInventarioERP } from "./components/VistaInventarioERP";
import { ModalMaterial } from "./components/ModalMaterial";
import { ModalMovimiento } from "./components/ModalMovimiento";
import { ModalConfirmar } from "@/features/scrap/components/ModalConfirmar";
import type { VistaEmpaque, MaterialEmpaque } from "./types";

export function PaginaEmpaque() {
  const { usuario } = useAuthStore();
  const { materiales, movimientos, cargando, recargar } = useEmpaque();

  const [vista, setVista] = useState<VistaEmpaque>("inventario");
  const [busqueda, setBusqueda] = useState("");

  const [modalMaterial, setModalMaterial] = useState(false);
  const [materialEditar, setMaterialEditar] = useState<MaterialEmpaque | null>(null);
  const [modalMovimiento, setModalMovimiento] = useState(false);

  const [modalConfirmar, setModalConfirmar] = useState(false);
  const [idAEliminar, setIdAEliminar] = useState<number | null>(null);

  const esAdmin = usuario?.rol === "admin";
  const esSupervisor = usuario?.rol === "supervisor";
  const puedeEditar = esAdmin || esSupervisor;

  async function confirmarEliminar() {
    if (!idAEliminar) return;
    try {
      await eliminarMaterial(idAEliminar);
      toast.success("Material eliminado");
      recargar();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Error desconocido";
      toast.error("Error: " + msg);
    } finally {
      setModalConfirmar(false);
      setIdAEliminar(null);
    }
  }

  if (!puedeEditar) {
    return (
      <div className="p-8 text-center text-red-600 font-bold bg-red-50 rounded-xl m-8">
        No tienes permisos para acceder a este módulo.
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1400px] mx-auto pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Package className="w-8 h-8 text-slate-400" /> Material de Empaque
          </h1>
          <p className="text-slate-500 mt-1">Control de inventario, kardex y reporte ERP</p>
        </div>
        <div className="flex bg-slate-200 p-1 rounded-lg">
          <button
            onClick={() => setVista("inventario")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors ${
              vista === "inventario" ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Package className="w-4 h-4 inline mr-2" /> Inventario
          </button>
          <button
            onClick={() => setVista("movimientos")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors ${
              vista === "movimientos" ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ArrowLeftRight className="w-4 h-4 inline mr-2" /> Movimientos
          </button>
          <button
            onClick={() => setVista("erp")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors ${
              vista === "erp" ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Database className="w-4 h-4 inline mr-2" /> Inventario ERP
          </button>
        </div>
      </div>

      {vista === "inventario" && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por código, nombre o tipo..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-10 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/30 outline-none"
            />
          </div>
        </div>
      )}

      {vista === "erp" ? (
        <VistaInventarioERP />
      ) : cargando ? (
        <div className="flex justify-center items-center h-64 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      ) : vista === "inventario" ? (
        <VistaInventario
          materiales={materiales}
          busqueda={busqueda}
          onNuevo={() => { setMaterialEditar(null); setModalMaterial(true); }}
          onEditar={(m) => { setMaterialEditar(m); setModalMaterial(true); }}
          onEliminar={(id) => { setIdAEliminar(id); setModalConfirmar(true); }}
        />
      ) : (
        <VistaMovimientos
          movimientos={movimientos}
          materiales={materiales}
          onNuevo={() => setModalMovimiento(true)}
        />
      )}

      <ModalMaterial
        abierto={modalMaterial}
        material={materialEditar}
        onCerrar={() => setModalMaterial(false)}
        onGuardado={recargar}
      />
      <ModalMovimiento
        abierto={modalMovimiento}
        materiales={materiales}
        onCerrar={() => setModalMovimiento(false)}
        onGuardado={recargar}
      />
      <ModalConfirmar
        abierto={modalConfirmar}
        titulo="Eliminar Material"
        mensaje="¿Estás seguro de que deseas eliminar este material? Esta acción no se puede deshacer."
        onConfirmar={confirmarEliminar}
        onCancelar={() => { setModalConfirmar(false); setIdAEliminar(null); }}
      />
    </div>
  );
}