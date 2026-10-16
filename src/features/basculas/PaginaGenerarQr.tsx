import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import jsPDF from "jspdf";
import QRCode from "qrcode";
import { Printer, Plus, Loader2, ArrowLeft, Download } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { generarYReservarIds } from "@/lib/basculas";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";

const OPCIONES_CANTIDAD = [5, 10, 20, 30, 50];

export function PaginaGenerarQr() {
  const navigate = useNavigate();
  const { usuario } = useAuthStore();

  const [cantidad, setCantidad] = useState(10);
  const [ids, setIds] = useState<string[]>([]);
  const [generando, setGenerando] = useState(false);
  const [generandoPdf, setGenerandoPdf] = useState(false);

  const urlBase = window.location.origin;
  const volverUrl =
    usuario?.rol === "operador"
      ? "/operador/basculas"
      : "/supervisor/basculas";

  async function generar() {
    if (!usuario) return;
    setGenerando(true);
    setIds([]);
    try {
      const nuevos = await generarYReservarIds(cantidad, {
        uid: usuario.uid,
        nombre: usuario.nombre,
      });
      setIds(nuevos);
      toast.success(`${nuevos.length} QRs reservados (${nuevos[0]} a ${nuevos[nuevos.length - 1]})`);
    } catch (e: any) {
      console.error(e);
      toast.error("Error: " + (e.message || "desconocido"));
    } finally {
      setGenerando(false);
    }
  }

  async function descargarPdf() {
    if (ids.length === 0) {
      toast.error("Genera primero los QR");
      return;
    }

    setGenerandoPdf(true);
    try {
      // PDF horizontal 6×4 pulgadas
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "in",
        format: [6, 4],
      });

      // Logo base64
      const logoBase64 = await cargarLogoBase64();

      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const url = `${urlBase}/basculas/scan/${id}`;

        // QR como PNG base64
        const qrBase64 = await QRCode.toDataURL(url, {
          width: 800,
          margin: 1,
          color: { dark: "#000000", light: "#FFFFFF" },
        });

        if (i > 0) pdf.addPage([6, 4], "landscape");

        // Layout: QR a la izquierda, logo + ID a la derecha
        const qrSize = 3;
        const qrX = 0.5;
        const qrY = 0.5;

        pdf.addImage(qrBase64, "PNG", qrX, qrY, qrSize, qrSize);

        if (logoBase64) {
          const logoX = qrX + qrSize + 0.3;
          const logoY = qrY + 0.3;
          pdf.addImage(logoBase64, "PNG", logoX, logoY, 1.5, 0.75);
        }

        pdf.setFont("courier", "bold");
        pdf.setFontSize(20);
        pdf.setTextColor(15, 23, 42);
        pdf.text(id, qrX + qrSize + 0.3, qrY + 1.7);

        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        pdf.setTextColor(100, 116, 139);
        pdf.text("Escanear para calibrar", qrX + qrSize + 0.3, qrY + 2.1);
      }

      const fecha = new Date().toISOString().split("T")[0];
      pdf.save(`QRs_Basculas_${fecha}_${ids.length}.pdf`);

      toast.success("PDF descargado");
    } catch (e: any) {
      console.error(e);
      toast.error("Error al generar PDF: " + (e.message || "desconocido"));
    } finally {
      setGenerandoPdf(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <button
            onClick={() => navigate(volverUrl)}
            className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand transition mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Regresar
          </button>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Printer className="w-8 h-8 text-slate-400" />
            Generar QRs
          </h1>
          <p className="text-slate-500 mt-1">
            Descarga un PDF con etiquetas 6×4 para pegar en las básculas
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={generar}
            disabled={generando}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:text-brand transition disabled:opacity-50"
          >
            {generando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Generar {cantidad}
          </button>
          <button
            onClick={descargarPdf}
            disabled={ids.length === 0 || generandoPdf}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
          >
            {generandoPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Descargar PDF
          </button>
        </div>
      </div>

      {/* Selector cantidad */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <label className="block text-xs font-semibold text-slate-500 mb-3 uppercase tracking-wide">
          ¿Cuántos QR generar?
        </label>
        <div className="flex flex-wrap gap-2">
          {OPCIONES_CANTIDAD.map((n) => (
            <button
              key={n}
              onClick={() => setCantidad(n)}
              className={cn(
                "px-4 py-2 rounded-lg border-2 text-sm font-semibold transition",
                cantidad === n
                  ? "border-brand bg-brand/5 text-brand"
                  : "border-slate-200 text-slate-600 hover:border-slate-300"
              )}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400 mt-3">
          Los IDs se generan secuencialmente (BAS-01, BAS-02, ...) y se reservan
          al instante. Cada uno es único y no se reutiliza.
        </p>
      </div>

      {/* Preview */}
      {ids.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
              Vista previa ({ids.length} etiquetas)
            </h2>
            <p className="text-xs text-slate-400">
              Rango: {ids[0]} → {ids[ids.length - 1]}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ids.map((id) => (
              <div
                key={id}
                className="border-2 border-dashed border-slate-300 rounded-lg p-4 flex items-center gap-4 bg-white"
              >
                <QRCodeSVG
                  value={`${urlBase}/basculas/scan/${id}`}
                  size={120}
                  level="M"
                />
                <div className="flex-1">
                  <img
                    src="/logo-flex.png"
                    alt="Flex"
                    className="h-12 mb-2"
                  />
                  <p className="text-sm font-mono font-bold text-slate-900">
                    {id}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Escanear para calibrar
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------
async function cargarLogoBase64(): Promise<string | null> {
  try {
    const res = await fetch("/logo-flex.png");
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}