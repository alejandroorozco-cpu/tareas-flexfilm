import { useState } from "react";
import { useUsuarios } from "@/hooks/useUsuarios";
import { useAuthStore } from "@/store/authStore";
import { ModalCrearUsuario } from "./ModalCrearUsuario";
import { ModalEditarUsuario } from "./ModalEditarUsuario";
import { ModalCambiarRol } from "./ModalCambiarRol";
import { toast } from "sonner";
import {
  Loader2,
  UserPlus,
  MoreVertical,
  KeyRound,
  Power,
  Truck,
  Mail,
  ShieldCheck,
  Pencil,
} from "lucide-react";
import {
  enviarResetPassword,
  cambiarEstatusUsuario,
  actualizarMontacargas,
} from "./usuariosService";
import { cn } from "@/lib/utils";
import type { Usuario } from "@/types";

export function PaginaUsuarios() {
  const { usuarios, cargando } = useUsuarios();
  const { usuario } = useAuthStore();
  const [modalAbierto, setModalAbierto] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState<Usuario | null>(null);
  const [usuarioCambiarRol, setUsuarioCambiarRol] = useState<Usuario | null>(null);
  const [menuAbierto, setMenuAbierto] = useState<string | null>(null);
  const esAdminActual = usuario?.rol === "admin";
  const [editandoMonta, setEditandoMonta] = useState<string | null>(null);
  const [nuevoMonta, setNuevoMonta] = useState("");

  // Estados de los filtros
  const [busqueda, setBusqueda] = useState("");
  const [filtroRol, setFiltroRol] = useState<string>("");
  const [filtroEstatus, setFiltroEstatus] = useState<string>("");

  if (cargando) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  // Lógica de filtrado
  const lista = Object.values(usuarios)
    .filter((u) => {
      const coincideTexto = 
        u.nombre.toLowerCase().includes(busqueda.toLowerCase()) || 
        u.email.toLowerCase().includes(busqueda.toLowerCase());
      const coincideRol = filtroRol === "" || u.rol === filtroRol;
      const coincideEstatus = filtroEstatus === "" || u.estatus === filtroEstatus;
      
      return coincideTexto && coincideRol && coincideEstatus;
    })
    .sort((a, b) => {
      const orden: Record<string, number> = { admin: 0, supervisor: 1, comprador: 2, operador: 3, auditado: 4 };
      if (orden[a.rol] !== orden[b.rol]) return orden[a.rol] - orden[b.rol];
      return a.nombre.localeCompare(b.nombre);
    });

  async function handleReset(user: Usuario) {
    setMenuAbierto(null);
    try {
      await enviarResetPassword(user.email);
      toast.success("Email de reset enviado a " + user.email);
    } catch (e) {
      console.error(e);
      toast.error("Error al enviar email de reset");
    }
  }

  async function handleToggleEstatus(user: Usuario) {
    setMenuAbierto(null);
    const nuevo = user.estatus === "inactivo" ? "activo" : "inactivo";
    try {
      await cambiarEstatusUsuario(user.uid, nuevo);
      toast.success(
        nuevo === "activo"
          ? user.nombre + " activado"
          : user.nombre + " desactivado"
      );
    } catch (e) {
      console.error(e);
      toast.error("Error al cambiar estatus");
    }
  }

  async function handleGuardarMonta(uid: string) {
    try {
      await actualizarMontacargas(uid, nuevoMonta.trim() || null);
      toast.success("Montacargas actualizado");
      setEditandoMonta(null);
      setNuevoMonta("");
    } catch (e) {
      console.error(e);
      toast.error("Error al actualizar montacargas");
    }
  }

  return (
    <>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
              Usuarios
            </h1>
            <p className="text-slate-500 mt-1">
              {lista.length} usuario{lista.length !== 1 ? "s" : ""} registrado
              {lista.length !== 1 ? "s" : ""}
            </p>
          </div>
          <button
            onClick={() => setModalAbierto(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition"
          >
            <UserPlus className="w-4 h-4" />
            Crear usuario
          </button>
        </div>

        {/* BARRA DE FILTROS */}
        <div className="flex flex-col sm:flex-row gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
          <input
            type="text"
            placeholder="Buscar por nombre o correo..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
          />
          <select
            value={filtroRol}
            onChange={(e) => setFiltroRol(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/30"
          >
            <option value="">Todos los roles</option>
            <option value="admin">Admin</option>
            <option value="supervisor">Supervisor</option>
            <option value="comprador">Comprador</option>
            <option value="operador">Operador</option>
            <option value="auditado">Auditado</option>
          </select>
          <select
            value={filtroEstatus}
            onChange={(e) => setFiltroEstatus(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/30"
          >
            <option value="">Todos los estatus</option>
            <option value="activo">Activo</option>
            <option value="inactivo">Inactivo</option>
            <option value="comida">En comida</option>
            <option value="no_volvio">No volvió</option>
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {lista.map((u) => {
            const iniciales = u.nombre
              .split(" ")
              .map((n) => n[0])
              .slice(0, 2)
              .join("")
              .toUpperCase();

            const rolBadge: Record<string, string> = {
              admin: "bg-purple-100 text-purple-700",
              supervisor: "bg-blue-100 text-blue-700",
              comprador: "bg-amber-100 text-amber-700",
              operador: "bg-slate-100 text-slate-700",
              auditado: "bg-orange-100 text-orange-700",
            };

            const estatusBadge: Record<string, string> = {
              activo: "bg-green-100 text-green-700",
              comida: "bg-amber-100 text-amber-700",
              inactivo: "bg-red-100 text-red-700",
              no_volvio: "bg-red-200 text-red-800",
            };

            return (
              <div
                key={u.uid}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card hover:shadow-card-hover transition-shadow relative"
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-12 h-12 rounded-full flex items-center justify-center font-bold text-white shrink-0"
                    style={{ backgroundColor: u.colorTarjeta || "#64748b" }}
                  >
                    {iniciales}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 truncate">
                      {u.nombre}
                    </div>
                    <div className="text-xs text-slate-500 truncate flex items-center gap-1">
                      <Mail className="w-3 h-3 shrink-0" />
                      {u.email}
                    </div>
                    <div className="flex gap-1.5 mt-2">
                      <span
                        className={cn(
                          "text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full",
                          rolBadge[u.rol] || "bg-slate-100"
                        )}
                      >
                        {u.rol}
                      </span>
                      <span
                        className={cn(
                          "text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full",
                          estatusBadge[u.estatus] || "bg-slate-100"
                        )}
                      >
                        {u.estatus}
                      </span>
                    </div>
                  </div>
                  <div className="relative">
                    <button
                      onClick={() =>
                        setMenuAbierto(menuAbierto === u.uid ? null : u.uid)
                      }
                      className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                    {menuAbierto === u.uid && (
                      <>
                        <div
                          className="fixed inset-0 z-10"
                          onClick={() => setMenuAbierto(null)}
                        />
                        <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-20">
                          <button
                            onClick={() => {
                              setMenuAbierto(null);
                              setUsuarioEditando(u);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="w-4 h-4" />
                            Editar
                          </button>
                          {esAdminActual && (
                            <button
                              onClick={() => {
                                setMenuAbierto(null);
                                setUsuarioCambiarRol(u);
                              }}
                              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                            >
                              <ShieldCheck className="w-4 h-4" />
                              Cambiar rol
                            </button>
                          )}
                          <button
                            onClick={() => handleReset(u)}
                            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                          >
                            <KeyRound className="w-4 h-4" />
                            Reset password
                          </button>
                          <button
                            onClick={() => handleToggleEstatus(u)}
                            className={cn(
                              "w-full flex items-center gap-2 px-3 py-2 text-sm",
                              u.estatus === "inactivo"
                                ? "text-green-700 hover:bg-green-50"
                                : "text-red-700 hover:bg-red-50"
                            )}
                          >
                            <Power className="w-4 h-4" />
                            {u.estatus === "inactivo" ? "Activar" : "Desactivar"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-slate-400 shrink-0" />
                  {editandoMonta === u.uid ? (
                    <div className="flex gap-1 flex-1">
                      <input
                        type="text"
                        value={nuevoMonta}
                        onChange={(e) => setNuevoMonta(e.target.value)}
                        placeholder="MONT-01"
                        autoFocus
                        className="flex-1 px-2 py-1 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-brand/30 font-mono"
                      />
                      <button
                        onClick={() => handleGuardarMonta(u.uid)}
                        className="px-2 py-1 text-xs font-semibold bg-brand text-white rounded"
                      >
                        OK
                      </button>
                      <button
                        onClick={() => {
                          setEditandoMonta(null);
                          setNuevoMonta("");
                        }}
                        className="px-2 py-1 text-xs font-semibold text-slate-500"
                      >
                        X
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setEditandoMonta(u.uid);
                        setNuevoMonta(u.montacargasAsignado || "");
                      }}
                      className="text-sm text-slate-600 hover:text-brand font-mono"
                    >
                      {u.montacargasAsignado || "Sin montacargas"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ModalCrearUsuario
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        usuarios={usuarios}
      />
      <ModalEditarUsuario
        usuario={usuarioEditando}
        onCerrar={() => setUsuarioEditando(null)}
      />
      <ModalCambiarRol
        usuario={usuarioCambiarRol}
        uidActual={usuario?.uid ?? ""}
        onCerrar={() => setUsuarioCambiarRol(null)}
      />
    </>
  );
}