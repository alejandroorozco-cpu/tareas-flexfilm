import React from "react";
import { PaginaEntradaProveedores } from "./PaginaEntradaProveedores";

export function PaginaVigilanciaPublica() {
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-slate-950 text-white px-4 py-3 shadow-sm border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/download.png"
              alt="Flex Americas"
              className="h-8 w-auto bg-white rounded px-1.5 py-0.5 object-contain"
            />
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-blue-400 block">
                Acceso Público · Caseta de Seguridad
              </span>
              <span className="text-sm font-bold text-white">
                Control de Entrada y Salida de Proveedores (FO-ALM-005)
              </span>
            </div>
          </div>
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
            Terminal Vigilancia Activa
          </span>
        </div>
      </header>
      <main>
        <PaginaEntradaProveedores modoPublicoVigilancia />
      </main>
    </div>
  );
}