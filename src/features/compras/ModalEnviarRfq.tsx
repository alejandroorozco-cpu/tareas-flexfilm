import { useEffect, useState } from "react";
import {
  X,
  Send,
  Loader2,
  Eye,
  CheckCircle2,
  AlertCircle,
  Mail,
  Link as LinkIcon,
  FileText,
  Building2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { generarPdfRfq, type RfqData } from "@/lib/generarRfqPdf";
import { enviarRfqPorEmail } from "@/lib/enviarRfq";
import { useAuthStore } from "@/store/authStore";

interface RfqAEnviar {
  rfqNo: string;
  proveedorNombre: string;
  proveedorEmail: string;
  proveedorContacto?: string;
  proveedorDireccion?: string;
  items: Array<{
    req_no?: string;
    item_code: string;
    descripcion: string;
    cantidad: number;
    uom: string;
  }>;
}

interface Props {
  rfq: RfqAEnviar;
  onClose: () => void;
  onEnviado: () => void;
}

export function ModalEnviarRfq({ rfq, onClose, onEnviado }: Props) {
  const { usuario } = useAuthStore();
  const [estado, setEstado] = useState<"preview" | "enviando" | "ok" | "error">(
    "preview"
  );
  const [error, setError] = useState("");
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [linkCotizar, setLinkCotizar] = useState("");
  const [generandoPdf, setGenerandoPdf] = useState(true);

  // Generar PDF + link al abrir
  useEffect(() => {
    async function preparar() {
      try {
        // 1. Generar PDF
        const data: RfqData = {
          rfqNo: rfq.rfqNo,
          fecha: new Date().toLocaleDateString("es-MX"),
          correoComprador: usuario?.email || "",
          nombreSolicitante: usuario?.nombre || "",
          proveedorNombre: rfq.proveedorNombre,
          proveedorContacto: rfq.proveedorContacto,
          proveedorDireccion: rfq.proveedorDireccion,
          lineas: rfq.items.map((item) => ({
            itemCode: item.item_code,
            descripcion: item.descripcion,
            cantidad: item.cantidad,
            unidad: item.uom,
          })),
        };

        const prsTexto = Array.from(new Set(rfq.items.map((i: any) => i.req_no).filter(Boolean))).join(", ");
        const blob = await generarPdfRfq(data, prsTexto);
        setPdfBlob(blob);

        // 2. Generar token
        const token = generarTokenAleatorio();
        const expiraEn = new Date();
        expiraEn.setDate(expiraEn.getDate() + 7); // 7 días

        const { error: errToken } = await supabase.from("rfq_tokens").insert({
          token,
          rfq_no: rfq.rfqNo,
          proveedor_email: rfq.proveedorEmail,
          proveedor_nombre: rfq.proveedorNombre,
          expira_en: expiraEn.toISOString(),
          creado_por: usuario?.uid,
          comprador_email: usuario?.email,
          comprador_nombre: usuario?.nombre,
        });

        if (errToken) throw errToken;

        const baseUrl = window.location.origin;
        setLinkCotizar(`${baseUrl}/cotizar/${token}`);
      } catch (e: any) {
        console.error(e);
        toast.error("Error preparando envío: " + e.message);
        setError(e.message);
      } finally {
        setGenerandoPdf(false);
      }
    }
    preparar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function generarTokenAleatorio(): string {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let token = "";
    for (let i = 0; i < 32; i++) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return token;
  }

  async function enviar() {
    if (!pdfBlob) {
      toast.error("PDF aún no está listo");
      return;
    }
    if (!linkCotizar) {
      toast.error("Link aún no está listo");
      return;
    }
    if (!usuario) return;

    setEstado("enviando");
    setError("");

    try {
      // 1. Enviar email
      const resultado = await enviarRfqPorEmail({
        rfqNo: rfq.rfqNo,
        proveedorEmail: rfq.proveedorEmail,
        proveedorNombre: rfq.proveedorNombre,
        compradorNombre: usuario.nombre,
        compradorEmail: usuario.email,
        prsTexto: Array.from(new Set(rfq.items.map(i => i.req_no).filter(Boolean))).join(', '),
        
        totalItems: rfq.items.length,
        pdfBlob,
        linkCotizar,
      });

      if (!resultado.ok) {
        throw new Error(resultado.mensaje);
      }

      // 2. Actualizar estado del RFQ en Supabase
      const { error: errUpdate } = await supabase
        .from("asignaciones_rfq")
        .update({
          estado: "enviada",
          enviado_en: new Date().toISOString(),
        })
        .eq("rfq_no", rfq.rfqNo);

      if (errUpdate) {
        console.warn("Error actualizando estado:", errUpdate);
      }

      toast.success("RFQ enviado correctamente");
      setEstado("ok");

      // Cerrar después de 2 segundos
      setTimeout(() => {
        onEnviado();
      }, 2000);
    } catch (e: any) {
      console.error(e);
      setError(e.message);
      setEstado("error");
      toast.error("Error al enviar: " + e.message);
    }
  }

  function previsualizarPdf() {
    if (!pdfBlob) return;
    const url = URL.createObjectURL(pdfBlob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      onClick={estado === "enviando" ? undefined : onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-brand/10">
              <Mail className="w-5 h-5 text-brand" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {estado === "ok"
                  ? "RFQ Enviado"
                  : estado === "error"
                  ? "Error al Enviar"
                  : "Enviar RFQ por Email"}
              </h2>
              <p className="text-xs text-slate-500 font-mono">{rfq.rfqNo}</p>
            </div>
          </div>
          {estado !== "enviando" && (
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {generandoPdf && (
            <div className="text-center py-8 text-slate-500 flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-brand" />
              <p className="text-sm">Generando PDF y preparando envío...</p>
            </div>
          )}

          {!generandoPdf && estado === "ok" && (
            <div className="text-center py-8">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-10 h-10 text-green-600" />
              </div>
              <h3 className="text-xl font-bold text-green-900 mb-2">
                ¡RFQ enviado exitosamente!
              </h3>
              <p className="text-sm text-slate-600">
                El proveedor recibirá el email con el PDF adjunto y el link para cotizar.
              </p>
            </div>
          )}

          {!generandoPdf && estado === "error" && (
            <div className="text-center py-6">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-10 h-10 text-red-600" />
              </div>
              <h3 className="text-xl font-bold text-red-900 mb-2">Error al enviar</h3>
              <p className="text-sm text-slate-600 mb-4">{error}</p>
            </div>
          )}

          {!generandoPdf && (estado === "preview" || estado === "enviando") && (
            <>
              {/* Destinatario */}
              <div className="bg-slate-50 rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-slate-500" />
                  <span className="text-xs font-semibold text-slate-500 uppercase">
                    Proveedor
                  </span>
                </div>
                <p className="font-bold text-slate-900">{rfq.proveedorNombre}</p>
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <Mail className="w-3.5 h-3.5" />
                  {rfq.proveedorEmail}
                </div>
              </div>

              {/* PDF + Link */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={previsualizarPdf}
                  disabled={!pdfBlob}
                  className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:text-brand transition disabled:opacity-50"
                >
                  <Eye className="w-4 h-4" />
                  Ver PDF
                </button>
                <a
                  href={linkCotizar}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:text-brand transition"
                >
                  <LinkIcon className="w-4 h-4" />
                  Ver Link
                </a>
              </div>

              {/* Resumen */}
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-2">
                <p className="text-xs font-bold uppercase text-blue-900">
                  Resumen del envío
                </p>
                <div className="text-sm text-blue-900 space-y-1">
                  <p>
                    <strong>Items:</strong> {rfq.items.length}
                  </p>
                  <p>
                    <strong>PDF adjunto:</strong>{" "}
                    {pdfBlob ? `${Math.round(pdfBlob.size / 1024)} KB` : "Generando..."}
                  </p>
                  <p>
                    <strong>Link de cotización:</strong> válido por 7 días
                  </p>
                </div>
              </div>

              {estado === "enviando" && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center gap-2 text-sm text-amber-900">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Enviando email al proveedor...
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!generandoPdf && estado === "preview" && (
          <div className="flex items-center justify-end gap-2 p-4 border-t border-slate-200">
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition"
            >
              Cancelar
            </button>
            <button
              onClick={enviar}
              disabled={!pdfBlob || !linkCotizar}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              Enviar RFQ
            </button>
          </div>
        )}

        {estado === "error" && (
          <div className="flex items-center justify-end gap-2 p-4 border-t border-slate-200">
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition"
            >
              Cerrar
            </button>
            <button
              onClick={() => setEstado("preview")}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition"
            >
              Reintentar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}