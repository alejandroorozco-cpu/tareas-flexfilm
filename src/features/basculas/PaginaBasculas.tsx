import { Printer, ScanLine, Package } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";

export function PaginaBasculas() {
  const navigate = useNavigate();
  const { usuario } = useAuthStore();
  const esAdminOSup = usuario?.rol === "admin" || usuario?.rol === "supervisor";
  const baseUrl = usuario?.rol === "operador" ? "/operador" : "/supervisor";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Package className="w-8 h-8 text-slate-400" />
            Básculas
          </h1>
          <p className="text-slate-500 mt-1">
            Calibración y control de básculas
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => navigate(`${baseUrl}/basculas/escanear`)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:text-brand transition"
          >
            <ScanLine className="w-4 h-4" />
            Escanear QR
          </button>
          {esAdminOSup && (
            <button
              onClick={() => navigate(`${baseUrl}/basculas/generar-qr`)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition"
            >
              <Printer className="w-4 h-4" />
              Generar QRs
            </button>
          )}
        </div>
      </div>

      {/* Estado vacío */}
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
        <Package className="w-16 h-16 text-slate-300 mx-auto mb-4" />
        <h2 className="text-lg font-bold text-slate-900 mb-2">
          No hay básculas registradas
        </h2>
        <p className="text-slate-500 text-sm max-w-md mx-auto">
          Genera QRs y pégalos en las básculas. Al escanearlos, se activará
          el formulario de calibración.
        </p>
      </div>
    </div>
  );
}