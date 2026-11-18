// src/features/scrap/PaginaScrap.tsx
import { useState, useEffect } from "react";
import { Trash2, FileText, History, Settings2, BarChart3, Mail } from "lucide-react";
import { useAuthStore } from "@/store/authStore";

import { useMateriales } from "./hooks/useMateriales";
import { useFolio } from "./hooks/useFolio";
import { useCatalogos } from "./hooks/useCatalogos";
import { useImpresionRemision } from "./hooks/useImpresionRemision";

import { crearDatosIniciales, crearLineaVacia } from "./constants";
import type { DatosRemision, TicketLinea, CampoTransporte, VistaScrap } from "./types";

import { VistaFormulario } from "./components/VistaFormulario";
import { VistaHistorial } from "./components/VistaHistorial";
import { VistaCatalogo } from "./components/VistaCatalogo";
import { VistaReportes } from "./components/VistaReportes";
import { VistaConfiguracion } from "./components/VistaConfiguracion";
import { ModalConfirmar } from "./components/ModalConfirmar";
import { ModalAgregarOpcion } from "./components/ModalAgregarOpcion";

export function PaginaScrap() {
  const { usuario } = useAuthStore();
  const [vista, setVista] = useState<VistaScrap>("formulario");

  const { folio, recargarFolio } = useFolio();
  const {
    materiales,
    nuevoMaterial,
    setNuevoMaterial,
    editandoId,
    setEditandoId,
    editForm,
    setEditForm,
    agregarMaterial,
    guardarEdicion,
    eliminarMaterial,
  } = useMateriales();

  const {
    cajas,
    placas,
    conductores,
    consignatarios,
    lineasTransporte,
    perfilesChofer,
    agregarOpcion,
    vincularChoferConDestino,
  } = useCatalogos();

  const { imprimiendo, guardarEImprimir } = useImpresionRemision();

  const [datos, setDatos] = useState<DatosRemision>(() => {
    const inicial = crearDatosIniciales();
    inicial.remision_no = folio;
    return inicial;
  });

  const [lineas, setLineas] = useState<TicketLinea[]>([crearLineaVacia()]);

  const [modalOpcionAbierto, setModalOpcionAbierto] = useState(false);
  const [campoOpcionActivo, setCampoOpcionActivo] = useState<CampoTransporte | null>(null);

  const [modalConfirmarAbierto, setModalConfirmarAbierto] = useState(false);
  const [idMaterialAEliminar, setIdMaterialAEliminar] = useState<number | null>(null);

  useEffect(() => {
    setDatos((prev) => ({ ...prev, remision_no: folio }));
  }, [folio]);

  const pesoNetoTotal = lineas.reduce((sum, l) => sum + (Number(l.peso_neto) || 0), 0);
  const pesoBrutoTotal = lineas.reduce((sum, l) => sum + (Number(l.peso_bruto) || 0), 0);

  function handleChangeDatos(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    const { name, value } = e.target;
    setDatos((prev) => ({ ...prev, [name]: value }));
  }

  function handleSeleccionarConductor(nombreConductor: string) {
    const perfil = perfilesChofer.find((p) => p.nombre === nombreConductor);
    const consig = perfil?.consignatario_id
      ? consignatarios.find((c) => c.id === perfil.consignatario_id)
      : undefined;
    const linea = perfil?.linea_transporte_id
      ? lineasTransporte.find((l) => l.id === perfil.linea_transporte_id)
      : undefined;

    setDatos((prev) => ({
      ...prev,
      conductor: nombreConductor,
      visto_bueno_carga: nombreConductor,
      ...(consig ? { consignatario_nombre: consig.nombre, consignatario_direccion: consig.direccion } : {}),
      ...(linea ? { linea_transporte: linea.nombre } : {}),
    }));
  }

  function handleSeleccionarConsignatario(nombreConsignatario: string) {
    const consig = consignatarios.find((c) => c.nombre === nombreConsignatario);
    setDatos((prev) => ({
      ...prev,
      consignatario_nombre: nombreConsignatario,
      consignatario_direccion: consig ? consig.direccion : prev.consignatario_direccion,
    }));
  }

  function handleGuardarVinculoChofer() {
    vincularChoferConDestino(datos.conductor, datos.consignatario_nombre, datos.linea_transporte);
  }

  function handleLineaChange(index: number, field: keyof TicketLinea, value: string) {
    const nuevas = [...lineas];
    nuevas[index] = { ...nuevas[index], [field]: value };
    if (field === "codigo") {
      const mat = materiales.find((m) => m.codigo === value);
      if (mat) {
        nuevas[index].descripcion = mat.nombre_comun;
        nuevas[index].unidad = mat.unidad;
      }
    }
    setLineas(nuevas);
  }

  function agregarLinea() {
    setLineas([...lineas, crearLineaVacia()]);
  }
  function eliminarLinea(index: number) {
    if (lineas.length === 1) return;
    setLineas(lineas.filter((_, i) => i !== index));
  }

  function handleAbrirModalOpcion(campo: CampoTransporte) {
    setCampoOpcionActivo(campo);
    setModalOpcionAbierto(true);
  }

  function handleAgregarOpcionModal(
    valor: string,
    extra?: { direccion?: string; consignatarioId?: number | null; lineaTransporteId?: number | null }
  ) {
    const campo = campoOpcionActivo;
    if (campo) {
      agregarOpcion(campo, valor, extra, (val, extraRes) => {
        if (campo === "caja_no" || campo === "placas_caja") {
          setDatos((prev) => ({ ...prev, [campo]: val }));
        } else if (campo === "conductor") {
          const consig = extraRes?.consignatario_id
            ? consignatarios.find((c) => c.id === extraRes.consignatario_id)
            : undefined;
          const linea = extraRes?.linea_transporte_id
            ? lineasTransporte.find((l) => l.id === extraRes.linea_transporte_id)
            : undefined;
          setDatos((prev) => ({
            ...prev,
            conductor: val,
            visto_bueno_carga: val,
            ...(consig ? { consignatario_nombre: consig.nombre, consignatario_direccion: consig.direccion } : {}),
            ...(linea ? { linea_transporte: linea.nombre } : {}),
          }));
        } else if (campo === "consignatario") {
          setDatos((prev) => ({
            ...prev,
            consignatario_nombre: val,
            consignatario_direccion: extraRes?.direccion || extra?.direccion || prev.consignatario_direccion,
          }));
        } else if (campo === "linea_transporte") {
          setDatos((prev) => ({ ...prev, linea_transporte: val }));
        }
      });
    }
    setModalOpcionAbierto(false);
    setCampoOpcionActivo(null);
  }

  function solicitarEliminarMaterial(id: number) {
    setIdMaterialAEliminar(id);
    setModalConfirmarAbierto(true);
  }

  function confirmarEliminarMaterial() {
    if (idMaterialAEliminar !== null) {
      eliminarMaterial(idMaterialAEliminar);
    }
    setModalConfirmarAbierto(false);
    setIdMaterialAEliminar(null);
  }

  function handleGuardarEImprimir() {
    guardarEImprimir(datos, lineas, pesoNetoTotal, pesoBrutoTotal, usuario?.email, () => {
      setLineas([crearLineaVacia()]);
      setDatos((prev) => ({ ...prev, observaciones: "" }));
      recargarFolio();
    });
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1200px] mx-auto pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Trash2 className="w-8 h-8 text-slate-400" /> Módulo Scrap
          </h1>
        </div>
        <div className="flex bg-slate-200 p-1 rounded-lg overflow-x-auto">
          <button
            onClick={() => setVista("formulario")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors whitespace-nowrap ${
              vista === "formulario" ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileText className="w-4 h-4 inline mr-2" /> Remisión
          </button>
          <button
            onClick={() => setVista("historial")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors whitespace-nowrap ${
              vista === "historial" ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <History className="w-4 h-4 inline mr-2" /> Historial
          </button>
          <button
            onClick={() => setVista("catalogo")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors whitespace-nowrap ${
              vista === "catalogo" ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Settings2 className="w-4 h-4 inline mr-2" /> Catálogo
          </button>
          <button
            onClick={() => setVista("reportes")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors whitespace-nowrap ${
              vista === "reportes" ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="w-4 h-4 inline mr-2" /> Reportes
          </button>
          <button
            onClick={() => setVista("configuracion")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors whitespace-nowrap ${
              vista === "configuracion" ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Mail className="w-4 h-4 inline mr-2" /> Configuración
          </button>
        </div>
      </div>

      {vista === "formulario" && (
        <VistaFormulario
          datos={datos}
          lineas={lineas}
          materiales={materiales}
          pesoNetoTotal={pesoNetoTotal}
          pesoBrutoTotal={pesoBrutoTotal}
          imprimiendo={imprimiendo}
          cajas={cajas}
          placas={placas}
          conductores={conductores}
          consignatarios={consignatarios}
          lineasTransporte={lineasTransporte}
          onChangeDatos={handleChangeDatos}
          onSeleccionarConductor={handleSeleccionarConductor}
          onSeleccionarConsignatario={handleSeleccionarConsignatario}
          onGuardarVinculoChofer={handleGuardarVinculoChofer}
          onLineaChange={handleLineaChange}
          onAgregarLinea={agregarLinea}
          onEliminarLinea={eliminarLinea}
          onAbrirModal={handleAbrirModalOpcion}
          onGuardarEImprimir={handleGuardarEImprimir}
        />
      )}

      {vista === "historial" && <VistaHistorial />}

      {vista === "catalogo" && (
        <VistaCatalogo
          materiales={materiales}
          nuevoMaterial={nuevoMaterial}
          setNuevoMaterial={setNuevoMaterial}
          editandoId={editandoId}
          setEditandoId={setEditandoId}
          editForm={editForm}
          setEditForm={setEditForm}
          agregarMaterial={agregarMaterial}
          guardarEdicion={guardarEdicion}
          solicitarEliminarMaterial={solicitarEliminarMaterial}
        />
      )}

      {vista === "reportes" && <VistaReportes />}

      {vista === "configuracion" && <VistaConfiguracion />}

      <ModalAgregarOpcion
        abierto={modalOpcionAbierto}
        campo={campoOpcionActivo}
        consignatarios={consignatarios}
        lineasTransporte={lineasTransporte}
        onAgregar={handleAgregarOpcionModal}
        onCancelar={() => setModalOpcionAbierto(false)}
      />

      <ModalConfirmar
        abierto={modalConfirmarAbierto}
        titulo="Eliminar Material"
        mensaje="¿Estás seguro de que deseas eliminar este material del catálogo? Esta acción no se puede deshacer."
        onConfirmar={confirmarEliminarMaterial}
        onCancelar={() => setModalConfirmarAbierto(false)}
      />
    </div>
  );
}