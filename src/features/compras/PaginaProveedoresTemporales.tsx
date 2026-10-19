import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Search,
  Loader2,
  Pencil,
  Trash2,
  Mail,
  Phone,
  User,
  Building2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import type { ProveedorTemporal } from "@/types/compras";
import { useAuthStore } from "@/store/authStore";
import { ModalCrearProveedorTemporal } from "./ModalCrearProveedorTemporal";
import { ModalEditarProveedorTemporal } from "./ModalEditarProveedorTemporal";

export function PaginaProveedoresTemporales() {
  const navigate = useNavigate();
  const { usuario } = useAuthStore();

  const [proveedores, setProveedores] = useState<ProveedorTemporal[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [modalCrear, setModalCrear] = useState(false);
  const [modalEditar, setModalEditar] = useState<ProveedorTemporal | null>(null);
  const [eliminando, setEliminando] = useState<number | null>(null);

  const puedeEditar = usuario?.rol === "admin" || usuario?.rol === "comprador";

  async function cargar() {
    setCargando(true);
    try {
      const { data, error } = await supabase
        .from("proveedores_temporales")
        .select("*")
        .eq("activo", true)
        .order("vendor_name", { ascending: true });

      if (error) throw error;
      setProveedores(data || []);
    } catch (e: any) {
      console.error(e);
      toast.error("Error al cargar: " + e.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function eliminar(prov: ProveedorTemporal) {
    if (!confirm(`¿Desactivar "${prov.vendor_name}"?\n\nPodrás reactivarlo después editándolo.`)) {
      return;
    }

    setEliminando(prov.id);
    try {
      const { error } = await supabase
        .from("proveedores_temporales")
        .update({ activo: false })
        .eq("id", prov.id);

      if (error) throw error;

      toast.success("Proveedor desactivado");
      cargar();
    } catch (e: any) {
      console.error(e);
      toast.error("Error: " + e.message);
    } finally {
      setEliminando(null);
    }
  }

  const filtrados = proveedores.filter((p) => {
    if (!busqueda.trim()) return true;
    const q = busqueda.toLowerCase();
    return (
      p.vendor_name.toLowerCase().includes(q) ||
      p.email_address?.toLowerCase().includes(q) ||
      p.contact_person_name?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1400px] mx-auto">
      {/* Header */}
      <div>
        <button
          onClick={() => navigate("/supervisor/compras")}
          className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand transition mb-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Regresar a Compras
        </button>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
              <Building2 className="w-8 h-8 text-slate-400" />
              Proveedores Temporales
            </h1>
            <p className="text-slate-500 mt-1">
              {filtrados.length} proveedor{filtrados.length === 1 ? "" : "es"}
              {filtrados.length !== proveedores.length && ` de ${proveedores.length}`}
            </p>
          </div>
          {puedeEditar && (
            <button
              onClick={() => setModalCrear(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition"
            >
              <Plus className="w-4 h-4" />
              Nuevo proveedor
            </button>
          )}
        </div>
      </div>

      {/* Búsqueda */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre, email o contacto..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
          />
        </div>
      </div>

      {/* Lista */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {cargando ? (
          <div className="p-12 text-center text-slate-400 flex items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            Cargando...
          </div>
        ) : filtrados.length === 0 ? (
          <div className="p-12 text-center">
            <Building2 className="w-16 h-16 text-slate-300 mx-auto mb-4" />
            <h2 className="text-lg font-bold text-slate-900 mb-2">
              {proveedores.length === 0
                ? "No hay proveedores temporales"
                : "Sin resultados"}
            </h2>
            <p className="text-slate-500 text-sm max-w-md mx-auto">
              {proveedores.length === 0
                ? "Crea el primer proveedor temporal con el botón de arriba."
                : "Prueba con otra búsqueda."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtrados.map((prov) => (
              <div
                key={prov.id}
                className="p-4 hover:bg-slate-50/50 transition flex items-start gap-4"
              >
                <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
                  <Building2 className="w-5 h-5 text-amber-700" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-slate-900">
                      {prov.vendor_name}
                    </h3>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold uppercase">
                      Temporal
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 mt-1 text-xs text-slate-600">
                    {prov.email_address && (
                      <span className="flex items-center gap-1">
                        <Mail className="w-3 h-3 text-slate-400" />
                        {prov.email_address}
                      </span>
                    )}
                    {prov.phone_number && (
                      <span className="flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400" />
                        {prov.phone_number}
                      </span>
                    )}
                    {prov.contact_person_name && (
                      <span className="flex items-center gap-1">
                        <User className="w-3 h-3 text-slate-400" />
                        {prov.contact_person_name}
                      </span>
                    )}
                  </div>
                  {prov.notas && (
                    <p className="text-xs text-slate-500 mt-1 italic">
                      {prov.notas}
                    </p>
                  )}
                </div>
                {puedeEditar && (
                  <div className="flex gap-1 flex-shrink-0">
                    <button
                      onClick={() => setModalEditar(prov)}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-brand transition"
                      title="Editar"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => eliminar(prov)}
                      disabled={eliminando === prov.id}
                      className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition disabled:opacity-50"
                      title="Desactivar"
                    >
                      {eliminando === prov.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modales */}
      {modalCrear && (
        <ModalCrearProveedorTemporal
          onClose={() => setModalCrear(false)}
          onCreado={() => {
            setModalCrear(false);
            cargar();
          }}
        />
      )}
      {modalEditar && (
        <ModalEditarProveedorTemporal
          proveedor={modalEditar}
          onClose={() => setModalEditar(null)}
          onGuardado={() => {
            setModalEditar(null);
            cargar();
          }}
        />
      )}
    </div>
  );
}