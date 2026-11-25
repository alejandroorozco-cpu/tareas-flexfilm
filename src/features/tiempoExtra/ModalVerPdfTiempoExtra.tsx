import { useEffect, useState } from "react";
import { X, Printer, ExternalLink, Loader2 } from "lucide-react";
import { generarHtmlTiempoExtra } from "@/lib/generarPdfTiempoExtra";
import type { SolicitudTiempoExtra } from "@/lib/tiempoExtra";

interface Props {
  solicitud: SolicitudTiempoExtra | null;
  onClose: () => void;
}

export function ModalVerPdfTiempoExtra({ solicitud, onClose }: Props) {
  const [html, setHtml] = useState<string>("");
  const [blobUrl, setBlobUrl] = useState<string>("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    if (!solicitud) return;

    let cancelado = false;
    setCargando(true);
    setError("");
    setHtml("");

    generarHtmlTiempoExtra({
      nombreCompleto: solicitud.nombreCompleto,
      noEmpleado: solicitud.noEmpleado,
      departamento: solicitud.departamento,
      turno: solicitud.turno,
      puesto: solicitud.puesto,
      categoria: solicitud.categoria,
      bloques: solicitud.bloques,
    })
      .then((h) => {
        if (!cancelado) setHtml(h);
      })
      .catch((e) => {
        if (!cancelado) setError("Error al generar el PDF: " + e.message);
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [solicitud]);

  useEffect(() => {
    if (!html) {
      setBlobUrl("");
      return;
    }
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [html]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (solicitud) {
      document.addEventListener("keydown", handleKey);
      return () => document.removeEventListener("keydown", handleKey);
    }
  }, [solicitud, onClose]);

  if (!solicitud) return null;

  function abrirNuevaPestana(imprimirAuto = false) {
    if (!html) return;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (win && imprimirAuto) {
      setTimeout(() => {
        win.focus();
        win.print();
      }, 450);
    }
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[95vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              PDF · {solicitud.folio}
            </h2>
            <p className="text-xs text-slate-500">
              {solicitud.nombreCompleto} · {solicitud.noEmpleado}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-hidden bg-slate-100">
          {cargando ? (
            <div className="h-full flex items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              Generando PDF…
            </div>
          ) : error ? (
            <div className="h-full flex items-center justify-center text-red-600 p-6 text-center">
              {error}
            </div>
          ) : (
            <div className="w-full h-full overflow-auto flex justify-center bg-slate-100 p-4">
              <iframe
                title={`PDF ${solicitud.folio}`}
                src={blobUrl}
                style={{
                  width: "816px",
                  height: "1056px",
                  border: 0,
                  background: "white",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
                }}
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 p-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => abrirNuevaPestana(false)}
            disabled={!html || cargando}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:text-brand transition disabled:opacity-50"
          >
            <ExternalLink className="w-4 h-4" />
            Abrir en nueva pestaña
          </button>
          <button
            type="button"
            onClick={() => abrirNuevaPestana(true)}
            disabled={!html || cargando}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark transition disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            Imprimir
          </button>
        </div>
      </div>
    </div>
  );
}