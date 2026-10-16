import { useState } from "react";
import {
  MapPin,
  Calendar,
  FileText,
  User,
  ExternalLink,
  Pencil,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  History,
  Package,
  Hash,
  Layers,
} from "lucide-react";
import { urlOptimizada } from "@/lib/cloudinary";
import type { Bascula } from "@/types";
import { cn } from "@/lib/utils";

interface Props {
  bascula: Bascula;
  onEditar: () => void;
  puedeEditar: boolean;
}

export function FichaBascula({ bascula, onEditar, puedeEditar }: Props) {
  const [fotoAmpliada, setFotoAmpliada] = useState<string | null>(null);

  const resultado = bascula.resultado || "aprobado";

  return (
    <>
      {/* Resultado */}
      <div
        className={cn(
          "rounded-2xl border-2 p-4 flex items-center gap-3",
          resultado === "aprobado" && "bg-green-50 border-green-200",
          resultado === "condicional" && "bg-yellow-50 border-yellow-200",
          resultado === "rechazado" && "bg-red-50 border-red-200"
        )}
      >
        {resultado === "aprobado" && (
          <CheckCircle2 className="w-8 h-8 text-green-600" />
        )}
        {resultado === "condicional" && (
          <AlertTriangle className="w-8 h-8 text-yellow-600" />
        )}
        {resultado === "rechazado" && (
          <XCircle className="w-8 h-8 text-red-600" />
        )}
        <div className="flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide opacity-70">
            Estado
          </p>
          <p
            className={cn(
              "text-xl font-bold capitalize",
              resultado === "aprobado" && "text-green-900",
              resultado === "condicional" && "text-yellow-900",
              resultado === "rechazado" && "text-red-900"
            )}
          >
            {resultado}
          </p>
        </div>
        {puedeEditar && (
          <button
            onClick={onEditar}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:border-brand hover:text-brand transition"
          >
            <Pencil className="w-4 h-4" />
            Editar
          </button>
        )}
      </div>

      {/* Foto principal */}
      {bascula.fotoBascula && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">
            Foto de la báscula
          </h2>
          <img
            src={urlOptimizada(bascula.fotoBascula, 1200, 900)}
            alt="Báscula"
            className="w-full max-h-96 object-contain rounded-xl cursor-pointer bg-slate-50"
            onClick={() => setFotoAmpliada(bascula.fotoBascula!)}
          />
        </div>
      )}

      {/* Datos */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
          Datos de la báscula
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Info label="Nombre" value={bascula.nombre} icon={Package} />
          <Info label="ID" value={bascula.id} icon={Hash} />
          <Info label="Línea" value={(bascula as any).linea} icon={Layers} />
          <Info label="Área" value={(bascula as any).area} icon={MapPin} />
          <Info label="Marca" value={bascula.marca} />
          <Info label="Modelo" value={bascula.modelo} />
          <Info label="No. Serie" value={bascula.numeroSerie} />
          <Info label="Técnico" value={bascula.tecnico} icon={User} />
        </div>
      </div>

      {/* Calibración */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
          Calibración
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Info
            label="Fecha de calibración"
            value={bascula.fechaCalibracion}
            icon={Calendar}
          />
          <Info
            label="Próxima calibración"
            value={bascula.proximaCalibracion}
            icon={Calendar}
          />
        </div>

        {bascula.notas && (
          <div>
            <p className="text-xs font-semibold text-slate-500 mb-1">Notas</p>
            <p className="text-sm text-slate-700 whitespace-pre-wrap bg-slate-50 rounded-lg p-3">
              {bascula.notas}
            </p>
          </div>
        )}
      </div>

      {/* GPS */}
      {bascula.gps && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Ubicación GPS
          </h2>
          <div className="flex items-start gap-3 bg-slate-50 rounded-lg p-4">
            <MapPin className="w-5 h-5 text-brand flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-mono font-semibold text-slate-900">
                {bascula.gps.lat.toFixed(6)}, {bascula.gps.lng.toFixed(6)}
              </p>
              {bascula.gps.precision && (
                <p className="text-xs text-slate-500 mt-1">
                  Precisión: ±{Math.round(bascula.gps.precision)} m
                </p>
              )}
              <a
                href={`https://www.google.com/maps?q=${bascula.gps.lat},${bascula.gps.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-brand underline mt-2 inline-flex items-center gap-1"
              >
                Ver en Google Maps <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Certificados */}
      {bascula.certificados && bascula.certificados.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-2">
            <FileText className="w-4 h-4" />
            Certificados ({bascula.certificados.length})
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {bascula.certificados.map((url, idx) => (
              <img
                key={idx}
                src={urlOptimizada(url, 400, 400)}
                alt={`Certificado ${idx + 1}`}
                className="w-full h-32 object-cover rounded-lg border border-slate-200 cursor-pointer hover:border-brand transition"
                onClick={() => setFotoAmpliada(url)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Historial */}
      {bascula.historialCalibraciones &&
        bascula.historialCalibraciones.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-2">
              <History className="w-4 h-4" />
              Historial de calibraciones ({bascula.historialCalibraciones.length})
            </h2>
            <div className="space-y-2">
              {bascula.historialCalibraciones
                .slice()
                .reverse()
                .map((reg, idx) => (
                  <div
                    key={idx}
                    className="border border-slate-200 rounded-lg p-3 text-sm"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-semibold text-slate-900">
                        {reg.fecha}
                      </span>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-xs font-semibold",
                          reg.resultado === "aprobado" &&
                            "bg-green-100 text-green-700",
                          reg.resultado === "condicional" &&
                            "bg-yellow-100 text-yellow-700",
                          reg.resultado === "rechazado" &&
                            "bg-red-100 text-red-700"
                        )}
                      >
                        {reg.resultado}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Técnico: {reg.tecnico || "—"}
                    </p>
                    {reg.notas && (
                      <p className="text-xs text-slate-600 mt-1">{reg.notas}</p>
                    )}
                  </div>
                ))}
            </div>
          </div>
        )}

      {/* Modal foto ampliada */}
      {fotoAmpliada && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setFotoAmpliada(null)}
        >
          <img
            src={fotoAmpliada}
            alt="Foto ampliada"
            className="max-w-full max-h-full object-contain"
          />
        </div>
      )}
    </>
  );
}

// ------------------------------------------------------------
interface InfoProps {
  label: string;
  value?: string | null;
  icon?: React.ComponentType<{ className?: string }>;
}

function Info({ label, value, icon: Icon }: InfoProps) {
  if (!value) return null;
  return (
    <div>
      <p className="text-xs font-semibold text-slate-500 mb-0.5 flex items-center gap-1.5">
        {Icon && <Icon className="w-3.5 h-3.5" />}
        {label}
      </p>
      <p className="text-sm text-slate-900">{value}</p>
    </div>
  );
}