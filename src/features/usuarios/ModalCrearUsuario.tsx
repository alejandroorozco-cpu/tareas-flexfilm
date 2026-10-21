import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, UserPlus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { SelectConNuevo } from "@/components/SelectConNuevo";
import { crearUsuario, noEmpleadoExiste } from "./usuariosService";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { useCatalogos } from "@/hooks/useCatalogos";
import type { Categoria, Rol, Usuario } from "@/types";

const schema = z.object({
  nombre: z.string().min(3, "Minimo 3 caracteres"),
  email: z.string().email("Correo invalido"),
  password: z.string().min(6, "Minimo 6 caracteres"),
  rol: z.enum(["operador", "supervisor", "comprador", "auditor", "auditado"]),
  montacargasAsignado: z.string(),
  noEmpleado: z.string().min(1, "Obligatorio"),
  departamento: z.string().min(1, "Obligatorio"),
  turno: z.string().min(1, "Obligatorio"),
  puesto: z.string().min(1, "Obligatorio"),
  categoria: z.enum(["Sindicalizado", "No Sindicalizado"]),
});

type FormData = z.infer<typeof schema>;

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  usuarios: Record<string, Usuario>;
}

const CATEGORIAS: Categoria[] = ["Sindicalizado", "No Sindicalizado"];

export function ModalCrearUsuario({ abierto, onCerrar, usuarios }: Props) {
  const { usuario } = useAuthStore();
  const { catalogos } = useCatalogos();
  const [enviando, setEnviando] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      nombre: "",
      email: "",
      password: "",
      rol: usuario?.rol === "auditor" ? "auditado" : "operador",
      montacargasAsignado: "",
      noEmpleado: "",
      departamento: "",
      turno: "",
      puesto: "",
      categoria: "Sindicalizado",
    },
  });

  const rolSeleccionado = watch("rol");
  const deptoSeleccionado = watch("departamento");
  const turnoSeleccionado = watch("turno");
  const puestoSeleccionado = watch("puesto");
  const categoriaSeleccionada = watch("categoria");

  async function onSubmit(data: FormData) {
    if (!usuario) return;

    const yaExiste = await noEmpleadoExiste(data.noEmpleado);
    if (yaExiste) {
      toast.error("El No. Empleado " + data.noEmpleado + " ya esta en uso");
      return;
    }

    setEnviando(true);
    try {
      const coloresEnUso = Object.values(usuarios)
        .map((u) => u.colorTarjeta)
        .filter((c): c is string => !!c);

      await crearUsuario({
        nombre: data.nombre,
        email: data.email.toLowerCase().trim(),
        password: data.password,
        rol: data.rol as Rol,
        montacargasAsignado: data.montacargasAsignado.trim() || null,
        creadoPor: usuario.uid,
        coloresEnUso,
        noEmpleado: data.noEmpleado,
        departamento: data.departamento,
        turno: data.turno,
        puesto: data.puesto,
        categoria: data.categoria as Categoria,
      });

      toast.success("Usuario " + data.nombre + " creado");
      reset();
      onCerrar();
    } catch (e: any) {
      console.error(e);
      const msg =
        e?.code === "auth/email-already-in-use"
          ? "Ese correo ya esta registrado"
          : e?.code === "auth/weak-password"
          ? "La contrasena es muy debil"
          : e?.message || "Error al crear usuario";
      toast.error(msg);
    } finally {
      setEnviando(false);
    }
  }

  function handleCerrar() {
    if (enviando) return;
    reset();
    onCerrar();
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={handleCerrar}
      titulo="Crear nuevo usuario"
      subtitulo="Todos los campos son obligatorios excepto montacargas"
      ancho="lg"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
        <div>
          <h3 className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-3">
            Datos personales
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Nombre completo
              </label>
              <input
                type="text"
                placeholder="Ej. Cesar Castro"
                {...register("nombre")}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
              />
              {errors.nombre && (
                <p className="text-red-500 text-xs mt-1">
                  {errors.nombre.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                No. Empleado
              </label>
              <input
                type="text"
                placeholder="Ej. 500"
                {...register("noEmpleado")}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 font-mono"
              />
              {errors.noEmpleado && (
                <p className="text-red-500 text-xs mt-1">
                  {errors.noEmpleado.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Montacargas <span className="text-slate-400 font-normal">(opcional)</span>
              </label>
              <input
                type="text"
                placeholder="Ej. MONT-01"
                {...register("montacargasAsignado")}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 font-mono"
              />
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-3">
            Datos organizacionales
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectConNuevo
              label="Departamento"
              valor={deptoSeleccionado}
              onChange={(v) => setValue("departamento", v, { shouldValidate: true })}
              opciones={catalogos.departamentos}
              tipo="departamentos"
              placeholder="Selecciona departamento"
              error={errors.departamento?.message}
              puedeAgregar={usuario?.rol === "admin"}
            />

            <SelectConNuevo
              label="Turno"
              valor={turnoSeleccionado}
              onChange={(v) => setValue("turno", v, { shouldValidate: true })}
              opciones={catalogos.turnos}
              tipo="turnos"
              placeholder="Selecciona turno"
              error={errors.turno?.message}
              puedeAgregar={usuario?.rol === "admin"}
            />

            <SelectConNuevo
              label="Puesto"
              valor={puestoSeleccionado}
              onChange={(v) => setValue("puesto", v, { shouldValidate: true })}
              opciones={catalogos.puestos}
              tipo="puestos"
              placeholder="Selecciona puesto"
              error={errors.puesto?.message}
              puedeAgregar={usuario?.rol === "admin"}
            />

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Categoría
              </label>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIAS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() =>
                      setValue("categoria", c, { shouldValidate: true })
                    }
                    className={cn(
                      "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition-all",
                      categoriaSeleccionada === c
                        ? "border-brand bg-brand/5 text-brand"
                        : "border-slate-200 text-slate-600 hover:border-slate-300"
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
              {errors.categoria && (
                <p className="text-red-500 text-xs mt-1">
                  {errors.categoria.message}
                </p>
              )}
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-3">
            Acceso al sistema
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Correo electronico
              </label>
              <input
                type="email"
                placeholder="usuario@flexfilm.com"
                {...register("email")}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
              />
              {errors.email && (
                <p className="text-red-500 text-xs mt-1">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Contrasena temporal
              </label>
              <input
                type="text"
                placeholder="Minimo 6 caracteres"
                {...register("password")}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 font-mono"
              />
              {errors.password && (
                <p className="text-red-500 text-xs mt-1">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Rol
              </label>
              <div className="grid grid-cols-2 gap-2">
                {usuario?.rol !== "auditor" && (
                  <>
                    <button
                      type="button"
                      onClick={() => setValue("rol", "operador")}
                      className={cn(
                        "px-3 py-2.5 rounded-lg border-2 text-sm font-semibold transition-all",
                        rolSeleccionado === "operador"
                          ? "border-brand bg-brand/5 text-brand"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      Operador
                    </button>
                    <button
                      type="button"
                      onClick={() => setValue("rol", "supervisor")}
                      className={cn(
                        "px-3 py-2.5 rounded-lg border-2 text-sm font-semibold transition-all",
                        rolSeleccionado === "supervisor"
                          ? "border-brand bg-brand/5 text-brand"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      Supervisor
                    </button>
                    <button
                      type="button"
                      onClick={() => setValue("rol", "comprador")}
                      className={cn(
                        "px-3 py-2.5 rounded-lg border-2 text-sm font-semibold transition-all",
                        rolSeleccionado === "comprador"
                          ? "border-brand bg-brand/5 text-brand"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      Comprador
                    </button>
                    <button
                      type="button"
                      onClick={() => setValue("rol", "auditor")}
                      className={cn(
                        "px-3 py-2.5 rounded-lg border-2 text-sm font-semibold transition-all",
                        rolSeleccionado === "auditor"
                          ? "border-brand bg-brand/5 text-brand"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      Auditor
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setValue("rol", "auditado")}
                  className={cn(
                    "px-3 py-2.5 rounded-lg border-2 text-sm font-semibold transition-all",
                    rolSeleccionado === "auditado"
                      ? "border-brand bg-brand/5 text-brand"
                      : "border-slate-200 text-slate-600 hover:border-slate-300"
                  )}
                >
                  Auditado
                </button>
              </div>
            </div>
          </div>
        </div>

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
            disabled={enviando}
            className="flex-1 py-2.5 rounded-lg bg-brand text-white font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {enviando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            Crear usuario
          </button>
        </div>
      </form>
    </Modal>
  );
}