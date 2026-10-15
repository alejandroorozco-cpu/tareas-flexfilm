import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Usuario } from "@/types";

interface Props {
  usuario: Usuario | null;
  onCerrar: () => void;
}

export function ModalEditarUsuario({ usuario, onCerrar }: Props) {
  const [enviando, setEnviando] = useState(false);
  const [nombre, setNombre] = useState(usuario?.nombre || "");
  const [montacargas, setMontacargas] = useState(usuario?.montacargasAsignado || "");

  if (!usuario) return null;

  async function guardar() {
    if (nombre.trim().length < 3) {
      toast.error("Nombre muy corto");
      return;
    }
    setEnviando(true);
    try {
      await updateDoc(doc(db, "users", usuario!.uid), {
        nombre: nombre.trim(),
        montacargasAsignado: montacargas.trim() || null,
      });
      toast.success("Usuario actualizado");
      onCerrar();
    } catch (e) {
      console.error(e);
      toast.error("Error al guardar");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      abierto={!!usuario}
      onCerrar={onCerrar}
      titulo="Editar usuario"
      subtitulo={usuario.email}
      ancho="sm"
    >
      <div className="p-6 space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Nombre completo
          </label>
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Montacargas asignado
          </label>
          <input
            type="text"
            value={montacargas}
            onChange={(e) => setMontacargas(e.target.value)}
            placeholder="Ej. MONT-01 (dejar vacio para quitar)"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 font-mono"
          />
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
            onClick={guardar}
            disabled={enviando}
            className="flex-1 py-2.5 rounded-lg bg-brand text-white font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {enviando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Guardar
          </button>
        </div>
      </div>
    </Modal>
  );
}
