import React, { useEffect, useRef, useState } from "react";
import { Eraser, PenTool } from "lucide-react";

interface Props {
  label: string;
  value: string;
  onChange: (dataUrl: string) => void;
  disabled?: boolean;
}

export function FirmaCanvas({ label, value, onChange, disabled = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dibujando, setDibujando] = useState(false);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  const puntosTrazoRef = useRef(0);
  const distanciaTrazoRef = useRef(0);
  const ultimoPuntoRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (value && value.startsWith("data:image")) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = value;
    }
  }, [value]);

  const getCoords = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    if ("touches" in e) {
      const touch = e.touches[0];
      return {
        x: (touch.clientX - rect.left) * scaleX,
        y: (touch.clientY - rect.top) * scaleY,
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const iniciar = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    setMensajeError(null);
    const { x, y } = getCoords(e);
    if (!value) {
      puntosTrazoRef.current = 0;
      distanciaTrazoRef.current = 0;
    }
    ultimoPuntoRef.current = { x, y };

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDibujando(true);
  };

  const mover = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!dibujando || disabled) return;
    if ("touches" in e) e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const { x, y } = getCoords(e);
    if (ultimoPuntoRef.current) {
      const dx = x - ultimoPuntoRef.current.x;
      const dy = y - ultimoPuntoRef.current.y;
      distanciaTrazoRef.current += Math.hypot(dx, dy);
    }
    puntosTrazoRef.current += 1;
    ultimoPuntoRef.current = { x, y };

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const terminar = () => {
    if (!dibujando) return;
    setDibujando(false);
    ultimoPuntoRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!value && (puntosTrazoRef.current < 8 || distanciaTrazoRef.current < 28)) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      puntosTrazoRef.current = 0;
      distanciaTrazoRef.current = 0;
      setMensajeError("Trazo demasiado corto. Realice su firma completa dentro del recuadro.");
      onChange("");
      return;
    }

    onChange(canvas.toDataURL("image/png"));
  };

  const limpiar = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    puntosTrazoRef.current = 0;
    distanciaTrazoRef.current = 0;
    setMensajeError(null);
    onChange("");
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <PenTool className="w-3.5 h-3.5 text-blue-700" />
          {label}
        </label>
        {!disabled && (
          <button
            type="button"
            onClick={limpiar}
            className="text-[11px] px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1"
          >
            <Eraser className="w-3 h-3" /> Limpiar firma
          </button>
        )}
      </div>
      <div
        className={`border-2 border-dashed rounded-xl bg-slate-50/70 overflow-hidden ${
          mensajeError ? "border-rose-400" : "border-slate-300"
        }`}
      >
        <canvas
          ref={canvasRef}
          width={480}
          height={120}
          onMouseDown={iniciar}
          onMouseMove={mover}
          onMouseUp={terminar}
          onMouseLeave={terminar}
          onTouchStart={iniciar}
          onTouchMove={mover}
          onTouchEnd={terminar}
          className={`w-full h-28 touch-none block ${
            disabled ? "cursor-not-allowed opacity-75" : "cursor-crosshair bg-white"
          }`}
        />
      </div>
      {mensajeError ? (
        <p className="text-[11px] font-semibold text-rose-600">{mensajeError}</p>
      ) : (
        <p className="text-[11px] text-slate-400">
          {value ? "Firma capturada correctamente." : "Firme con el mouse o dedo dentro del recuadro."}
        </p>
      )}
    </div>
  );
}
