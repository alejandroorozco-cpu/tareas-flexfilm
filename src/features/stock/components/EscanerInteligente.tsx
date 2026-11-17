import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

interface Props {
  onScan: (text: string) => void;
  onClose: () => void;
}

export function EscanerInteligente({ onScan, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [usaNativo, setUsaNativo] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let streamNativo: MediaStream | null = null;
    let html5QrCode: Html5Qrcode | null = null;
    let animFrame: number;

    const iniciar = async () => {
      const soportaNativo = 'BarcodeDetector' in window;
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
        try {
          streamNativo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          if (videoRef.current) {
            videoRef.current.srcObject = streamNativo;
            videoRef.current.play();
          }

          // @ts-ignore
          const barcodeDetector = new window.BarcodeDetector({ formats: ['code_128', 'code_39', 'ean_13'] });

          const detectar = async () => {
            if (!videoRef.current) return;
            try {
              const barcodes = await barcodeDetector.detect(videoRef.current);
              if (barcodes.length > 0) {
                const text = barcodes[0].rawValue;
                if (/^[A-Z0-9-]{4,30}$/.test(text.trim().toUpperCase())) {
                  streamNativo?.getTracks().forEach(t => t.stop());
                  onScan(text);
                  onClose();
                  return;
                }
              }
            } catch (e) {}
            animFrame = requestAnimationFrame(detectar);
          };
          animFrame = requestAnimationFrame(detectar);
        } catch (err) {
          setError("No se pudo acceder a la cámara nativa");
        }
      } else {
        setUsaNativo(false);
        setTimeout(async () => {
          const div = document.getElementById("reader-temporal");
          if (!div) return;
          html5QrCode = new Html5Qrcode("reader-temporal");
          try {
            await html5QrCode.start(
              { facingMode: "environment" },
              { fps: 15, qrbox: { width: 250, height: 250 } },
              (text) => {
                if (/^[A-Z0-9-]{4,30}$/.test(text.trim().toUpperCase())) {
                  html5QrCode?.stop().then(() => html5QrCode?.clear());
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
      }
    };

    iniciar();

    return () => {
      if (animFrame) cancelAnimationFrame(animFrame);
      if (streamNativo) streamNativo.getTracks().forEach(t => t.stop());
      if (html5QrCode && html5QrCode.isScanning) {
        html5QrCode.stop().then(() => html5QrCode?.clear()).catch(console.error);
      }
    };
  }, [onScan, onClose]);

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col items-center justify-center p-4">
      {usaNativo ? (
        <div className="relative w-full max-w-lg bg-black rounded-xl overflow-hidden shadow-2xl">
          <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
          <div className="absolute top-1/2 left-[5%] right-[5%] h-32 border-2 border-green-500 rounded-lg -translate-y-1/2 pointer-events-none shadow-[0_0_15px_rgba(34,197,94,0.6)]">
            <div className="absolute top-0 left-0 w-full h-0.5 bg-red-500 shadow-[0_0_8px_red] animate-pulse" />
          </div>
          <p className="absolute bottom-6 left-0 right-0 text-center text-white font-bold text-sm bg-black/60 py-2 backdrop-blur-sm">
            Apunta al código de barras
          </p>
        </div>
      ) : (
        <div className="relative w-full max-w-lg bg-white rounded-xl overflow-hidden shadow-2xl">
          <div id="reader-temporal" className="w-full"></div>
        </div>
      )}
      
      {error && <p className="text-red-500 mt-4 font-bold bg-white px-4 py-2 rounded">{error}</p>}
      
      <button onClick={onClose} className="mt-6 px-8 py-3 bg-red-600 hover:bg-red-700 text-white rounded-full font-bold shadow-lg transition">
        Cancelar
      </button>
    </div>
  );
}