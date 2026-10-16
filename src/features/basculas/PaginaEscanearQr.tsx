import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  ScanLine,
  Camera,
  CameraOff,
  Keyboard,
  Loader2,
} from "lucide-react";
import { obtenerBascula, obtenerBasculaVirgen } from "@/lib/basculas";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";

export function PaginaEscanearQr() {
  const navigate = useNavigate();
  const { usuario } = useAuthStore();

  const videoRef = useRef<HTMLVideoElement>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);

  const [camaraActiva, setCamaraActiva] = useState(false);
  const [idManual, setIdManual] = useState("");
  const [procesando, setProcesando] = useState(false);

  const volverUrl =
    usuario?.rol === "operador"
      ? "/operador/basculas"
      : "/supervisor/basculas";

  // ─── Activar cámara ───
  async function iniciarCamara() {
    try {
      if (!videoRef.current) return;

      const reader = new BrowserMultiFormatReader();
      readerRef.current = reader;

      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (result, error) => {
          if (result) {
            const texto = result.getText();
            manejarEscaneo(texto);
          }
          // error se ignora (es normal cuando no hay QR en la imagen)
        }
      );

      controlsRef.current = controls;
      setCamaraActiva(true);
    } catch (e: any) {
      console.error(e);
      toast.error("No se pudo activar la cámara. Verifica los permisos.");
    }
  }

  // ─── Detener cámara ───
  function detenerCamara() {
    try {
      controlsRef.current?.stop();
    } catch {}
    controlsRef.current = null;
    readerRef.current = null;
    setCamaraActiva(false);
  }

  // ─── Al desmontar: detener cámara ───
  useEffect(() => {
    return () => detenerCamara();
  }, []);

  // ─── Procesar ID escaneado ───
  async function manejarEscaneo(texto: string) {
    if (procesando) return;

    // Extraer el ID del QR (puede ser URL o ID directo)
    const id = extraerIdDeQr(texto);
    if (!id) {
      toast.error("QR no válido");
      return;
    }

    setProcesando(true);
    detenerCamara();

    try {
      // ¿Existe como virgen?
      const virgen = await obtenerBasculaVirgen(id);
      if (virgen) {
        toast.success(`${id} sin calibrar. Abriendo formulario...`);
        navigate(`/basculas/scan/${id}`);
        return;
      }

      // ¿Existe como activa?
      const activa = await obtenerBascula(id);
      if (activa) {
        toast.success(`Báscula ${id} encontrada`);
        navigate(`/basculas/scan/${id}`);
        return;
      }

      // No existe
      toast.error(`El QR ${id} no está registrado en el sistema`);
    } catch (e: any) {
      console.error(e);
      toast.error("Error al validar el QR: " + (e.message || "desconocido"));
    } finally {
      setProcesando(false);
    }
  }

  // ─── Fallback: enviar ID manual ───
  function enviarIdManual() {
    const limpio = idManual.trim().toUpperCase();
    if (!limpio) {
      toast.error("Escribe un ID");
      return;
    }

    // Aceptar "BAS-01", "BAS-05", o solo "05" (agrega prefijo)
    let id = limpio;
    if (/^\d+$/.test(limpio)) {
      id = parseInt(limpio, 10) < 10 ? `BAS-0${limpio}` : `BAS-${limpio}`;
    } else if (!limpio.startsWith("BAS-")) {
      toast.error("El ID debe empezar con BAS-");
      return;
    }

    manejarEscaneo(id);
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div>
        <button
          onClick={() => navigate(volverUrl)}
          className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand transition mb-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Regresar
        </button>
        <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
          <ScanLine className="w-8 h-8 text-slate-400" />
          Escanear QR
        </h1>
        <p className="text-slate-500 mt-1">
          Apunta la cámara al QR de la báscula
        </p>
      </div>

      {/* Área de cámara */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="relative bg-slate-900 rounded-xl overflow-hidden aspect-square max-w-md mx-auto">
          <video
            ref={videoRef}
            className={cn(
              "w-full h-full object-cover",
              !camaraActiva && "hidden"
            )}
            playsInline
            muted
          />

          {!camaraActiva && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-3">
              <CameraOff className="w-16 h-16" />
              <p className="text-sm">Cámara desactivada</p>
            </div>
          )}

          {camaraActiva && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-64 h-64 border-4 border-brand/70 rounded-2xl relative">
                <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-brand" />
                <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-brand" />
                <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-brand" />
                <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-brand" />
              </div>
            </div>
          )}

          {procesando && (
            <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center text-white gap-3">
              <Loader2 className="w-8 h-8 animate-spin" />
              <p className="text-sm">Validando QR...</p>
            </div>
          )}
        </div>

        {!camaraActiva ? (
          <button
            onClick={iniciarCamara}
            disabled={procesando}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand text-white font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
          >
            <Camera className="w-5 h-5" />
            Activar cámara
          </button>
        ) : (
          <button
            onClick={detenerCamara}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white border border-slate-300 text-slate-700 font-semibold hover:border-red-300 hover:bg-red-50 hover:text-red-700 transition"
          >
            <CameraOff className="w-5 h-5" />
            Detener cámara
          </button>
        )}
      </div>

      {/* Fallback: input manual */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Keyboard className="w-5 h-5 text-slate-400" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            Ingresar ID manualmente
          </h2>
        </div>
        <p className="text-xs text-slate-500">
          Si la cámara no funciona, escribe el ID del QR (ej: <code className="font-mono">BAS-05</code> o <code className="font-mono">5</code>)
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            value={idManual}
            onChange={(e) => setIdManual(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && enviarIdManual()}
            placeholder="BAS-05"
            className="flex-1 px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 font-mono uppercase"
          />
          <button
            onClick={enviarIdManual}
            disabled={procesando || !idManual.trim()}
            className="px-4 py-2.5 rounded-lg bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
          >
            Buscar
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Extraer ID del texto del QR
// Acepta:
//   "https://monta-mejorado-flex.web.app/basculas/scan/BAS-05"
//   "BAS-05"
// ------------------------------------------------------------
function extraerIdDeQr(texto: string): string | null {
  // Buscar patrón BAS-XX en cualquier parte del texto
  const match = texto.match(/BAS-\d+/i);
  if (match) return match[0].toUpperCase();
  return null;
}