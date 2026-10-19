import { useEffect, useState } from "react";
import { generarPdfRfq } from "@/lib/generarRfqPdf";

export default function TestRfqPdf() {
  const [estado, setEstado] = useState("Preparando...");
  const [error, setError] = useState("");

  async function generar() {
    setEstado("Generando PDF...");
    setError("");
    try {
      const blob = await generarPdfRfq({
        rfqNo: "RFQ-TEST-001",
        fecha: new Date().toLocaleDateString("es-MX"),
        correoComprador: "alejandro.orozco@flexfilm.com",
        nombreSolicitante: "Alejandro Orozco",
        proveedorNombre: "MRO SUPPLIES SA DE CV",
        proveedorContacto: "Juan Pérez - ventas@mro.com",
        proveedorDireccion: "Av. Industrial 123, Monterrey, NL",
        lineas: Array.from({ length: 50 }, (_, i) => ({
          itemCode: `PK${String(i + 1).padStart(7, "0")}`,
          descripcion: `Producto de prueba número ${i + 1} con descripción larga para probar paginación`,
          cantidad: (i + 1) * 2,
          unidad: "EA",
        })),
      });

      // Descargar
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "RFQ-TEST.pdf";
      a.click();
      URL.revokeObjectURL(url);

      setEstado(`✅ PDF generado (${Math.round(blob.size / 1024)} KB)`);
    } catch (e: any) {
      console.error(e);
      setError(e.message || "Error desconocido");
      setEstado("❌ Error");
    }
  }

  useEffect(() => {
    generar();
  }, []);

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-slate-900">Test RFQ PDF</h1>
      <p className="mt-4 text-lg">{estado}</p>
      {error && (
        <pre className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 whitespace-pre-wrap">
          {error}
        </pre>
      )}
      <button
        onClick={generar}
        className="mt-6 px-4 py-2 bg-brand text-white rounded-lg font-semibold"
      >
        Regenerar PDF
      </button>
    </div>
  );
}