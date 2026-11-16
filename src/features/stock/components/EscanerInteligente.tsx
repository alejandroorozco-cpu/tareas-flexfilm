import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { toast } from "sonner";

interface Props {
  onScan: (text: string) => void;
  onClose: () => void;
}

export function EscanerInteligente({ onScan, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [usaNativo, setUsaNativo] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // 1. Verificar si el navegador soporta BarcodeDetector (Nativo)
    const soportaNativo = 'BarcodeDetector' in window;
    
    // Verificar si soporta formatos de barras 1D (Safari en iOS no lo hace)
    let soporta1D = false;
    if (soportaNativo) {
      try {
        // @ts-ignore
        const formats = await window.BarcodeDetector.getSupportedFormats();
        soporta1D = formats.includes('code_128') || formats.includes('code_39');
      } catch (e) {}
    }

    if (soportaNativo && soporta1D && videoRef.current) {
      setUsaNativo(true);
      iniciarNativo();
    } else {
      setUsaNativo(false);
      iniciarLibreria();
    }
    
    return () => {
      // Limpieza (se maneja en cada función)
    };
  }, []);

  const iniciarNativo = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: "environment" } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }

      // @ts-ignore
      const barcodeDetector = new window.BarcodeDetector({
        formats: ['code_128', 'code_39', 'ean_13']
      });

      const detectar = async () => {
        if (!videoRef.current) return;
        try {
          const barcodes = await barcodeDetector.detect(videoRef.current);
          if (barcodes.length > 0) {
            const text = barcodes[0].rawValue;
            // Validación estricta FlexFilm
            if (/^[A-Z]{2}\d{4,}$/.test(text.trim().toUpperCase())) {
              stream.getTracks().forEach(t => t.stop());
              onScan(text);
              onClose();
              return;
            }
          }
        } catch (e) {}
        // Loop infinito de escaneo
        if (videoRef.current) requestAnimationFrame(detectar);
      };
      requestAnimationFrame(detectar);

    } catch (err) {
      console.error(err);
      setError("No se pudo acceder a la cámara nativa");
    }
  };

  const iniciarLibreria = async () => {
    // (Fallback para iPhones, usa html5-qrcode igual que antes)
    // Se maneja en un div #reader-temporal
    setTimeout(async () => {
      const div = document.getElementById("reader-temporal");
      if (!div) return;
      
      const qr = new Html5Qrcode("reader-temporal");
      try {
        await qr.start(
          { facingMode: "environment" },
          { fps: 15, qrbox: { width: 250, height: 250 } },
          (text) => {
            if (/^[A-Z]{2}\d{4,}$/.test(text.trim().toUpperCase())) {
              qr.stop().then(() => qr.clear());
              onScan(text);
              onClose();
            }
          },
          () => {}
        );
      } catch (e) {
        setError("No se pudo iniciar la cámara");
      }
    }, 100);
  };

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col items-center justify-center">
      {usaNativo ? (
        <div className="relative w-full max-w-lg bg-black rounded-xl overflow-hidden">
          <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
          {/* Recuadro de guía visual */}
          <div className="absolute top-1/2 left-[10%] right-[10%] h-32 border-2 border-green-500 rounded-lg -translate-y-1/2 pointer-events-none shadow-[0_0_10px_rgba(34,197,94,0.5)]"></div>
          <p className="absolute bottom-10 left-0 right-0 text-center text-white font-bold text-sm bg-black/50 py-2">Apunta al código de barras</p>
        </div>
      ) : (
        <div className="relative w-full max-w-lg bg-white rounded-xl overflow-hidden">
          <div id="reader-temporal" className="w-full"></div>
        </div>
      )}
      
      {error && <p className="text-red-500 mt-4">{error}</p>}
      
      <button onClick={onClose} className="mt-4 px-6 py-2 bg-red-600 text-white rounded-full font-bold">
        Cancelar
      </button>
    </div>
  );
}