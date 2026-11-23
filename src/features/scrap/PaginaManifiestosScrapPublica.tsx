import { useState, useEffect } from "react";
import {
  FileCheck2,
  Search,
  Loader2,
  Check,
  RefreshCw,
  Download,
  Camera,
  ExternalLink,
  Ticket,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import type { RemisionHistorial } from "./types";
import { listarRemisionesHistorial, registrarFoliosManifiestoRemision } from "./services/scrapService";
import { obtenerDatosReporte } from "./services/scrapReportes";

async function subirFotoCloudinary(file: File): Promise<string> {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;
  if (!cloudName || !uploadPreset) {
    throw new Error("Falta configuración de Cloudinary en variables de entorno");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", uploadPreset);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error("Error al subir la evidencia del manifiesto");
  const data = await res.json();
  return data.secure_url as string;
}

export function PaginaManifiestosScrapPublica() {
  const [remisiones, setRemisiones] = useState<RemisionHistorial[]>([]);
  const [cargando, setCargando] = useState(true);
  const [exportando, setExportando] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [soloPendientes, setSoloPendientes] = useState(false);
  const [responsable, setResponsable] = useState("");

  const [foliosManifiesto, setFoliosManifiesto] = useState<Record<number, string>>({});
  const [foliosCartaPorte, setFoliosCartaPorte] = useState<Record<number, string>>({});
  const [guardandoId, setGuardandoId] = useState<number | null>(null);
  const [subiendoFotoId, setSubiendoFotoId] = useState<number | null>(null);

  const cargar = async () => {
    setCargando(true);
    try {
      const data = await listarRemisionesHistorial(250);
      const activas = data.filter((r) => r.estado !== "CANCELADA");
      setRemisiones(activas);

      const mapManif: Record<number, string> = {};
      const mapCp: Record<number, string> = {};
      activas.forEach((r) => {
        mapManif[r.id] = r.manifiesto_no || "";
        mapCp[r.id] = r.folio_carta_porte || "";
      });
      setFoliosManifiesto(mapManif);
      setFoliosCartaPorte(mapCp);
    } catch (e: any) {
      toast.error("Error al cargar remisiones: " + e.message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  const handleGuardarFolios = async (rem: RemisionHistorial) => {
    setGuardandoId(rem.id);
    try {
      await registrarFoliosManifiestoRemision({
        id: rem.id,
        manifiestoNo: foliosManifiesto[rem.id] || "",
        folioCartaPorte: foliosCartaPorte[rem.id] || "",
        usuario: responsable,
      });
      toast.success(`Datos guardados en remisión ${rem.remision_no}`);
      await cargar();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setGuardandoId(null);
    }
  };

  const handleSubirFotoManifiesto = async (rem: RemisionHistorial, file: File | undefined) => {
    if (!file) return;
    setSubiendoFotoId(rem.id);
    try {
      const url = await subirFotoCloudinary(file);
      await registrarFoliosManifiestoRemision({
        id: rem.id,
        manifiestoNo: foliosManifiesto[rem.id] || "",
        folioCartaPorte: foliosCartaPorte[rem.id] || "",
        manifiestoFotoUrl: url,
        usuario: responsable,
      });
      toast.success(`Foto de manifiesto vinculada a remisión ${rem.remision_no}`);
      await cargar();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSubiendoFotoId(null);
    }
  };

  const handleExportarReporteCompleto = async () => {
    setExportando(true);
    try {
      const data = await obtenerDatosReporte();
      const mapaExtras = new Map<string, RemisionHistorial>();
      remisiones.forEach((r) => mapaExtras.set(r.remision_no, r));

      const remisionesEnriquecidas = data.excelData.remisiones.map((row) => {
        const folioRow = String((row as any).Remision ?? (row as any).remision_no ?? (row as any).Folio ?? (row as any)["Remisión"] ?? ""); const extra = mapaExtras.get(folioRow);
        const ticketsStr = (extra?.scrap_tickets || []).map((t) => t.ticket_no).join(", ");
        return {
          ...row,
          Tickets: ticketsStr,
          Folio_Manifiesto: extra?.manifiesto_no || "",
          Folio_Carta_Porte: extra?.folio_carta_porte || "",
          Evidencia_Manifiesto_URL: extra?.manifiesto_foto_url || "",
        };
      });

      const wsRemisiones = XLSX.utils.json_to_sheet(remisionesEnriquecidas);
      const wsTickets = XLSX.utils.json_to_sheet(data.excelData.tickets);
      const wsDiario = XLSX.utils.json_to_sheet(data.diario);
      const wsCodigos = XLSX.utils.json_to_sheet(data.codigos);

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, wsRemisiones, "Remisiones");
      XLSX.utils.book_append_sheet(wb, wsTickets, "Tickets Detalle");
      XLSX.utils.book_append_sheet(wb, wsDiario, "Resumen Diario");
      XLSX.utils.book_append_sheet(wb, wsCodigos, "Top Materiales");

      XLSX.writeFile(wb, `Reporte_Scrap_Manifiestos_${new Date().toISOString().split("T")[0]}.xlsx`);
      toast.success("Reporte completo descargado");
    } catch (e: any) {
      toast.error("Error al generar Excel: " + (e.message || ""));
    } finally {
      setExportando(false);
    }
  };

  const filtradas = remisiones.filter((r) => {
    if (soloPendientes && r.manifiesto_no && r.manifiesto_foto_url) return false;
    const q = busqueda.trim().toLowerCase();
    if (!q) return true;
    return (
      r.remision_no?.toLowerCase().includes(q) ||
      r.consignatario_nombre?.toLowerCase().includes(q) ||
      r.manifiesto_no?.toLowerCase().includes(q) ||
      r.folio_carta_porte?.toLowerCase().includes(q) ||
      r.scrap_tickets?.some(
        (t) =>
          t.ticket_no?.toLowerCase().includes(q) ||
          t.codigo?.toLowerCase().includes(q) ||
          t.descripcion?.toLowerCase().includes(q)
      )
    );
  });

  const totalConManifiesto = remisiones.filter((r) => Boolean(r.manifiesto_no || r.manifiesto_foto_url)).length;

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-500/20 text-emerald-400 rounded-xl">
              <FileCheck2 className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Portal Ambiental — Registro de Manifiestos</h1>
              <p className="text-xs text-slate-300">
                Captura el Folio de Manifiesto, Carta Porte y adjunta la foto del manifiesto por cada remisión.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleExportarReporteCompleto()}
              disabled={exportando}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
            >
              {exportando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Descargar Reporte Completo
            </button>

            <div className="bg-slate-800 px-4 py-2 rounded-xl border border-slate-700 text-right">
              <div className="text-[10px] text-slate-400 uppercase font-bold">Remisiones con Manifiesto</div>
              <div className="text-base font-extrabold text-emerald-400">
                {totalConManifiesto} / {remisiones.length}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void cargar()}
              className="p-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl border border-slate-700"
              title="Actualizar"
            >
              <RefreshCw className={`w-4 h-4 ${cargando ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar remisión, ticket, material o manifiesto..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg outline-none"
            />
          </div>

          <input
            type="text"
            value={responsable}
            onChange={(e) => setResponsable(e.target.value)}
            placeholder="Tu nombre (Responsable - opcional)"
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none"
          />

          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer md:justify-end">
            <input
              type="checkbox"
              checked={soloPendientes}
              onChange={(e) => setSoloPendientes(e.target.checked)}
              className="rounded border-slate-300"
            />
            Mostrar solo pendientes de manifiesto / foto
          </label>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          {cargando ? (
            <div className="p-12 flex justify-center text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-bold">
                  <tr>
                    <th className="p-3.5">Remisión / Tickets</th>
                    <th className="p-3.5">Destino y Unidad</th>
                    <th className="p-3.5">Materiales y Peso Neto</th>
                    <th className="p-3.5">Folio Manifiesto</th>
                    <th className="p-3.5">Folio Carta Porte</th>
                    <th className="p-3.5 text-center">Foto Manifiesto</th>
                    <th className="p-3.5 text-center">Guardar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtradas.map((rem) => (
                    <tr key={rem.id} className="hover:bg-slate-50">
                      <td className="p-3.5 align-top">
                        <div className="font-mono font-bold text-sm text-blue-700">{rem.remision_no}</div>
                        <div className="text-slate-500 mb-1.5">
                          {new Date(rem.creado_en).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}
                        </div>
                        {rem.scrap_tickets && rem.scrap_tickets.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {rem.scrap_tickets.map((t) => (
                              <span
                                key={t.id}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] font-semibold text-slate-700"
                              >
                                <Ticket className="w-3 h-3 text-slate-400" />
                                {t.ticket_no}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="p-3.5 align-top">
                        <div className="font-bold text-slate-800">{rem.consignatario_nombre}</div>
                        <div className="text-slate-500">
                          Placas: {rem.placas_caja || "-"} · Chofer: {rem.conductor || "-"}
                        </div>
                      </td>

                      <td className="p-3.5 align-top">
                        <div className="font-bold text-slate-900">
                          {Number(rem.peso_neto_total || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })} Kg
                        </div>
                        <div className="text-slate-500 max-w-xs">
                          {rem.scrap_tickets?.map((t) => `${t.codigo} (${t.descripcion})`).join(", ")}
                        </div>
                      </td>

                      <td className="p-3.5 align-top">
                        <input
                          type="text"
                          value={foliosManifiesto[rem.id] ?? ""}
                          onChange={(e) =>
                            setFoliosManifiesto((prev) => ({ ...prev, [rem.id]: e.target.value.toUpperCase() }))
                          }
                          placeholder="Ej. MAN-2026-001"
                          className="w-36 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono uppercase bg-white"
                        />
                      </td>

                      <td className="p-3.5 align-top">
                        <input
                          type="text"
                          value={foliosCartaPorte[rem.id] ?? ""}
                          onChange={(e) =>
                            setFoliosCartaPorte((prev) => ({ ...prev, [rem.id]: e.target.value.toUpperCase() }))
                          }
                          placeholder="Opcional"
                          className="w-36 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono uppercase bg-white"
                        />
                      </td>

                      <td className="p-3.5 align-top text-center">
                        <div className="flex flex-col items-center gap-1.5">
                          {rem.manifiesto_foto_url && (
                            <a
                              href={rem.manifiesto_foto_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg font-bold hover:bg-blue-100"
                            >
                              <ExternalLink className="w-3 h-3" /> Ver Foto
                            </a>
                          )}

                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                            {subiendoFotoId === rem.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Camera className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                            {rem.manifiesto_foto_url ? "Cambiar" : "Subir Foto"}
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              className="hidden"
                              disabled={subiendoFotoId === rem.id}
                              onChange={(e) => {
                                void handleSubirFotoManifiesto(rem, e.target.files?.[0]);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                      </td>

                      <td className="p-3.5 align-top text-center">
                        <button
                          type="button"
                          onClick={() => void handleGuardarFolios(rem)}
                          disabled={guardandoId === rem.id}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {guardandoId === rem.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          Guardar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}