import { X } from "lucide-react";
import { useEffect } from "react";
import { cn } from "@/lib/utils";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  subtitulo?: string;
  children: React.ReactNode;
  ancho?: "sm" | "md" | "lg";
}

const anchos = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl" };

export function Modal({ abierto, onCerrar, titulo, subtitulo, children, ancho = "md" }: Props) {
  useEffect(() => {
    if (!abierto) return;
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("keydown", onEsc);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onEsc);
      document.body.style.overflow = "";
    };
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
        onClick={onCerrar}
      />
      <div
        className={cn(
          "relative w-full bg-white rounded-2xl shadow-2xl animate-fade-in max-h-[90vh] flex flex-col",
          anchos[ancho]
        )}
      >
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{titulo}</h2>
            {subtitulo && (
              <p className="text-sm text-slate-500 mt-0.5">{subtitulo}</p>
            )}
          </div>
          <button
            onClick={onCerrar}
            className="p-1.5 hover:bg-slate-100 rounded-lg transition text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}