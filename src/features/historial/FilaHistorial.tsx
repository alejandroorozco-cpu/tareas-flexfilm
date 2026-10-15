import { formatDuracion, formatFecha, formatHora, formatFechaInteligente } from "@/lib/tiempo";
import { cn } from "@/lib/utils";
import { textoLegibleSobre } from "@/lib/colores";
import { urlOptimizada } from "@/lib/cloudinary";
import type { Tarea, Usuario } from "@/types";
import { ChipEstatus } from "@/features/tareas/ChipEstatus";
import { IconoMontacargas } from "@/features/tareas/IconoMontacargas";
import { ModalVerFoto } from "@/components/ModalVerFoto";
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Camera,
  ImageOff,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { useState } from "react";

interface Props {
  tarea: Tarea;
  usuarios: Record<string, Usuario>;
  onRegresar?: (numero: string) => void;
  puedeRegresar?: boolean;
}

export function FilaHistorial({
  tarea,
  usuarios,
  onRegresar,
  puedeRegresar,
}: Props) {
  const [expandido, setExpandido] = useState(false);
  const [verFoto, setVerFoto] = useState<
    { tipo: "inicio" } | { tipo: "fin"; idx: number } | null
  >(null);

  const color = tarea.colorTarjeta || "#64748b";
  const colorTexto = textoLegibleSobre(color);
  const operador = usuarios[tarea.asignadoA];
  const asignador = usuarios[tarea.asignadoPor];
  const finalizador = tarea.finalizadaPor
    ? usuarios[tarea.finalizadaPor]
    : null;
  const cancelador = tarea.canceladaPor ? usuarios[tarea.canceladaPor] : null;

  const fecha = tarea.finalizadaEn ?? tarea.creadaEn;

  const tieneFotoInicio = !!tarea.fotoInicio || !!tarea.motivoSinFotoInicio;
  // Soportar tanto fotosFin (nuevo) como fotoFin (viejo)
  const fotosFin: string[] = tarea.fotosFin
    ? tarea.fotosFin
    : tarea.fotoFin
    ? [tarea.fotoFin]
    : [];
  const tieneFotosFin = fotosFin.length > 0 || !!tarea.motivoSinFotoFin;

  const esCancelada = tarea.estatus === "cancelada";

  return (
    <>
      <div className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition overflow-hidden">
        <div className="flex items-center gap-3 p-3">
          <div
            className="px-2.5 py-1 rounded-lg font-mono font-bold text-xs shrink-0"
            style={{ backgroundColor: color, color: colorTexto }}
          >
            {tarea.numero}
          </div>

          <IconoMontacargas girando={false} size={20} />

          <div className="flex gap-1 shrink-0">
            {tieneFotoInicio && (
              <Camera className="w-4 h-4 text-blue-500" />
            )}
            {tieneFotosFin && (
              <Camera className="w-4 h-4 text-green-500" />
            )}
            {esCancelada && (
              <XCircle className="w-4 h-4 text-red-500" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="font-semibold text-sm text-slate-900 truncate">
              {tarea.titulo}
            </div>
            <div className="text-xs text-slate-500 flex gap-2 mt-0.5">
              <span>{formatFechaInteligente(fecha)}</span>
              <span className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">{tarea.montacargas}</span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 shrink-0 min-w-[140px]">
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
              style={{
                backgroundColor: operador?.colorTarjeta || "#94a3b8",
                color: "#fff",
              }}
            >
              {operador?.nombre
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")
                .toUpperCase() ?? "?"}
            </div>
            <span className="text-xs font-medium text-slate-700 truncate">
              {operador?.nombre ?? "—"}
            </span>
          </div>

          <div className="shrink-0 text-right hidden sm:block">
            <div className="font-mono text-sm font-bold text-slate-800 tabular-nums">
              {formatDuracion(tarea.tiempoAcumuladoMs)}
            </div>
            <div className="text-[10px] text-slate-400 uppercase tracking-wide">
              duracion
            </div>
          </div>

          <div className="shrink-0">
            <ChipEstatus estatus={tarea.estatus} />
          </div>

          <button
            onClick={() => setExpandido(!expandido)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 shrink-0"
          >
            {expandido ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        {expandido && (
          <div className="border-t border-slate-100 bg-slate-50 p-4 space-y-4 animate-fade-in">
            {/* Motivo de cancelacion */}
            {esCancelada && tarea.motivoCancelacion && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="text-xs font-bold uppercase tracking-wide text-red-700 mb-0.5">
                    Motivo de cancelacion
                  </div>
                  <div className="text-sm text-red-800">
                    {tarea.motivoCancelacion}
                  </div>
                  {cancelador && (
                    <div className="text-xs text-red-600 mt-1">
                      Cancelada por: <b>{cancelador.nombre}</b>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Foto inicio */}
            {tieneFotoInicio && (
              <div>
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-500 mb-2">
                  Foto de inicio
                </div>
                <button
                  type="button"
                  onClick={() => setVerFoto({ tipo: "inicio" })}
                  className="relative rounded-xl overflow-hidden border-2 border-blue-200 hover:border-blue-400 transition bg-white max-w-xs w-full"
                >
                  {tarea.fotoInicio ? (
                    <img
                      src={urlOptimizada(tarea.fotoInicio, 400, 300)}
                      alt="Inicio"
                      className="w-full h-32 object-cover"
                    />
                  ) : (
                    <div className="w-full h-32 flex flex-col items-center justify-center bg-amber-50">
                      <ImageOff className="w-7 h-7 text-amber-500" />
                      <span className="text-xs font-bold text-amber-700 mt-1">
                        SIN FOTO
                      </span>
                    </div>
                  )}
                  <span className="absolute top-2 left-2 bg-blue-600 text-white text-[10px] font-bold uppercase px-2 py-0.5 rounded">
                    Inicio
                  </span>
                </button>
              </div>
            )}

            {/* Fotos fin (multiples) */}
            {tieneFotosFin && (
              <div>
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-500 mb-2">
                  Fotos de fin ({fotosFin.length})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {fotosFin.map((f, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setVerFoto({ tipo: "fin", idx })}
                      className="relative rounded-xl overflow-hidden border-2 border-green-200 hover:border-green-400 transition bg-white"
                    >
                      <img
                        src={urlOptimizada(f, 400, 300)}
                        alt={"Fin " + (idx + 1)}
                        className="w-full h-24 object-cover"
                      />
                      <span className="absolute bottom-1 left-1 bg-green-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                        #{idx + 1}
                      </span>
                    </button>
                  ))}
                  {fotosFin.length === 0 && tarea.motivoSinFotoFin && (
                    <div className="col-span-2 sm:col-span-4 bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800">
                      <div className="text-xs font-bold uppercase text-amber-700 mb-1">
                        Sin foto
                      </div>
                      {tarea.motivoSinFotoFin}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tarea.descripcion && (
              <div>
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-500 mb-1">
                  Descripcion
                </div>
                <div className="text-sm text-slate-700">
                  {tarea.descripcion}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div>
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-500">
                  Operador
                </div>
                <div className="text-slate-700">{operador?.nombre ?? "—"}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-500">
                  Asignada por
                </div>
                <div className="text-slate-700">
                  {tarea.autoasignada
                    ? "Autoasignada"
                    : asignador?.nombre ?? "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-500">
                  Finalizada por
                </div>
                <div className="text-slate-700">
                  {finalizador?.nombre ?? "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-500">
                  Montacargas
                </div>
                <div className="font-mono text-slate-700">
                  {tarea.montacargas}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm pt-3 border-t border-slate-200">
              <div>
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-500">
                  Creada
                </div>
                <div className="text-slate-700">
                  {formatFecha(tarea.creadaEn)} {formatHora(tarea.creadaEn)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-500">
                  Iniciada
                </div>
                <div className="text-slate-700">
                  {tarea.iniciadaEn
                    ? `${formatFecha(tarea.iniciadaEn)} ${formatHora(
                        tarea.iniciadaEn
                      )}`
                    : "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-500">
                  Finalizada
                </div>
                <div className="text-slate-700">
                  {tarea.finalizadaEn
                    ? `${formatFecha(tarea.finalizadaEn)} ${formatHora(
                        tarea.finalizadaEn
                      )}`
                    : "—"}
                </div>
              </div>
            </div>

            {puedeRegresar && onRegresar && (
              <div className="pt-3 border-t border-slate-200">
                <button
                  onClick={() => onRegresar(tarea.numero)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-600 hover:border-brand hover:text-brand hover:bg-brand/5 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Regresar a tareas activas
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal ver foto */}
      <ModalVerFoto
        abierto={verFoto?.tipo === "inicio"}
        onCerrar={() => setVerFoto(null)}
        url={tarea.fotoInicio}
        motivo={tarea.motivoSinFotoInicio}
        titulo={"Foto de inicio · " + tarea.numero}
        subtitulo={tarea.titulo}
      />

      {verFoto?.tipo === "fin" && (
        <ModalVerFoto
          abierto={true}
          onCerrar={() => setVerFoto(null)}
          url={fotosFin[verFoto.idx]}
          motivo={null}
          titulo={
            "Foto de fin #" +
            (verFoto.idx + 1) +
            " · " +
            tarea.numero
          }
          subtitulo={tarea.titulo}
        />
      )}
    </>
  );
}

