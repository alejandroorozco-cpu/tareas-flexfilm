import { useState } from "react";
import { useCronometro } from "@/hooks/useCronometro";
import { formatDuracion, formatFechaInteligente } from "@/lib/tiempo";
import { cn } from "@/lib/utils";
import { textoLegibleSobre } from "@/lib/colores";
import { urlOptimizada } from "@/lib/cloudinary";
import type { Tarea, Usuario } from "@/types";
import { ChipEstatus } from "./ChipEstatus";
import { IconoMontacargas } from "./IconoMontacargas";
import { IconoMontacargasAnimado } from "./IconoMontacargasAnimado";
import { AccionesTarea } from "./AccionesTarea";
import { ModalVerFoto } from "@/components/ModalVerFoto";
import {
  Clock,
  User as UserIcon,
  Pencil,
  ImageOff,
  Paperclip,
} from "lucide-react";

interface Props {
  tarea: Tarea;
  operador?: Usuario;
  asignador?: Usuario;
  uidActual?: string;
  rolActual?: string;
  mostrarAcciones?: boolean;
  onReasignar?: (numero: string) => void;
  onEditar?: (tarea: Tarea) => void;
  puedeReasignar?: boolean;
  puedeEditar?: boolean;
}

export function TarjetaTarea({
  tarea,
  operador,
  asignador,
  uidActual,
  rolActual = "operador",
  mostrarAcciones = false,
  onReasignar,
  onEditar,
  puedeReasignar,
  puedeEditar,
}: Props) {
  const [verFoto, setVerFoto] = useState<
    { tipo: "inicio" } | { tipo: "fin"; idx: number } | { tipo: "ref"; idx: number } | null
  >(null);

  const corriendo = tarea.estatus === "en_ejecucion";
  const ms = useCronometro(
    tarea.ultimoInicioMs,
    tarea.tiempoAcumuladoMs,
    corriendo
  );

  const color = tarea.colorTarjeta || "#64748b";
  const colorTexto = textoLegibleSobre(color);
  const esMia = uidActual && tarea.asignadoA === uidActual;

  const tieneFotoInicio = !!tarea.fotoInicio || !!tarea.motivoSinFotoInicio;
  const fotosFin: string[] = tarea.fotosFin || (tarea.fotoFin ? [tarea.fotoFin] : []);
  const tieneFotosFin = fotosFin.length > 0 || !!tarea.motivoSinFotoFin;
  const fotosRef: string[] = tarea.fotosReferencia ?? [];
  const tieneFotosRef = fotosRef.length > 0;

  return (
    <>
      <div
        className={cn(
          "group bg-white rounded-2xl border shadow-card hover:shadow-card-hover transition-all overflow-hidden flex flex-col",
          esMia
            ? "border-2 border-brand/40 ring-2 ring-brand/5"
            : "border-slate-200"
        )}
      >
        <div
          className="px-4 py-3 flex items-center justify-between relative overflow-hidden"
          style={{ backgroundColor: color, color: colorTexto }}
        >
          <div className="flex items-center gap-2 relative z-10">
            {corriendo ? (
              <IconoMontacargasAnimado size={22} animando duracion={4} />
            ) : (
              <IconoMontacargas girando={false} size={22} />
            )}
            <span className="font-mono font-bold text-sm tracking-tight">
              {tarea.numero}
            </span>
          </div>
          <div className="flex items-center gap-1.5 relative z-10">
            {esMia && (
              <span
                className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
                style={{ backgroundColor: "rgba(255,255,255,0.35)" }}
              >
                Mia
              </span>
            )}
            <span
              className="text-[10px] font-bold uppercase tracking-wider opacity-90 px-2 py-0.5 rounded-full"
              style={{ backgroundColor: "rgba(255,255,255,0.2)" }}
            >
              {tarea.montacargas}
            </span>
          </div>
        </div>

        <div className="p-4 space-y-3 flex-1 flex flex-col">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-sm text-slate-900 leading-snug line-clamp-2">
              {tarea.titulo}
            </h3>
            <ChipEstatus estatus={tarea.estatus} />
          </div>

          {tarea.descripcion && (
            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
              {tarea.descripcion}
            </p>
          )}

          {/* Fotos de referencia */}
          {tieneFotosRef && (
            <div>
              <div className="flex items-center gap-1 mb-1.5">
                <Paperclip className="w-3 h-3 text-brand" />
                <span className="text-[10px] font-bold uppercase tracking-wide text-brand">
                  Referencia ({fotosRef.length})
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {fotosRef.slice(0, 4).map((f, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setVerFoto({ tipo: "ref", idx })}
                    className="relative rounded-md overflow-hidden border border-brand/30 hover:border-brand transition aspect-square"
                  >
                    <img
                      src={urlOptimizada(f, 200, 200)}
                      alt={"Ref " + (idx + 1)}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Fotos inicio/fin */}
          {(tieneFotoInicio || tieneFotosFin) && (
            <div className="grid grid-cols-2 gap-2">
              {tieneFotoInicio && (
                <button
                  type="button"
                  onClick={() => setVerFoto({ tipo: "inicio" })}
                  className="relative rounded-lg overflow-hidden border border-slate-200 hover:border-brand transition"
                >
                  {tarea.fotoInicio ? (
                    <img
                      src={urlOptimizada(tarea.fotoInicio, 300, 200)}
                      alt="Inicio"
                      className="w-full h-20 object-cover"
                    />
                  ) : (
                    <div className="w-full h-20 bg-amber-50 flex flex-col items-center justify-center">
                      <ImageOff className="w-5 h-5 text-amber-500" />
                      <span className="text-[9px] font-bold text-amber-700 mt-0.5">
                        SIN FOTO
                      </span>
                    </div>
                  )}
                  <span className="absolute bottom-1 left-1 bg-blue-600 text-white text-[9px] font-bold uppercase px-1.5 py-0.5 rounded">
                    Inicio
                  </span>
                </button>
              )}
              {tieneFotosFin && (
                <button
                  type="button"
                  onClick={() => setVerFoto({ tipo: "fin", idx: 0 })}
                  className="relative rounded-lg overflow-hidden border border-slate-200 hover:border-brand transition"
                >
                  {fotosFin[0] ? (
                    <img
                      src={urlOptimizada(fotosFin[0], 300, 200)}
                      alt="Fin"
                      className="w-full h-20 object-cover"
                    />
                  ) : (
                    <div className="w-full h-20 bg-amber-50 flex flex-col items-center justify-center">
                      <ImageOff className="w-5 h-5 text-amber-500" />
                      <span className="text-[9px] font-bold text-amber-700 mt-0.5">
                        SIN FOTO
                      </span>
                    </div>
                  )}
                  <span className="absolute bottom-1 left-1 bg-green-600 text-white text-[9px] font-bold uppercase px-1.5 py-0.5 rounded">
                    Fin {fotosFin.length > 1 ? `(${fotosFin.length})` : ""}
                  </span>
                </button>
              )}
            </div>
          )}

          <div
            className={cn(
              "flex items-center justify-center gap-2 py-3 rounded-xl transition-colors",
              corriendo ? "bg-blue-50" : "bg-slate-50"
            )}
          >
            <Clock
              className={cn(
                "w-4 h-4",
                corriendo
                  ? "text-blue-600 animate-pulse-soft"
                  : "text-slate-400"
              )}
            />
            <span
              className={cn(
                "font-mono text-xl font-bold tabular-nums tracking-tight",
                corriendo ? "text-blue-700" : "text-slate-700"
              )}
            >
              {formatDuracion(ms)}
            </span>
          </div>

          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 pt-2 border-t border-slate-100">
            <span className="flex items-center gap-1.5 font-medium">
              <UserIcon className="w-3 h-3" />
              {operador?.nombre ?? "—"}
            </span>
            {!tarea.autoasignada && asignador && (
              <span className="text-slate-400">
                Asignó: {asignador.nombre.split(" ")[0]}
              </span>
            )}
            {tarea.autoasignada && (
              <span className="text-[10px] font-bold uppercase tracking-wide text-brand bg-brand/10 px-1.5 py-0.5 rounded">
                Auto
              </span>
            )}
            <span className="ml-auto text-slate-400">
              {formatFechaInteligente(tarea.creadaEn)}
            </span>
          </div>

          {puedeEditar && onEditar && (
            <button
              onClick={() => onEditar(tarea)}
              className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-brand hover:bg-brand/5 transition border border-transparent hover:border-brand/20"
            >
              <Pencil className="w-3 h-3" />
              Editar tarea
            </button>
          )}

          {puedeReasignar && onReasignar && !puedeEditar && (
            <button
              onClick={() => onReasignar(tarea.numero)}
              className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-brand hover:bg-brand/5 transition border border-transparent hover:border-brand/20"
            >
              <Pencil className="w-3 h-3" />
              Reasignar
            </button>
          )}

          {mostrarAcciones && uidActual && (
            <div className="pt-2 border-t border-slate-100 mt-auto">
              <AccionesTarea
                tarea={tarea}
                uidActual={uidActual}
                rolActual={rolActual}
              />
            </div>
          )}
        </div>
      </div>

      {/* Modales de foto */}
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
          titulo={"Foto de fin #" + (verFoto.idx + 1) + " · " + tarea.numero}
          subtitulo={tarea.titulo}
        />
      )}

      {verFoto?.tipo === "ref" && (
        <ModalVerFoto
          abierto={true}
          onCerrar={() => setVerFoto(null)}
          url={fotosRef[verFoto.idx]}
          motivo={null}
          titulo={"Foto de referencia #" + (verFoto.idx + 1) + " · " + tarea.numero}
          subtitulo={tarea.titulo}
        />
      )}
    </>
  );
}

