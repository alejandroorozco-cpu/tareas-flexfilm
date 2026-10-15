import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Plus, Users, UserCog } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { crearTarea } from "@/lib/firestore";
import { ModalFotoReferencia } from "./ModalFotoReferencia";
import type { Usuario, TipoTarea } from "@/types";
import { cn } from "@/lib/utils";
import { textoLegibleSobre } from "@/lib/colores";
import { useAuthStore } from "@/store/authStore";

const schema = z.object({
  titulo: z.string().min(3, "Minimo 3 caracteres"),
  descripcion: z.string(),
  asignadoA: z.string().min(1, "Selecciona un usuario"),
});

type FormData = z.infer<typeof schema>;

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  usuarios: Record<string, Usuario>;
  tareasActivas: { asignadoA: string }[];
}

export function ModalCrearTarea({
  abierto,
  onCerrar,
  usuarios,
  tareasActivas,
}: Props) {
  const { usuario } = useAuthStore();
  const esAdmin = usuario?.rol === "admin";
  const [enviando, setEnviando] = useState(false);
  const [fotosReferencia, setFotosReferencia] = useState<string[]>([]);
  const [tipoSeleccionado, setTipoSeleccionado] = useState<TipoTarea>(
    "montacargas"
  );

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { titulo: "", descripcion: "", asignadoA: "" },
  });

  const operadorSeleccionado = watch("asignadoA");

  // ============================================================
  // Logica de filtrado:
  //  - Admin: puede elegir entre Operador o Supervisor
  //  - Supervisor: SOLO operadores (los supervisores se autoasignan)
  // ============================================================
  const usuariosFiltrados = Object.values(usuarios).filter((u) => {
    if (esAdmin && tipoSeleccionado === "supervisor") {
      // Admin: supervisores + admins
      return (
        (u.rol === "supervisor" || u.rol === "admin") &&
        u.estatus === "activo"
      );
    }
    // Admin con tipo montacargas + Supervisor: solo operadores
    return (
      u.rol === "operador" &&
      u.estatus === "activo" &&
      u.montacargasAsignado
    );
  });

  function contarTareasDe(uid: string): number {
    return tareasActivas.filter((t) => t.asignadoA === uid).length;
  }

  async function onSubmit(data: FormData) {
    if (!usuario) return;
    const asignado = usuarios[data.asignadoA];
    if (!asignado) {
      toast.error("Usuario no encontrado");
      return;
    }

    // Determinar tipo real (admin puede elegir; supervisor siempre es montacargas)
    const tipoReal: TipoTarea = esAdmin ? tipoSeleccionado : "montacargas";

    const montacargas =
      tipoReal === "supervisor"
        ? "SUPERVISOR"
        : asignado.montacargasAsignado || "";

    if (tipoReal === "montacargas" && !montacargas) {
      toast.error("El operador no tiene montacargas asignado");
      return;
    }

    setEnviando(true);
    try {
      const numero = await crearTarea({
        titulo: data.titulo,
        descripcion: data.descripcion || "",
        tipo: tipoReal,
        asignadoA: data.asignadoA,
        asignadoPor: usuario.uid,
        montacargas,
        colorTarjeta: asignado.colorTarjeta,
        autoasignada: false,
        fotosReferencia,
      });
      toast.success("Tarea " + numero + " creada");
      reset();
      setFotosReferencia([]);
      onCerrar();
    } catch (e) {
      console.error(e);
      toast.error("Error al crear la tarea");
    } finally {
      setEnviando(false);
    }
  }

  function handleCerrar() {
    if (enviando) return;
    reset();
    setFotosReferencia([]);
    onCerrar();
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={handleCerrar}
      titulo="Nueva tarea"
      subtitulo={
        esAdmin
          ? "Asigna una actividad a un operador o supervisor"
          : "Asigna una actividad a un operador"
      }
      ancho="lg"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
        {/* Selector de tipo - SOLO VISIBLE PARA ADMIN */}
        {esAdmin && (
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Asignar a
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setTipoSeleccionado("montacargas");
                  setValue("asignadoA", "");
                }}
                className={cn(
                  "flex items-center justify-center gap-2 px-3 py-3 rounded-lg border-2 text-sm font-semibold transition-all",
                  tipoSeleccionado === "montacargas"
                    ? "border-brand bg-brand/5 text-brand"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                )}
              >
                <Users className="w-4 h-4" />
                Operador / Montacargas
              </button>
              <button
                type="button"
                onClick={() => {
                  setTipoSeleccionado("supervisor");
                  setValue("asignadoA", "");
                }}
                className={cn(
                  "flex items-center justify-center gap-2 px-3 py-3 rounded-lg border-2 text-sm font-semibold transition-all",
                  tipoSeleccionado === "supervisor"
                    ? "border-brand bg-brand/5 text-brand"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                )}
              >
                <UserCog className="w-4 h-4" />
                Supervisor / Admin
              </button>
            </div>
          </div>
        )}

        {/* Titulo */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Titulo de la tarea
          </label>
          <input
            type="text"
            placeholder="Ej. Recoger tarimas del pasillo 3"
            {...register("titulo")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
          />
          {errors.titulo && (
            <p className="text-red-500 text-xs mt-1">{errors.titulo.message}</p>
          )}
        </div>

        {/* Descripcion */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Descripcion{" "}
            <span className="text-slate-400 font-normal">(opcional)</span>
          </label>
          <textarea
            rows={3}
            placeholder="Detalles adicionales..."
            {...register("descripcion")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 resize-none"
          />
        </div>

        {/* Lista de usuarios */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            {esAdmin && tipoSeleccionado === "supervisor"
              ? "Asignar a supervisor o admin"
              : "Asignar a operador"}
          </label>
          {usuariosFiltrados.length === 0 ? (
            <div className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
              {esAdmin && tipoSeleccionado === "supervisor"
                ? "Aun no hay supervisores o admins activos."
                : "Aun no hay operadores activos con montacargas asignado."}
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {usuariosFiltrados.map((u) => {
                const seleccionado = operadorSeleccionado === u.uid;
                const carga = contarTareasDe(u.uid);
                const color = u.colorTarjeta;
                return (
                  <button
                    type="button"
                    key={u.uid}
                    onClick={() => setValue("asignadoA", u.uid)}
                    className={cn(
                      "w-full flex items-center gap-3 p-2.5 rounded-lg border-2 transition-all text-left",
                      seleccionado
                        ? "border-brand bg-brand/5"
                        : "border-slate-200 hover:border-slate-300"
                    )}
                  >
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0"
                      style={{
                        backgroundColor: color,
                        color: textoLegibleSobre(color),
                      }}
                    >
                      {u.nombre
                        .split(" ")
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm text-slate-900 truncate">
                        {u.nombre}
                      </div>
                      <div className="text-xs text-slate-500">
                        {u.rol === "operador"
                          ? u.montacargasAsignado || "Sin monta"
                          : u.rol === "admin"
                          ? "Admin"
                          : "Supervisor"}
                      </div>
                    </div>
                    <div
                      className={cn(
                        "text-xs font-bold px-2 py-1 rounded-full",
                        carga === 0
                          ? "bg-green-100 text-green-700"
                          : carga <= 2
                          ? "bg-amber-100 text-amber-700"
                          : "bg-red-100 text-red-700"
                      )}
                    >
                      {carga} {carga === 1 ? "tarea" : "tareas"}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {errors.asignadoA && (
            <p className="text-red-500 text-xs mt-1">
              {errors.asignadoA.message}
            </p>
          )}
        </div>

        {/* Fotos de referencia */}
        <ModalFotoReferencia
          fotos={fotosReferencia}
          onChange={setFotosReferencia}
        />

        {/* Botones */}
        <div className="flex gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleCerrar}
            disabled={enviando}
            className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={enviando || usuariosFiltrados.length === 0}
            className="flex-1 py-2.5 rounded-lg bg-brand text-white font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {enviando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Crear tarea
          </button>
        </div>
      </form>
    </Modal>
  );
}
