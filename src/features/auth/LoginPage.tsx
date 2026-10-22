// ============================================================
// Pagina de Login - Version colorida
// ============================================================
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Mail, Lock, Eye, EyeOff } from "lucide-react";
import { login, enviarResetPassword } from "./authService";
import { useAuthStore } from "@/store/authStore";

const schema = z.object({
  email: z.string().email("Correo invalido"),
  password: z.string().min(6, "Minimo 6 caracteres"),
});

type FormData = z.infer<typeof schema>;

export function LoginPage() {
  const navigate = useNavigate();
  const { usuario, cargando } = useAuthStore();
  const [enviando, setEnviando] = useState(false);
  const [verPassword, setVerPassword] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

    useEffect(() => {
    if (usuario && !cargando) {
      let destino = "/supervisor";
      if (usuario.rol === "operador") destino = "/operador";
      else if (usuario.rol === "comprador") destino = "/supervisor/compras";
      else if (usuario.rol === "auditor" || usuario.rol === "auditado") destino = "/supervisor/auditoria";
      navigate(destino, { replace: true });
    }
  }, [usuario, cargando, navigate]);

  async function onSubmit(data: FormData) {
    setEnviando(true);
    try {
      await login(data.email, data.password);
      toast.success("Bienvenido");
    } catch (e: any) {
      console.error(e);
      const msg =
        e?.code === "auth/invalid-credential"
          ? "Correo o contrasena incorrectos"
          : e?.code === "auth/too-many-requests"
          ? "Demasiados intentos, espera un momento"
          : "Error al iniciar sesion";
      toast.error(msg);
    } finally {
      setEnviando(false);
    }
  }

  async function onReset() {
    const email = getValues("email");
    if (!email) {
      toast.error("Escribe tu correo primero");
      return;
    }
    try {
      await enviarResetPassword(email);
      toast.success("Te enviamos un correo para restablecer tu contrasena");
    } catch {
      toast.error("No se pudo enviar el correo");
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 relative overflow-hidden bg-gradient-to-br from-blue-600 via-indigo-700 to-violet-800">
      {/* Circulos decorativos de fondo */}
      <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-white/10 blur-3xl" />
      <div className="absolute bottom-[-15%] right-[-10%] w-[600px] h-[600px] rounded-full bg-violet-400/20 blur-3xl" />
      <div className="absolute top-[30%] right-[15%] w-[300px] h-[300px] rounded-full bg-cyan-400/10 blur-3xl" />

      <div className="relative w-full max-w-md">
        {/* Card principal */}
        <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl p-8 sm:p-10 animate-fade-in">
          {/* Logo */}
          <div className="flex flex-col items-center mb-8">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500 to-violet-600 rounded-2xl blur-lg opacity-40" />
              <div className="relative w-20 h-20 rounded-2xl bg-white flex items-center justify-center shadow-lg p-2">
                <img
                  src="/logo-flex.png"
                  alt="Flex Film"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
            <h1 className="mt-5 text-3xl font-bold bg-gradient-to-r from-blue-600 to-violet-700 bg-clip-text text-transparent">
              Montacargas
            </h1>
            <p className="text-slate-500 text-sm mt-1 font-medium">
              Flex Film · Gestion de tareas
            </p>
          </div>

          {/* Formulario */}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            {/* Email */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Correo electronico
              </label>
              <div className="relative group">
                <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 group-focus-within:text-blue-500 transition-colors" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="usuario@flexfilm.com"
                  {...register("email")}
                  className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 focus:bg-white transition text-slate-900"
                />
              </div>
              {errors.email && (
                <p className="text-red-500 text-xs mt-1.5">
                  {errors.email.message}
                </p>
              )}
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Contrasena
              </label>
              <div className="relative group">
                <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 group-focus-within:text-blue-500 transition-colors" />
                <input
                  type={verPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="********"
                  {...register("password")}
                  className="w-full pl-11 pr-11 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 focus:bg-white transition text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setVerPassword(!verPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition"
                >
                  {verPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="text-red-500 text-xs mt-1.5">
                  {errors.password.message}
                </p>
              )}
            </div>

            {/* Boton login */}
            <button
              type="submit"
              disabled={enviando}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-700 text-white font-bold shadow-lg shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {enviando ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Iniciando...
                </>
              ) : (
                "Iniciar sesion"
              )}
            </button>

            {/* Reset */}
            <button
              type="button"
              onClick={onReset}
              className="w-full text-sm text-slate-500 hover:text-blue-600 font-medium transition text-center"
            >
              Olvidaste tu contrasena?
            </button>
          </form>
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-white/70 mt-6">
          © {new Date().getFullYear()} Flex Film · Sistema interno
        </p>
      </div>
    </div>
  );
}

