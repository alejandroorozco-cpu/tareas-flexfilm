import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Loader2,
  AlertCircle,
  CheckCircle2,
  Send,
  Package,
  Mail,
  Building2,
  Clock,
  DollarSign,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { subirDocumento } from "@/lib/cloudinaryDoc";
import { notificarComprador } from "@/lib/notificarComprador";
import { Upload, FileText, X } from "lucide-react";

interface ItemRfq {
  pr_item_id: number;
  item_code: string;
  descripcion: string;
  cantidad: number;
  uom: string;
  req_no?: string;
}

interface RfqPublico {
  rfqNo: string;
  proveedorNombre: string;
  proveedorEmail: string;
  expiraEn: string;
  items: ItemRfq[];
}

interface CotizacionItem {
  pr_item_id: number;
  precio: string;
  dias: string;
  sustituto: string;
  notas_linea: string;
}

export function PaginaCotizarPublica() {
  const { token } = useParams<{ token: string }>();
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [rfq, setRfq] = useState<RfqPublico | null>(null);
  const [cotizaciones, setCotizaciones] = useState<Record<number, CotizacionItem>>({});
  const [moneda, setMoneda] = useState("USD");
  const [vigencia, setVigencia] = useState("");
  const [condicionesPago, setCondicionesPago] = useState("Contado");
  const [notasGenerales, setNotasGenerales] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [pdfCotizacion, setPdfCotizacion] = useState<string | null>(null);
  const [subiendoPdf, setSubiendoPdf] = useState(false);

  // Cargar RFQ desde token
  useEffect(() => {
    async function cargar() {
      if (!token) {
        setError("Token no válido");
        setCargando(false);
        return;
      }

      try {
        // 1. Validar token
        const { data: tokenData, error: errToken } = await supabase
          .from("rfq_tokens")
          .select("*")
          .eq("token", token)
          .single();

        if (errToken || !tokenData) {
          setError("Link no válido o expirado");
          return;
        }

        // 2. Verificar expiración
        const expiraEn = new Date(tokenData.expira_en);
        if (expiraEn < new Date()) {
          setError("Este link expiró. Contacta a Compras para solicitar uno nuevo.");
          return;
        }

        // 3. Permitir re-entrar si no ha expirado (aunque ya se haya usado)
        // (El estado "usado" solo sirve para saber si ya envió, pero puede editar)

        // 4. Cargar items del RFQ
        const { data: asignaciones } = await supabase
          .from("asignaciones_rfq")
          .select("pr_item_id")
          .eq("rfq_no", tokenData.rfq_no);

        const itemIds = (asignaciones || []).map((a) => a.pr_item_id);

        const { data: itemsData } = await supabase
          .from("pr_items")
          .select(`
            id,
            item_code,
            descripcion,
            cantidad,
            uom,
            pr:prs(req_no)
          `)
          .in("id", itemIds);

        const items: ItemRfq[] = (itemsData || []).map((i: any) => ({
          pr_item_id: i.id,
          item_code: i.item_code,
          descripcion: i.descripcion,
          cantidad: i.cantidad,
          uom: i.uom,
          req_no: i.pr?.req_no,
        }));

        setRfq({
          rfqNo: tokenData.rfq_no,
          proveedorNombre: tokenData.proveedor_nombre || "",
          proveedorEmail: tokenData.proveedor_email || "",
          expiraEn: tokenData.expira_en,
          items,
        });

        // Cargar cotización previa (si ya la había enviado)
        const { data: cotsPrevias } = await supabase
          .from("cotizaciones_proveedor")
          .select("*")
          .eq("token", token);

        const inicial: Record<number, CotizacionItem> = {};
        items.forEach((item) => {
          const previa = (cotsPrevias || []).find((c: any) => c.pr_item_id === item.pr_item_id);
          inicial[item.pr_item_id] = {
            pr_item_id: item.pr_item_id,
            precio: previa?.precio_unitario?.toString() || "",
            dias: previa?.dias_entrega?.toString() || "",
            sustituto: previa?.sustituto || "",
            notas_linea: previa?.notas_linea || "",
          };
        });
        setCotizaciones(inicial);

        // Cargar datos generales previos
        const primeraPrevia = cotsPrevias?.[0];
        if (primeraPrevia) {
          if (primeraPrevia.moneda) setMoneda(primeraPrevia.moneda);
          if (primeraPrevia.vigencia_cotizacion) setVigencia(primeraPrevia.vigencia_cotizacion);
          if (primeraPrevia.condiciones_pago) setCondicionesPago(primeraPrevia.condiciones_pago);
          if (primeraPrevia.notas_generales) setNotasGenerales(primeraPrevia.notas_generales);
        }
      } catch (e: any) {
        console.error(e);
        setError("Error al cargar: " + e.message);
      } finally {
        setCargando(false);
      }
    }
    cargar();
  }, [token]);

  function actualizarCotizacion(
    prItemId: number,
    campo: "precio" | "dias" | "sustituto" | "notas_linea",
    valor: string
  ) {
    setCotizaciones((prev) => ({
      ...prev,
      [prItemId]: {
        ...prev[prItemId],
        [campo]: valor,
      },
    }));
  }

  async function subirPdfCotizacion(file: File) {
    if (!file.type.includes("pdf") && !file.type.startsWith("image/")) {
      toast.error("Solo se permiten PDF o imágenes");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Archivo muy grande (máx 20 MB)");
      return;
    }

    setSubiendoPdf(true);
    try {
      const resultado = await subirDocumento(file, "compras/cotizaciones");
      setPdfCotizacion(resultado.url);
      toast.success("Cotización subida");
    } catch (e: any) {
      console.error(e);
      toast.error("Error al subir: " + e.message);
    } finally {
      setSubiendoPdf(false);
    }
  }

  function handlePdfChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) subirPdfCotizacion(file);
    e.target.value = "";
  }

  async function enviarCotizacion() {
    if (!rfq || !token) return;

    // Validar PDF obligatorio
    if (!pdfCotizacion) {
      toast.error("Debes adjuntar tu cotización en PDF");
      return;
    }

    // Validar que al menos 1 item tenga precio O comentario
    const itemsCotizados = Object.values(cotizaciones).filter(
      (c) => (c.precio && parseFloat(c.precio) > 0) || c.sustituto || c.notas_linea
    );

    if (itemsCotizados.length === 0) {
      toast.error("Ingresa al menos un precio o comentario");
      return;
    }

    // Validar que si hay precio, haya días de entrega
    for (const c of itemsCotizados) {
      if (c.precio && parseFloat(c.precio) > 0 && !c.dias) {
        toast.error(`Falta el tiempo de entrega para el item con precio ${c.precio}`);
        return;
      }
    }

    setEnviando(true);
    try {
      // Borrar las cotizaciones previas para este token (así no duplicamos)
      await supabase
        .from("cotizaciones_proveedor")
        .delete()
        .eq("token", token);

      // Insertar cotizaciones actualizadas
      const inserciones = itemsCotizados.map((c) => ({
        token,
        rfq_no: rfq.rfqNo,
        pr_item_id: c.pr_item_id,
        proveedor_email: rfq.proveedorEmail,
        proveedor_nombre: rfq.proveedorNombre,
        precio_unitario: parseFloat(c.precio),
        dias_entrega: c.dias ? parseInt(c.dias) : null,
        sustituto: c.sustituto?.trim() || null,
        notas_linea: c.notas_linea?.trim() || null,
        moneda,
        vigencia_cotizacion: vigencia || null,
        condiciones_pago: condicionesPago || null,
        notas_generales: notasGenerales?.trim() || null,
        cotizacion_pdf_url: pdfCotizacion,
      }));

      const { error: errInsert } = await supabase
        .from("cotizaciones_proveedor")
        .insert(inserciones);

      if (errInsert) throw errInsert;

      // Marcar token como usado
      await supabase
        .from("rfq_tokens")
        .update({ usado: true, usado_en: new Date().toISOString() })
        .eq("token", token);

      // Actualizar estado del RFQ
      await supabase
        .from("asignaciones_rfq")
        .update({ estado: "respondida", respondido_en: new Date().toISOString() })
        .eq("rfq_no", rfq.rfqNo);

      // Notificar al comprador por email
      const { data: tokenData } = await supabase
        .from("rfq_tokens")
        .select("comprador_email, comprador_nombre")
        .eq("token", token)
        .single();

      if (tokenData?.comprador_email) {
        // Calcular total
        const totalCalc = itemsCotizados.reduce((sum, c) => {
          const item = rfq.items.find((i) => i.pr_item_id === c.pr_item_id);
          if (!item) return sum;
          return sum + parseFloat(c.precio) * item.cantidad;
        }, 0);

        await notificarComprador({
          compradorEmail: tokenData.comprador_email,
          compradorNombre: tokenData.comprador_nombre || "Comprador",
          rfqNo: rfq.rfqNo,
          proveedorNombre: rfq.proveedorNombre,
          totalItems: itemsCotizados.length,
          total: totalCalc,
          prsTexto: Array.from(new Set(rfq.items.map((i: any) => i.req_no).filter(Boolean))).join(', '),
          moneda,
        });
      }

      setEnviado(true);
      toast.success("¡Cotización enviada correctamente!");
    } catch (e: any) {
      console.error(e);
      toast.error("Error al enviar: " + e.message);
    } finally {
      setEnviando(false);
    }
  }

  // Loading
  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <Loader2 className="w-10 h-10 text-brand animate-spin mx-auto mb-4" />
          <p className="text-slate-600">Cargando solicitud...</p>
        </div>
      </div>
    );
  }

  // Error
  if (error || !rfq) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-10 h-10 text-red-600" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">Link no válido</h1>
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  // Enviado OK
  if (enviado) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md text-center">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-10 h-10 text-green-600" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">
            ¡Cotización enviada!
          </h1>
          <p className="text-sm text-slate-600 mb-4">
            Gracias por tu respuesta. Hemos recibido tu cotización para el RFQ{" "}
            <strong>{rfq.rfqNo}</strong>.
          </p>
          <p className="text-xs text-slate-500">
            El equipo de Compras la revisará y se pondrá en contacto contigo.
          </p>
        </div>
      </div>
    );
  }

  const fechaExpira = new Date(rfq.expiraEn).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-lg p-6 text-center">
          <h1 className="text-2xl font-bold text-slate-900">
            FLEX AMERICAS SA DE CV
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Solicitud de Cotización
          </p>
          <div className="flex items-center justify-center gap-2 mt-3 text-xs text-slate-600">
            <span className="font-mono font-bold text-brand">{rfq.rfqNo}</span>
            <span>·</span>
            <Clock className="w-3 h-3" />
            <span>Válido hasta {fechaExpira}</span>
          </div>
        </div>

        {/* Proveedor */}
        <div className="bg-white rounded-2xl shadow-lg p-5">
          <div className="flex items-center gap-2 mb-2">
            <Building2 className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Cotización para
            </span>
          </div>
          <p className="font-bold text-slate-900">{rfq.proveedorNombre}</p>
          <div className="flex items-center gap-2 text-sm text-slate-600 mt-1">
            <Mail className="w-3.5 h-3.5" />
            {rfq.proveedorEmail}
          </div>
        </div>

        {/* Items */}
        <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <Package className="w-5 h-5" />
              Items a cotizar ({rfq.items.length})
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Ingresa el precio unitario y días de entrega. Puedes cotizar solo los items que te interesen.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 border-b border-slate-200">
                <tr className="text-left text-xs font-bold uppercase text-slate-600">
                  <th className="px-3 py-2">PR / Item</th>
                  <th className="px-3 py-2">Descripción</th>
                  <th className="px-3 py-2 text-right">Cant.</th>
                  <th className="px-3 py-2">Precio unit.</th>
                  <th className="px-3 py-2">Días entrega</th>
                  <th className="px-3 py-2">Sustituto</th>
                  <th className="px-3 py-2">Notas por línea</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rfq.items.map((item) => (
                  <tr key={item.pr_item_id} className="hover:bg-slate-50">
                    <td className="px-3 py-2">
                      <div className="font-mono text-xs text-brand">
                        {item.req_no}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {item.item_code}
                      </div>
                    </td>
                    <td className="px-3 py-2 max-w-xs">{item.descripcion}</td>
                    <td className="px-3 py-2 text-right font-medium">
                      {item.cantidad} {item.uom}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={cotizaciones[item.pr_item_id]?.precio || ""}
                        onChange={(e) =>
                          actualizarCotizacion(item.pr_item_id, "precio", e.target.value)
                        }
                        className="w-24 px-2 py-1 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-brand/30"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min="0"
                        placeholder="Días"
                        value={cotizaciones[item.pr_item_id]?.dias || ""}
                        onChange={(e) =>
                          actualizarCotizacion(item.pr_item_id, "dias", e.target.value)
                        }
                        className="w-20 px-2 py-1 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-brand/30"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        placeholder="Ej: Modelo X"
                        value={cotizaciones[item.pr_item_id]?.sustituto || ""}
                        onChange={(e) =>
                          actualizarCotizacion(item.pr_item_id, "sustituto", e.target.value)
                        }
                        className="w-32 px-2 py-1 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-brand/30"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        placeholder="Notas"
                        value={cotizaciones[item.pr_item_id]?.notas_linea || ""}
                        onChange={(e) =>
                          actualizarCotizacion(item.pr_item_id, "notas_linea", e.target.value)
                        }
                        className="w-40 px-2 py-1 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-brand/30"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Moneda + Notas */}
        <div className="bg-white rounded-2xl shadow-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5" />
                Moneda
              </label>
              <select
                value={moneda}
                onChange={(e) => setMoneda(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
              >
                <option value="USD">USD — Dólares</option>
                <option value="MXN">MXN — Pesos mexicanos</option>
                <option value="EUR">EUR — Euros</option>
              </select>
            </div>
            
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Vigencia de la cotización
              </label>
              <input
                type="date"
                value={vigencia}
                onChange={(e) => setVigencia(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
            </div>
            
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Condiciones de pago
              </label>
              <select
                value={condicionesPago}
                onChange={(e) => setCondicionesPago(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
              >
                <option value="Contado">Contado</option>
                <option value="30 días">30 días</option>
                <option value="60 días">60 días</option>
                <option value="Otro">Otro</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Notas generales (opcional)
            </label>
            <textarea
              rows={3}
              value={notasGenerales}
              onChange={(e) => setNotasGenerales(e.target.value)}
              placeholder="Garantías, condiciones especiales, flete, etc."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 resize-none"
            />
          </div>
        </div>

        {/* PDF de cotización */}
        <div className="bg-white rounded-2xl shadow-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-slate-600">
              Adjuntar cotización en PDF (obligatorio) *
            </label>
            {pdfCotizacion && (
              <span className="text-xs text-green-700 font-semibold">
                ✅ PDF subido
              </span>
            )}
          </div>

          {pdfCotizacion ? (
            <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <FileText className="w-8 h-8 text-red-600 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  Cotización adjunta
                </p>
                <a
                  href={pdfCotizacion}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-brand underline"
                >
                  Ver PDF
                </a>
              </div>
              <button
                onClick={() => setPdfCotizacion(null)}
                className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : subiendoPdf ? (
            <div className="p-6 bg-slate-50 rounded-xl border-2 border-dashed border-brand/30 text-center">
              <Loader2 className="w-8 h-8 text-brand animate-spin mx-auto mb-2" />
              <p className="text-sm text-brand font-semibold">Subiendo...</p>
            </div>
          ) : (
            <label className="block p-6 bg-slate-50 rounded-xl border-2 border-dashed border-slate-300 hover:border-brand hover:bg-brand/5 transition cursor-pointer text-center">
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={handlePdfChange}
                className="hidden"
              />
              <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">
                Click para subir cotización
              </p>
              <p className="text-xs text-slate-500 mt-1">
                PDF o imagen (máx 20 MB)
              </p>
            </label>
          )}
        </div>

        {/* Botón enviar */}
        <div className="text-center pb-8">
          <button
            onClick={enviarCotizacion}
            disabled={enviando || !pdfCotizacion}
            className="inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-brand text-white font-bold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
          >
            {enviando ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5" />
            )}
            {enviando ? "Enviando..." : "Enviar Cotización"}
          </button>
          <p className="text-xs text-slate-500 mt-3">
            Al enviar, aceptas que Flex Americas procesará esta información.
          </p>
        </div>
      </div>
    </div>
  );
}