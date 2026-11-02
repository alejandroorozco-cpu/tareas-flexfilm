import { CheckCircle2, Circle, FileText, Send, Mail, ShoppingCart } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  estado: string;
}

const PASOS = [
  { id: "solicitud", label: "Solicitud", icon: FileText },
  { id: "enviada", label: "Enviado", icon: Send },
  { id: "respondida", label: "Respondido", icon: Mail },
  { id: "po_generada", label: "PO Generada", icon: ShoppingCart },
];

export function TrackerRfq({ estado }: Props) {
  // Determinar el índice del estado actual
  let indiceActual = 0;
  if (estado === "enviada") indiceActual = 1;
  if (estado === "respondida") indiceActual = 2;
  if (estado === "po_generada") indiceActual = 3;

  // Calcular el porcentaje de avance para el carrito (0% a 100%)
  const porcentajeAvance = (indiceActual / (PASOS.length - 1)) * 100;

  return (
    <div className="relative py-8 px-4 w-full max-w-2xl mx-auto">
      {/* Línea de fondo */}
      <div className="absolute top-1/2 left-0 w-full h-1 bg-slate-200 -translate-y-1/2 rounded-full z-0" />
      
      {/* Línea de progreso coloreada */}
      <div
        className="absolute top-1/2 left-0 h-1 bg-brand -translate-y-1/2 rounded-full z-0 transition-all duration-500 ease-in-out"
        style={{ width: `${porcentajeAvance}%` }}
      />

      {/* Carrito animado */}
      <div
        className="absolute top-1/2 -translate-y-1/2 z-10 transition-all duration-500 ease-in-out -ml-4"
        style={{ left: `${porcentajeAvance}%` }}
      >
        <div className="bg-white rounded-full p-1 shadow-md border-2 border-brand flex items-center justify-center">
          <span className="text-xl" role="img" aria-label="coche de carreras">
            🏎️
          </span>
        </div>
      </div>

      {/* Puntos y Etiquetas */}
      <div className="relative z-0 flex justify-between w-full">
        {PASOS.map((paso, index) => {
          const Icon = paso.icon;
          const completado = index <= indiceActual;
          const esActual = index === indiceActual;

          return (
            <div key={paso.id} className="flex flex-col items-center gap-2">
              <div
                className={cn(
                  "w-10 h-10 rounded-full flex items-center justify-center bg-white border-2 transition-colors duration-300",
                  completado ? "border-brand text-brand" : "border-slate-300 text-slate-400",
                  esActual && "ring-4 ring-brand/20 shadow-lg"
                )}
              >
                {completado ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
              </div>
              <span
                className={cn(
                  "text-xs font-bold uppercase tracking-wider",
                  completado ? "text-slate-900" : "text-slate-400"
                )}
              >
                {paso.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}