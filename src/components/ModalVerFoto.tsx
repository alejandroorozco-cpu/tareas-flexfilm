import { Modal } from "@/components/ui/Modal";
import { urlOptimizada } from "@/lib/cloudinary";
import { Camera, AlertTriangle } from "lucide-react";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  url: string | null;
  titulo: string;
  subtitulo?: string;
  motivo?: string | null;
}

export function ModalVerFoto({
  abierto,
  onCerrar,
  url,
  titulo,
  subtitulo,
  motivo,
}: Props) {
  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={titulo}
      subtitulo={subtitulo}
      ancho="lg"
    >
      <div className="p-4">
        {url ? (
          <img
            src={urlOptimizada(url, 1400, 1000)}
            alt={titulo}
            className="w-full max-h-[70vh] object-contain rounded-xl bg-slate-100"
          />
        ) : (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-center">
            <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
            <div className="font-bold text-amber-800 mb-1">
              Sin foto adjunta
            </div>
            <div className="text-sm text-amber-700">
              Se registro un motivo en su lugar.
            </div>
            {motivo && (
              <div className="mt-4 bg-white rounded-lg p-3 text-sm text-slate-700 text-left border border-amber-100">
                <div className="text-xs font-bold uppercase text-slate-500 mb-1">
                  Motivo
                </div>
                {motivo}
              </div>
            )}
          </div>
        )}

        {url && (
          <div className="mt-4 flex justify-center">
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-brand text-white text-sm font-semibold hover:bg-brand-dark transition"
            >
              <Camera className="w-4 h-4" />
              Ver original en Cloudinary
            </a>
          </div>
        )}
      </div>
    </Modal>
  );
}
