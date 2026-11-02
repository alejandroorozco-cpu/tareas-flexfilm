import { useState } from "react";
import {
  X,
  CheckCircle2,
  Loader2,
  Upload,
  FileText,
  AlertCircle,
  Building2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { subirDocumento } from "@/lib/cloudinaryDoc";
import { useAuthStore } from "@/store/authStore";
import { enviarPoPorEmail, descargarPdfComoBlob } from "@/lib/enviarPo";

interface CotizacionItem {
  id: number;
  pr_item_id: number;
  precio_unitario: number;
  dias_entrega: number | null;
  moneda: string;
  notas: string | null;
  cotizacion_pdf_url: string | null;
}

interface ItemRfq {
  pr_item_id: number;
  item_code: string;
  descripcion: string;
  cantidad: number;
  uom: string;
  req_no?: string;
}

interface Props {
  rfqNo: string;
  proveedorNombre: string;
  proveedorEmail: string;
  total: number;
  moneda: string;
  items: ItemRfq[];
  cotizaciones: Record<number, CotizacionItem>;
  onClose: () => void;
  onAceptado: () => void;
}

export function ModalAceptarCotizacion({
  rfqNo,
  proveedorNombre,
  proveedorEmail,
  total,
  moneda,
  items,
  cotizaciones,
  onClose,
  onAceptado,
}: Props) {
  const { usuario } = useAuthStore();
  const [pdfPo, setPdfPo] = useState<string | null>(null);
  const [poNumero, setPoNumero] = useState("");
  const [descripcionServicio, setDescripcionServicio] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);

  async function subirPdf(file: File) {
    if (!file.type.includes("pdf") && !file.type.startsWith("image/")) {
      toast.error("Solo se permiten PDF o imagenes");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Archivo muy grande (maximo 20 MB)");
      return;
    }

    setSubiendo(true);
    try {
      const resultado = await subirDocumento(file, "compras/po");
      setPdfPo(resultado.url);
      toast.success("PDF de PO subido");
    } catch (e: any) {
      console.error(e);
      toast.error("Error al subir: " + e.message);
    } finally {
      setSubiendo(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) subirPdf(file);
    e.target.value = "";
  }

  async function aceptar() {
    if (!usuario) return;

    if (!pdfPo) {
      toast.error("Debes subir el PDF de la Orden de Compra");
      return;
    }
    if (!poNumero.trim()) {
      toast.error("Falta el numero de PO");
      return;
    }

    setGuardando(true);
    try {
      // 1. Marcar esta cotizacion como seleccionada
      const { error: errSel } = await supabase
        .from("cotizaciones_proveedor")
        .update({ seleccionada: true })
        .eq("rfq_no", rfqNo)
        .eq("proveedor_email", proveedorEmail);

      if (errSel) throw errSel;

      // 2. Marcar las demas como descartadas
      await supabase
        .from("cotizaciones_proveedor")
        .update({ seleccionada: false })
        .eq("rfq_no", rfqNo)
        .neq("proveedor_email", proveedorEmail);

      // 3. Guardar PDF de PO en asignaciones_rfq
      const { error: errPo } = await supabase
        .from("asignaciones_rfq")
        .update({
          estado: "po_generada",
          po_pdf_url: pdfPo,
          po_enviada_en: new Date().toISOString(),
        })
        .eq("rfq_no", rfqNo);

      if (errPo) throw errPo;

      // 4. Actualizar pr_items con el ganador
      const updates = items
        .filter((item) => cotizaciones[item.pr_item_id])
        .map((item) => {
          const cot = cotizaciones[item.pr_item_id];
          return {
            id: item.pr_item_id,
            precio_unitario: cot.precio_unitario,
            moneda: cot.moneda,
          };
        });

      for (const upd of updates) {
        await supabase
          .from("pr_items")
          .update({
            precio_unitario: upd.precio_unitario,
            moneda: upd.moneda,
            estatus: "cotizado",
          })
          .eq("id", upd.id);
      }

      // 5. Descargar PDFs
      toast.loading("Enviando PO al proveedor...", { id: "enviando-po" });

      const poBlob = await descargarPdfComoBlob(pdfPo);
      if (!poBlob) {
        toast.dismiss("enviando-po");
        throw new Error("No se pudo descargar el PDF de PO");
      }

      const { data: cotData } = await supabase
        .from("cotizaciones_proveedor")
        .select("cotizacion_pdf_url")
        .eq("rfq_no", rfqNo)
        .eq("proveedor_email", proveedorEmail)
        .limit(1)
        .single();

      let cotizacionBlob: Blob | null = null;
      if (cotData?.cotizacion_pdf_url) {
        cotizacionBlob = await descargarPdfComoBlob(cotData.cotizacion_pdf_url);
      }

      // 6. Enviar email
      const resultado = await enviarPoPorEmail({
        poNumero: poNumero.trim(),
        rfqNo,
        proveedorEmail,
        proveedorNombre,
        descripcionServicio: descripcionServicio.trim(),
        poPdfBlob: poBlob,
        cotizacionPdfBlob: cotizacionBlob,
      });

      toast.dismiss("enviando-po");

      if (!resultado.ok) {
        throw new Error("Error enviando email: " + resultado.mensaje);
      }

      // 7. Marcar email enviado
      await supabase
        .from("asignaciones_rfq")
        .update({ email_po_enviado: true })
        .eq("rfq_no", rfqNo);

      toast.success("Cotizacion aceptada y PO enviada al proveedor");
      onAceptado();
      onClose();
    } catch (e: any) {
      console.error(e);
      toast.error("Error al aceptar: " + e.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-green-100">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Aceptar cotizacion
              </h2>
              <p className="text-xs text-slate-500 font-mono">{rfqNo}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Proveedor ganador */}
          <div className="bg-green-50 border-2 border-green-500 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-green-700" />
              <span className="text-xs font-bold uppercase text-green-800">
                Proveedor ganador
              </span>
            </div>
            <p className="font-bold text-slate-900">{proveedorNombre}</p>
            <p className="text-sm text-slate-600">{proveedorEmail}</p>
            <div className="pt-2 border-t border-green-200">
              <span className="text-2xl font-bold text-green-700">
                {(total || 0).toFixed(2)}
              </span>
              <span className="text-sm text-green-600 ml-1">{moneda}</span>
            </div>
          </div>

          {/* Aviso */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-900">
              Las demas cotizaciones de este RFQ se marcaran como{" "}
              <strong>"descartadas"</strong>.
            </p>
          </div>

          {/* Numero PO */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Numero de PO (obligatorio) *
            </label>
            <input
              type="text"
              value={poNumero}
              onChange={(e) => setPoNumero(e.target.value)}
              placeholder="Ej: 414262289"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>

          {/* Descripcion servicio */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Descripcion del servicio (opcional)
            </label>
            <input
              type="text"
              value={descripcionServicio}
              onChange={(e) => setDescripcionServicio(e.target.value)}
              placeholder="Ej: Servicio de reparacion y mantenimiento..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>

          {/* Subir PO */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600">
              PDF de Orden de Compra (obligatorio) *
            </label>

            {pdfPo ? (
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <FileText className="w-8 h-8 text-red-600 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    PO subida
                  </p>
                  <a
                    href={pdfPo}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-brand underline"
                  >
                    Ver PDF
                  </a>
                </div>
                <button
                  onClick={() => setPdfPo(null)}
                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : subiendo ? (
              <div className="p-6 bg-slate-50 rounded-xl border-2 border-dashed border-brand/30 text-center">
                <Loader2 className="w-8 h-8 text-brand animate-spin mx-auto mb-2" />
                <p className="text-sm text-brand font-semibold">Subiendo...</p>
              </div>
            ) : (
              <label className="block p-6 bg-slate-50 rounded-xl border-2 border-dashed border-slate-300 hover:border-brand hover:bg-brand/5 transition cursor-pointer text-center">
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  Click para subir PDF
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  PDF o imagen (max 20 MB)
                </p>
              </label>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 p-4 border-t border-slate-200">
          <button
            onClick={onClose}
            disabled={guardando}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            onClick={aceptar}
            disabled={!pdfPo || !poNumero.trim() || guardando}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold shadow-lg shadow-green-600/20 hover:bg-green-700 transition disabled:opacity-50"
          >
            {guardando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            Aceptar y enviar PO
          </button>
        </div>
      </div>
    </div>
  );
}