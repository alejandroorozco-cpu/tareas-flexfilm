import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { X, Loader2, Plus, Trash2, AlertTriangle } from "lucide-react";

interface Alias {
  id: number;
  alias_erp: string;
  email: string;
  nombre_usuario: string | null;
}

const aliasSchema = z.object({
  alias_erp: z.string().trim().min(2, "El alias ERP es obligatorio"),
  email: z.string().trim().email("Ingresa un correo electrónico válido"),
  nombre_usuario: z.string().trim().optional(),
});

type AliasFormValues = z.infer<typeof aliasSchema>;

export function ModalGestionarAlias({
  abierto,
  onCerrar,
}: {
  abierto: boolean;
  onCerrar: () => void;
}) {
  const queryClient = useQueryClient();
  const [aliasAEliminar, setAliasAEliminar] = useState<Alias | null>(null);
  const [eliminando, setEliminando] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AliasFormValues>({
    resolver: zodResolver(aliasSchema),
    defaultValues: { alias_erp: "", email: "", nombre_usuario: "" },
  });

  const { data: aliases = [], isLoading: cargando } = useQuery({
    queryKey: ["compras_buyer_aliases"],
    enabled: abierto,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("buyer_aliases")
        .select("*")
        .order("alias_erp");
      if (error) throw error;
      return (data || []) as Alias[];
    },
  });

  const refrescar = () =>
    queryClient.invalidateQueries({ queryKey: ["compras_buyer_aliases"] });

  async function onAgregar(values: AliasFormValues) {
    try {
      const { error } = await supabase.from("buyer_aliases").insert({
        alias_erp: values.alias_erp,
        email: values.email.toLowerCase(),
        nombre_usuario: values.nombre_usuario || null,
      });

      if (error) throw error;
      toast.success("Alias agregado");
      reset();
      refrescar();
    } catch (e: any) {
      console.error(e);
      toast.error(
        e.message?.includes("unique")
          ? "Ese alias o correo ya existe"
          : "Error al agregar alias"
      );
    }
  }

  async function confirmarEliminar() {
    if (!aliasAEliminar) return;
    setEliminando(true);
    try {
      const { error } = await supabase
        .from("buyer_aliases")
        .delete()
        .eq("id", aliasAEliminar.id);
      if (error) throw error;
      toast.success("Mapeo eliminado");
      setAliasAEliminar(null);
      refrescar();
    } catch {
      toast.error("Error al eliminar");
    } finally {
      setEliminando(false);
    }
  }

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center p-4 border-b">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              Mapeo de Compradores (ERP)
            </h2>
            <p className="text-xs text-slate-500">
              Asigna el nombre del ERP al correo del usuario
            </p>
          </div>
          <button
            onClick={onCerrar}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {/* Formulario con React Hook Form + Zod */}
          <form
            onSubmit={handleSubmit(onAgregar)}
            className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-700">
              Agregar nuevo mapeo
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Alias ERP (Nombre en reporte) *
                </label>
                <input
                  type="text"
                  {...register("alias_erp")}
                  placeholder="Ej. Cabrera Ramirec"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
                />
                {errors.alias_erp && (
                  <p className="text-[11px] text-red-600 mt-1">
                    {errors.alias_erp.message}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Correo del Usuario *
                </label>
                <input
                  type="email"
                  {...register("email")}
                  placeholder="daniel.cabrera@flexfilm.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
                />
                {errors.email && (
                  <p className="text-[11px] text-red-600 mt-1">
                    {errors.email.message}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre Usuario (Opcional)
                </label>
                <input
                  type="text"
                  {...register("nombre_usuario")}
                  placeholder="Daniel Cabrera"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded hover:bg-blue-700 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                Agregar
              </button>
            </div>
          </form>

          {/* Lista de Aliases */}
          <div>
            <h3 className="text-sm font-semibold text-slate-700 mb-2">
              Mapeos existentes
            </h3>
            {cargando ? (
              <div className="text-center py-4 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600" />
              </div>
            ) : aliases.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-4">
                No hay mapeos registrados.
              </p>
            ) : (
              <ul className="space-y-2">
                {aliases.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-lg"
                  >
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-800">
                        {a.alias_erp}
                      </p>
                      <p className="text-xs text-slate-500">
                        ↳ {a.email}{" "}
                        {a.nombre_usuario && `(${a.nombre_usuario})`}
                      </p>
                    </div>
                    <button
                      onClick={() => setAliasAEliminar(a)}
                      className="p-2 text-red-500 hover:bg-red-50 rounded"
                      title="Eliminar mapeo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Modal limpio de confirmación (reemplaza confirm() nativo) */}
      {aliasAEliminar && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="p-2 bg-red-100 rounded-lg">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-slate-900 text-base">
                Eliminar mapeo de comprador
              </h3>
            </div>
            <p className="text-sm text-slate-600">
              ¿Seguro que deseas eliminar el alias{" "}
              <strong>{aliasAEliminar.alias_erp}</strong> ({aliasAEliminar.email})?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setAliasAEliminar(null)}
                disabled={eliminando}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarEliminar}
                disabled={eliminando}
                className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {eliminando && <Loader2 className="w-4 h-4 animate-spin" />}
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}