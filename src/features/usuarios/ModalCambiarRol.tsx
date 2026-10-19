import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Shield, ShieldCheck, Users, UserCog, ShoppingBag } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { cambiarRolUsuario } from "./usuariosService";
import { cn } from "@/lib/utils";
import type { Rol, Usuario } from "@/types";

interface Props {
  usuario: Usuario | null;
  uidActual: string;
  onCerrar: () => void;
}

const ROLES: {
  value: Rol;
  label: string;
  desc: string;
  icon: typeof Shield;
  color: string;
}[] = [
  {
    value: "operador",
    label: "Operador / Montacargas",
    desc: "Ejecuta tareas de montacargas. Ve solo sus tareas y las de otros operadores.",
    icon: Users,
    color: "text-slate-700",
  },
  {
    value: "supervisor",
    label: "Supervisor",
    desc: "Ejecuta tareas de supervisores. Ve todas las tareas de supervisores.",
    icon: UserCog,
    color: "text-blue-700",
  },
  {
    value: "comprador",
    label: "Comprador",
    desc: "Acceso al módulo de Compras. Asigna proveedores, genera cotizaciones y envía RFQs.",
    icon: ShoppingBag,
    color: "text-amber-700",
  },
  {
    value: "admin",
    label: "Administrador",
    desc: "Crea y asigna tareas a cualquiera. Puede cancelar y cambiar roles.",
    icon: ShieldCheck,
    color: "text-purple-700",
  },
];

export function ModalCambiarRol({ usuario, uidActual, onCerrar }: Props) {
  const [rolSeleccionado, setRolSeleccionado] = useState<Rol | null>(
    usuario?.rol ?? null
  );
  const [enviando, setEnviando] = useState(false);

  if (!usuario) return null;

  const esMiPropioUsuario = usuario.uid === uidActual;
  const esMismoRol = rolSeleccionado === usuario.rol;
  const puedeGuardar = !esMiPropioUsuario && !esMismoRol && rolSeleccionado;

  async function handleGuardar() {
    if (!puedeGuardar || !rolSeleccionado) return;
    setEnviando(true);
    try {
      await cambiarRolUsuario(usuario!.uid, rolSeleccionado);
      toast.success(
        "Rol de " + usuario!.nombre + " cambiado a " + rolSeleccionado
      );
      onCerrar();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al cambiar rol");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      abierto={!!usuario}
      onCerrar={onCerrar}
      titulo="Cambiar rol"
      subtitulo={usuario.nombre}
      ancho="md"
    >
      <div className="p-6 space-y-4">
        {esMiPropioUsuario && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2">
            <Shield className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-800">
              No puedes cambiar tu propio rol. Pídele a otro administrador que
              lo haga si es necesario.
            </div>
          </div>
        )}

        <div className="space-y-2">
          {ROLES.map((r) => {
            const Icon = r.icon;
            const activo = rolSeleccionado === r.value;
            const esRolActual = usuario.rol === r.value;
            return (
              <button
                key={r.value}
                type="button"
                onClick={() =>
                  !esMiPropioUsuario && setRolSeleccionado(r.value)
                }
                disabled={esMiPropioUsuario}
                className={cn(
                  "w-full flex items-start gap-3 p-3 rounded-lg border-2 transition-all text-left",
                  activo
                    ? "border-brand bg-brand/5"
                    : "border-slate-200 hover:border-slate-300",
                  esMiPropioUsuario && "opacity-60 cursor-not-allowed"
                )}
              >
                <div
                  className={cn(
                    "w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-slate-100",
                    activo && "bg-brand/10"
                  )}
                >
                  <Icon
                    className={cn(
                      "w-5 h-5",
                      activo ? "text-brand" : r.color
                    )}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900">
                      {r.label}
                    </span>
                    {esRolActual && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                        Actual
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {r.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onCerrar}
            disabled={enviando}
            className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleGuardar}
            disabled={!puedeGuardar || enviando}
            className="flex-1 py-2.5 rounded-lg bg-brand text-white font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {enviando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            Guardar cambio
          </button>
        </div>
      </div>
    </Modal>
  );
}
