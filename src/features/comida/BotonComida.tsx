import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Coffee, CheckCircle2 } from "lucide-react";
import { iniciarComida, terminarComida } from "@/lib/firestore";
import { useAuthStore } from "@/store/authStore";
import { minutosRestantes } from "@/lib/tiempo";
import { cn } from "@/lib/utils";

export function BotonComida() {
  const { usuario } = useAuthStore();
  const [, setTick] = useState(0);

  const enComida = usuario?.estatus === "comida";

  useEffect(() => {
    if (!enComida) return;
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, [enComida]);

  async function handleIniciar() {
    if (!usuario) return;
    try {
      await iniciarComida(usuario.uid);
      toast.success("Disfruta tu comida (30 min)");
    } catch (e) {
      console.error(e);
      toast.error("Error al iniciar comida");
    }
  }

  async function handleTerminar() {
    if (!usuario) return;
    try {
      await terminarComida(usuario.uid);
      toast.success("Bienvenido de vuelta");
    } catch (e) {
      console.error(e);
      toast.error("Error al finalizar comida");
    }
  }

  if (enComida && usuario?.comidaFin) {
    const restantes = minutosRestantes(usuario.comidaFin);
    return (
      <div className="flex gap-2">
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-100 text-amber-800 text-sm font-semibold">
          <Coffee className="w-4 h-4" />
          <span>{restantes} min</span>
        </div>
        <button
          onClick={handleTerminar}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold hover:bg-green-700 shadow-lg shadow-green-600/20 transition"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span className="hidden sm:inline">Volvi</span>
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={handleIniciar}
      className={cn(
        "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition border",
        "bg-white border-slate-200 text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
      )}
    >
      <Coffee className="w-4 h-4" />
      <span className="hidden sm:inline">Ir a comer</span>
      <span className="sm:hidden">Comer</span>
    </button>
  );
}
