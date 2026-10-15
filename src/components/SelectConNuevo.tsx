import { useState } from "react";
import { toast } from "sonner";
import { Plus, X, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { agregarValorCatalogo } from "@/lib/catalogos";

interface Props {
  label: string;
  valor: string;
  onChange: (v: string) => void;
  opciones: string[];
  tipo: "departamentos" | "turnos" | "puestos" | "lineas";
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  puedeAgregar?: boolean;
}

export function SelectConNuevo({
  label,
  valor,
  onChange,
  opciones,
  tipo,
  placeholder = "Selecciona...",
  disabled,
  error,
  puedeAgregar = true,
}: Props) {
  const [modalAbierto, setModalAbierto] = useState(false);
  const [nuevoValor, setNuevoValor] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function guardarNuevo() {
    const limpio = nuevoValor.trim();
    if (limpio.length < 2) {
      toast.error("Minimo 2 caracteres");
      return;
    }
    if (opciones.includes(limpio)) {
      toast.error("Ya existe esa opcion");
      return;
    }
    setGuardando(true);
    try {
      await agregarValorCatalogo(tipo, limpio);
      onChange(limpio);
      setNuevoValor("");
      setModalAbierto(false);
      toast.success("Agregado: " + limpio);
    } catch (e) {
      console.error(e);
      toast.error("Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div>
      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
        {label}
      </label>

      <div className="flex gap-2">
        <select
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className={cn(
            "flex-1 px-3 py-2 border rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50",
            error ? "border-red-400" : "border-slate-300"
          )}
        >
          <option value="">{placeholder}</option>
          {opciones.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>

        {puedeAgregar && (
          <button
            type="button"
            onClick={() => setModalAbierto(true)}
            disabled={disabled}
            className="px-3 py-2 rounded-lg bg-brand text-white hover:bg-brand-dark transition flex items-center gap-1 text-sm font-semibold shrink-0 shadow-md"
            title={"Agregar nuevo"}
          >
            <Plus className="w-4 h-4" />
            Nuevo
          </button>
        )}
      </div>

      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}

      {modalAbierto && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => !guardando && setModalAbierto(false)}
          />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-bold text-slate-900">
                  Agregar {label.toLowerCase()}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Se guardara para futuros usuarios
                </p>
              </div>
              <button
                onClick={() => !guardando && setModalAbierto(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              autoFocus
              value={nuevoValor}
              onChange={(e) => setNuevoValor(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && guardarNuevo()}
              placeholder={"Nuevo valor de " + label.toLowerCase()}
              disabled={guardando}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
            />

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                disabled={guardando}
                className="flex-1 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarNuevo}
                disabled={guardando || nuevoValor.trim().length < 2}
                className="flex-1 py-2 rounded-lg bg-brand text-white font-semibold hover:bg-brand-dark transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                Agregar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


