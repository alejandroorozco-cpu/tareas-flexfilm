import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import type { Material, NuevoMaterialForm } from "../types";
import {
  listarMateriales,
  crearMaterial,
  actualizarMaterial,
  eliminarMaterialPorId,
} from "../services/scrapService";

export function useMateriales() {
  const [materiales, setMateriales] = useState<Material[]>([]);
  const [cargandoMateriales, setCargandoMateriales] = useState(true);

  const [nuevoMaterial, setNuevoMaterial] = useState<NuevoMaterialForm>({
    codigo: "",
    nombre_comun: "",
    unidad: "KG",
    precio: "",
    tipo_residuo: "RME",
    clave_semarnat: "",
    tipo_operacion: "",
  });
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Material | null>(null);

  const cargarMateriales = useCallback(async () => {
    setCargandoMateriales(true);
    try {
      const data = await listarMateriales();
      setMateriales(data);
    } catch (e: any) {
      toast.error("Error al cargar materiales: " + (e.message || ""));
    } finally {
      setCargandoMateriales(false);
    }
  }, []);

  useEffect(() => {
    cargarMateriales();
  }, [cargarMateriales]);

  async function agregarMaterial() {
    if (!nuevoMaterial.codigo.trim() || !nuevoMaterial.nombre_comun.trim()) {
      toast.error("Código y Nombre son obligatorios");
      return;
    }
    const precioNum = Number(nuevoMaterial.precio);
    if (Number.isNaN(precioNum) || precioNum < 0) {
      toast.error("El precio debe ser un número válido mayor o igual a 0");
      return;
    }

    try {
      const { error } = await crearMaterial({
        codigo: nuevoMaterial.codigo.toUpperCase().trim(),
        nombre_comun: nuevoMaterial.nombre_comun.trim(),
        unidad: nuevoMaterial.unidad,
        precio: precioNum,
        tipo_residuo: nuevoMaterial.tipo_residuo || "RME",
        clave_semarnat: nuevoMaterial.clave_semarnat?.trim().toUpperCase() || null,
        tipo_operacion: nuevoMaterial.tipo_operacion?.trim().toUpperCase() || null,
      });
      if (error) throw error;
      toast.success("Material agregado");
      setNuevoMaterial({
        codigo: "",
        nombre_comun: "",
        unidad: "KG",
        precio: "",
        tipo_residuo: "RME",
        clave_semarnat: "",
        tipo_operacion: "",
      });
      await cargarMateriales();
    } catch (e: any) {
      toast.error("Error: " + e.message);
    }
  }

  async function guardarEdicion() {
    if (!editForm) return;
    if (!editForm.codigo.trim() || !editForm.nombre_comun.trim()) {
      toast.error("Código y Nombre son obligatorios");
      return;
    }
    const precioNum = Number(editForm.precio);
    if (Number.isNaN(precioNum) || precioNum < 0) {
      toast.error("El precio debe ser un número válido mayor o igual a 0");
      return;
    }

    try {
      const { error } = await actualizarMaterial({
        id: editForm.id,
        codigo: editForm.codigo.toUpperCase().trim(),
        nombre_comun: editForm.nombre_comun.trim(),
        unidad: editForm.unidad,
        precio: precioNum,
        tipo_residuo: editForm.tipo_residuo || "RME",
        clave_semarnat: editForm.clave_semarnat?.trim().toUpperCase() || null,
        tipo_operacion: editForm.tipo_operacion?.trim().toUpperCase() || null,
      });
      if (error) throw error;
      toast.success("Actualizado");
      setEditandoId(null);
      setEditForm(null);
      await cargarMateriales();
    } catch (e: any) {
      toast.error("Error: " + e.message);
    }
  }

  async function eliminarMaterial(id: number) {
    try {
      const { error } = await eliminarMaterialPorId(id);
      if (error) throw error;
      toast.success("Eliminado");
      await cargarMateriales();
    } catch (e: any) {
      toast.error("Error: " + e.message);
    }
  }

  return {
    materiales,
    cargandoMateriales,
    nuevoMaterial,
    setNuevoMaterial,
    editandoId,
    setEditandoId,
    editForm,
    setEditForm,
    agregarMaterial,
    guardarEdicion,
    eliminarMaterial,
    cargarMateriales,
  };
}