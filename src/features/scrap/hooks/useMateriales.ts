// src/features/scrap/hooks/useMateriales.ts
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

  // Estados del formulario de catálogo
  const [nuevoMaterial, setNuevoMaterial] = useState<NuevoMaterialForm>({
    codigo: "",
    nombre_comun: "",
    unidad: "KG",
    precio: "",
  });
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Material | null>(null);

  const cargarMateriales = useCallback(async () => {
    setCargandoMateriales(true);
    try {
      const data = await listarMateriales();
      setMateriales(data);
    } catch {
      toast.error("Error al cargar materiales");
    } finally {
      setCargandoMateriales(false);
    }
  }, []);

  useEffect(() => {
    cargarMateriales();
  }, [cargarMateriales]);

  async function agregarMaterial() {
    if (!nuevoMaterial.codigo || !nuevoMaterial.nombre_comun) {
      toast.error("Código y Nombre son obligatorios");
      return;
    }
    try {
      const { error } = await crearMaterial({
        codigo: nuevoMaterial.codigo.toUpperCase().trim(),
        nombre_comun: nuevoMaterial.nombre_comun.trim(),
        unidad: nuevoMaterial.unidad,
        precio: Number(nuevoMaterial.precio) || 0,
      });
      if (error) throw error;
      toast.success("Material agregado");
      setNuevoMaterial({ codigo: "", nombre_comun: "", unidad: "KG", precio: "" });
      await cargarMateriales();
    } catch (e: any) {
      toast.error("Error: " + e.message);
    }
  }

  async function guardarEdicion() {
    if (!editForm) return;
    try {
      const { error } = await actualizarMaterial({
        id: editForm.id,
        codigo: editForm.codigo.toUpperCase().trim(),
        nombre_comun: editForm.nombre_comun.trim(),
        unidad: editForm.unidad,
        precio: Number(editForm.precio) || 0,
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
