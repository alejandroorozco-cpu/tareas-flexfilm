import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, FileText, Lightbulb, Loader2, Tag, Trash2 } from "lucide-react";
import { generarEtiquetaPDF, abrirPDFBase64, type EtiquetaItem } from "../utils/generarEtiquetaPDF";

export function EtiquetaRecoleccion() {
  const [loading, setLoading] = useState(false);
  const [pdfs, setPdfs] = useState<Record<string, string>>({});
  const [copias, setCopias] = useState(1);
  const [formato, setFormato] = useState<"SENCILLA" | "DOBLE" | "TRIPLE">("SENCILLA");

  const [data, setData] = useState({
    po: "",
    gin: "",
    factura: "",
    fechaFactura: new Date().toISOString().split("T")[0],
    code: "",
    description: "",
    qty: "1",
    ubicacion: "",
    user: "",
  });

  const update = (field: keyof typeof data, value: string) =>
    setData((prev) => ({ ...prev, [field]: value }));

  const handleGenerar = async () => {
    if (!data.code || !data.po) {
      toast.error("PO y Código son obligatorios");
      return;
    }
    setLoading(true);
    try {
      const item: EtiquetaItem = {
        code: data.code,
        description: data.description,
        qty: data.qty,
        ubicacion: data.ubicacion,
        user: data.user,
        factura: data.factura,
        fechaFactura: data.fechaFactura,
        po: data.po,
        gin: data.gin,
        imprimir: formato,
        copies: copias,
      };
      const archivos = await generarEtiquetaPDF([item]);
      setPdfs(archivos);
    } catch (err) {
      console.error(err);
      toast.error("Error generando PDF: " + (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const limpiar = () => {
    setData({
      po: "",
      gin: "",
      factura: "",
      fechaFactura: new Date().toISOString().split("T")[0],
      code: "",
      description: "",
      qty: "1",
      ubicacion: "",
      user: "",
    });
    setPdfs({});
  };

  const Campo = ({
    prefix,
    field,
    placeholder,
    className = "",
  }: {
    prefix: string;
    field: keyof typeof data;
    placeholder: string;
    className?: string;
  }) => (
    <div className={"flex items-center border-b border-dashed border-slate-400 py-1 " + className}>
      <span className="font-bold mr-2 text-slate-700 min-w-[70px] text-sm">{prefix}</span>
      <input
        type="text"
        value={data[field]}
        onChange={(e) => update(field, e.target.value)}
        placeholder={placeholder}
        className="border-none outline-none flex-1 bg-transparent text-sm font-sans"
      />
    </div>
  );

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="bg-white rounded-xl shadow-md border border-slate-200 p-6 mb-6 print:hidden">
        <h2 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
          <Tag className="w-5 h-5 text-blue-600" />
          <span>Editor de Etiqueta Collection & Disposal</span>
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Edita los campos. Los prefijos (PO, GIN, etc.) se mantienen fijos. Al generar se creará el PDF idéntico al formato original FlexFilm.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
          <Campo prefix="PO:" field="po" placeholder="Ej. 4500123" />
          <Campo prefix="GIN:" field="gin" placeholder="Ej. GIN-2024" />
          <Campo prefix="FACTURA:" field="factura" placeholder="F-12345" />
          <Campo prefix="FECHA:" field="fechaFactura" placeholder="YYYY-MM-DD" />
          <Campo prefix="CÓDIGO:" field="code" placeholder="JW-12345" className="md:col-span-2" />
          <Campo prefix="CANTIDAD:" field="qty" placeholder="10" />
          <Campo prefix="UBICACIÓN:" field="ubicacion" placeholder="ALMACEN-A1" />
          <Campo prefix="USER:" field="user" placeholder="Tu nombre" className="md:col-span-2" />
        </div>

        <div className="mt-3">
          <label className="text-xs font-semibold text-slate-600 uppercase">Descripción</label>
          <textarea
            value={data.description}
            onChange={(e) => update("description", e.target.value)}
            placeholder="Descripción completa del material..."
            className="w-full border border-dashed border-slate-400 rounded p-2 text-sm mt-1 resize-none h-20"
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-3 items-center border-t border-slate-200 pt-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">FORMATO:</span>
            {(["SENCILLA", "DOBLE", "TRIPLE"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFormato(f)}
                className={`px-3 py-1 rounded text-xs font-bold ${
                  formato === f ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">COPIAS:</span>
            <input
              type="number"
              min={1}
              max={20}
              value={copias}
              onChange={(e) => setCopias(parseInt(e.target.value) || 1)}
              className="w-16 border border-slate-300 rounded px-2 py-1 text-sm"
            />
          </div>
          <div className="flex gap-2 ml-auto">
            <button
              onClick={limpiar}
              className="px-4 py-2 bg-red-500 text-white rounded text-sm font-bold hover:bg-red-600 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              <span>Limpiar</span>
            </button>
            <button
              onClick={() => void handleGenerar()}
              disabled={loading}
              className="px-4 py-2 bg-green-600 text-white rounded text-sm font-bold hover:bg-green-700 disabled:opacity-50 inline-flex items-center gap-2"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              <span>{loading ? "Generando..." : "Generar Etiquetas"}</span>
            </button>
          </div>
        </div>
      </div>

      {Object.keys(pdfs).length > 0 && (
        <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl border-2 border-green-300 p-6 print:hidden">
          <h3 className="text-lg font-bold text-green-800 mb-3 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" />
            <span>Etiquetas Generadas</span>
          </h3>
          <div className="grid gap-2">
            {Object.entries(pdfs).map(([tipo, b64]) => (
              <button
                key={tipo}
                onClick={() => abrirPDFBase64(b64)}
                className="w-full text-left px-4 py-3 bg-white rounded-lg border border-green-200 hover:bg-green-50 flex items-center gap-3 font-semibold text-green-800"
              >
                <FileText className="w-5 h-5 text-green-700 shrink-0" />
                <span>Etiquetas formato {tipo}</span>
                <span className="ml-auto text-xs text-slate-500">Clic para abrir →</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1.5">
            <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>
              Al imprimir: configura márgenes <b>Ninguno</b> y escala <b>100%</b>.
            </span>
          </p>
        </div>
      )}
    </div>
  );
}