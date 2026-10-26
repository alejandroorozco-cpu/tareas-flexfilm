import { useState } from "react";
import { RegistroEntradas } from "./components/RegistroEntradas";
import { ConsultaHistorial } from "./components/ConsultaHistorial";

export function PaginaEntradas() {
  const [tab, setTab] = useState<"registro" | "historial">("registro");
  return (
    <div className="min-h-screen bg-slate-100">
      <div className="max-w-6xl mx-auto px-4 pt-4 print:hidden">
        <div className="flex gap-1">
          <button
            onClick={() => setTab("registro")}
            className={"px-4 py-2 rounded-t-lg text-sm font-bold border border-b-0 " +
              (tab === "registro" ? "bg-white border-slate-200 text-blue-600" : "bg-slate-200 border-transparent text-slate-500 hover:bg-slate-300")}>
            📝 Registro de Entradas
          </button>
          <button
            onClick={() => setTab("historial")}
            className={"px-4 py-2 rounded-t-lg text-sm font-bold border border-b-0 " +
              (tab === "historial" ? "bg-white border-slate-200 text-blue-600" : "bg-slate-200 border-transparent text-slate-500 hover:bg-slate-300")}>
            🔎 Consultar Historial
          </button>
        </div>
      </div>
      {tab === "registro" ? <RegistroEntradas /> : <ConsultaHistorial />}
    </div>
  );
}