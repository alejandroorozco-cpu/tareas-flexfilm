import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import jsPDF from "jspdf";
import QRCode from "qrcode";
import { X, Download, Loader2, QrCode } from "lucide-react";
import { toast } from "sonner";
import { guardarQrEquipo } from "@/lib/equiposOverrides";
import type { Equipo, TablaEquipo } from "@/lib/equipos";
import { useAuthStore } from "@/store/authStore";

interface Props {
  equipo: Equipo;
  tabla: TablaEquipo;
  onClose: () => void;
  onGuardado?: () => void;
}

export function ModalGenerarQrEquipo({ equipo, tabla, onClose, onGuardado }: Props) {
  const { usuario } = useAuthStore();
  const [generandoPdf, setGenerandoPdf] = useState(false);

  // URL del QR — al escanear, lleva a la ficha del equipo
  const urlBase = "https://monta-mejorado-flex.web.app";
  const qrUrl = `${urlBase}/equipos/${tabla}/${encodeURIComponent(equipo.tag)}`;

  async function descargarPdf() {
    if (!usuario) return;

    setGenerandoPdf(true);
    try {
      // PDF horizontal 6×4 pulgadas
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "in",
        format: [6, 4],
      });

      // QR como PNG base64
      const qrBase64 = await QRCode.toDataURL(qrUrl, {
        width: 600,
        margin: 1,
        color: { dark: "#000000", light: "#FFFFFF" },
      });

      // Logo base64
      const logoBase64 = await cargarLogoBase64();

      // Layout: 3 columnas de 2" × 4"
      const anchoHoja = 6;
      const altoHoja = 4;
      const anchoColumna = anchoHoja / 3; // 2"
      const padding = 0.15;

      for (let col = 0; col < 3; col++) {
        const xBase = col * anchoColumna;

        // Línea divisoria punteada entre columnas (solo entre 1-2 y 2-3)
        if (col > 0) {
          pdf.setDrawColor(180, 180, 180);
          pdf.setLineDashPattern([0.03, 0.03], 0);
          pdf.line(xBase, 0, xBase, altoHoja);
        }

        // Centrado horizontal de la columna
        const centroX = xBase + anchoColumna / 2;

        // 1. Logo (arriba, centrado)
        if (logoBase64) {
          const logoAncho = 1.2;
          const logoAlto = 0.5;
          pdf.addImage(
            logoBase64,
            "PNG",
            centroX - logoAncho / 2,
            padding,
            logoAncho,
            logoAlto
          );
        }

        // 2. QR (centro)
        const qrSize = 1.4;
        const qrY = padding + 0.55;
        pdf.addImage(
          qrBase64,
          "PNG",
          centroX - qrSize / 2,
          qrY,
          qrSize,
          qrSize
        );

        // 3. TAG del equipo (debajo del QR)
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(15, 23, 42);
        const tagLineas = pdf.splitTextToSize(equipo.tag, anchoColumna - 0.2);
        const tagY = qrY + qrSize + 0.15;
        pdf.text(tagLineas.slice(0, 2), centroX, tagY, { align: "center" });

        // 4. Nombre del equipo (chico, abajo)
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6);
        pdf.setTextColor(100, 116, 139);
        const nombreCorto = equipo.nombre.substring(0, 80);
        const nombreLineas = pdf.splitTextToSize(nombreCorto, anchoColumna - 0.2);
        pdf.text(
          nombreLineas.slice(0, 3),
          centroX,
          tagY + 0.28,
          { align: "center" }
        );

        // 5. Texto "Escanear" (al fondo)
        pdf.setFontSize(6);
        pdf.setTextColor(148, 163, 184);
        pdf.text("Escanear para ver ficha", centroX, altoHoja - 0.1, {
          align: "center",
        });
      }

      // Descargar
      const tagLimpio = equipo.tag.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 30);
      pdf.save(`QR_${tabla}_${tagLimpio}.pdf`);

      // Guardar en Firestore
      await guardarQrEquipo(tabla, equipo.tag, qrUrl, {
        uid: usuario.uid,
        nombre: usuario.nombre,
      });

      toast.success("QR generado con 3 etiquetas");
      onGuardado?.();
      onClose();
    } catch (e: any) {
      console.error(e);
      toast.error("Error al generar PDF: " + (e.message || "desconocido"));
    } finally {
      setGenerandoPdf(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-brand/10">
              <QrCode className="w-5 h-5 text-brand" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Generar QR
              </h2>
              <p className="text-xs text-slate-500 font-mono truncate max-w-md">
                {equipo.tag}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-600">
            Al escanear el QR, se abrirá la ficha del equipo:
          </p>
          <p className="text-xs font-mono text-slate-500 bg-slate-50 rounded-lg p-3 break-all">
            {qrUrl}
          </p>

          {/* Vista previa de la etiqueta */}
          <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 bg-slate-50">
            <div className="flex items-center gap-6 justify-center">
              <QRCodeSVG value={qrUrl} size={160} level="M" />
              <div className="flex flex-col gap-3">
                <img
                  src="/logo-flex.png"
                  alt="Flex"
                  className="h-16 w-auto"
                />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    TAG del equipo
                  </p>
                  <p className="text-sm font-mono font-bold text-slate-900 break-all max-w-[200px]">
                    {equipo.tag}
                  </p>
                </div>
                <p className="text-xs text-slate-500">
                  Escanear para ver ficha
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 p-4 border-t border-slate-200">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition"
          >
            Cancelar
          </button>
          <button
            onClick={descargarPdf}
            disabled={generandoPdf}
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