import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface Props {
  size?: number;
  /** Si el montacargas anima (true) o queda estatico (false) */
  animando?: boolean;
  /** Velocidad de la animacion en segundos por ciclo completo */
  duracion?: number;
}

/**
 * Icono de montacargas animado:
 *  - Recorre la fila de izquierda a derecha
 *  - Choca con el borde derecho y explota
 *  - Reaparece desde la izquierda (loop)
 */
export function IconoMontacargasAnimado({
  size = 22,
  animando = true,
  duracion = 4,
}: Props) {
  const [fase, setFase] = useState<"recorriendo" | "explosion">("recorriendo");
  const [key, setKey] = useState(0);

  useEffect(() => {
    if (!animando) return;

    // Cambia de fase "recorriendo" -> "explosion" -> "recorriendo"
    const interval = setInterval(() => {
      setFase((prev) => (prev === "recorriendo" ? "explosion" : "recorriendo"));
      setKey((k) => k + 1);
    }, duracion * 1000);

    return () => clearInterval(interval);
  }, [animando, duracion]);

  if (!animando) {
    // Version estatica (sin animacion)
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 100 100"
        fill="none"
        width={size}
        height={size}
      >
        <rect x="10" y="55" width="55" height="30" rx="4" fill="#2563eb" />
        <rect x="20" y="30" width="30" height="25" fill="#1e40af" />
        <rect x="65" y="20" width="6" height="65" fill="#334155" />
        <rect x="65" y="75" width="25" height="6" fill="#334155" />
        <circle cx="25" cy="88" r="8" fill="#0f172a" />
        <circle cx="55" cy="88" r="8" fill="#0f172a" />
      </svg>
    );
  }

  return (
    <div
      key={key}
      className="relative inline-block overflow-hidden"
      style={{
        width: size * 3.5, // Espacio total donde se mueve
        height: size * 1.5,
      }}
    >
      {fase === "recorriendo" && (
        <>
          {/* Montacargas moviendose */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 100 100"
            fill="none"
            width={size}
            height={size}
            className="absolute top-1/2 -translate-y-1/2 animate-monta-recorrer"
            style={{
              animationDuration: `${duracion * 0.85}s`,
              animationFillMode: "forwards",
            }}
          >
            <rect x="10" y="55" width="55" height="30" rx="4" fill="#2563eb" />
            <rect x="20" y="30" width="30" height="25" fill="#1e40af" />
            <rect x="65" y="20" width="6" height="65" fill="#334155" />
            <rect x="65" y="75" width="25" height="6" fill="#334155" />
            {/* Llantas girando */}
            <g
              className="animate-monta-llanta"
              style={{ transformOrigin: "25px 88px" }}
            >
              <circle cx="25" cy="88" r="8" fill="#0f172a" />
              <line
                x1="25"
                y1="82"
                x2="25"
                y2="94"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
              <line
                x1="19"
                y1="88"
                x2="31"
                y2="88"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
            </g>
            <g
              className="animate-monta-llanta"
              style={{
                transformOrigin: "55px 88px",
                animationDelay: "0.15s",
              }}
            >
              <circle cx="55" cy="88" r="8" fill="#0f172a" />
              <line
                x1="55"
                y1="82"
                x2="55"
                y2="94"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
              <line
                x1="49"
                y1="88"
                x2="61"
                y2="88"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
            </g>
          </svg>

          {/* Lineas de velocidad detras del montacargas */}
          <div
            className="absolute top-1/2 -translate-y-1/2 animate-monta-lineas"
            style={{
              animationDuration: `${duracion * 0.85}s`,
              animationFillMode: "forwards",
              left: -size,
            }}
          >
            <div className="flex flex-col gap-0.5">
              <div className="w-4 h-0.5 bg-white/60 rounded-full" />
              <div className="w-6 h-0.5 bg-white/80 rounded-full ml-1" />
              <div className="w-3 h-0.5 bg-white/60 rounded-full ml-2" />
            </div>
          </div>
        </>
      )}

      {fase === "explosion" && (
        <>
          {/* Icono destruido en el borde derecho */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 100 100"
            fill="none"
            width={size}
            height={size}
            className="absolute right-0 top-1/2 -translate-y-1/2 animate-monta-explosion-icono"
            style={{
              animationDuration: "0.5s",
              animationFillMode: "forwards",
            }}
          >
            <rect x="10" y="55" width="55" height="30" rx="4" fill="#dc2626" />
            <rect x="20" y="30" width="30" height="25" fill="#b91c1c" />
            <circle cx="25" cy="88" r="8" fill="#450a0a" />
            <circle cx="55" cy="88" r="8" fill="#450a0a" />
          </svg>

          {/* Explosion - destello central */}
          <div
            className="absolute right-0 top-1/2 -translate-y-1/2 animate-monta-explosion-flash"
            style={{ animationDuration: "0.6s" }}
          >
            <div className="w-12 h-12 rounded-full bg-yellow-300 blur-md" />
          </div>

          {/* Particulas */}
          <div
            className="absolute right-4 top-1/2 -translate-y-1/2 animate-monta-particula-1"
            style={{ animationDuration: "0.7s" }}
          >
            <div className="w-2 h-2 rounded-full bg-orange-500" />
          </div>
          <div
            className="absolute right-6 top-1/3 animate-monta-particula-2"
            style={{ animationDuration: "0.7s" }}
          >
            <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
          </div>
          <div
            className="absolute right-8 top-2/3 animate-monta-particula-3"
            style={{ animationDuration: "0.7s" }}
          >
            <div className="w-2 h-2 rounded-full bg-yellow-500" />
          </div>

          {/* Anillo de explosion */}
          <div
            className="absolute right-4 top-1/2 -translate-y-1/2 animate-monta-explosion-ring"
            style={{ animationDuration: "0.7s" }}
          >
            <div className="w-8 h-8 rounded-full border-4 border-yellow-400" />
          </div>

          {/* Texto BOOM */}
          <div
            className="absolute right-12 top-1/2 -translate-y-1/2 animate-monta-boom-text"
            style={{ animationDuration: "0.8s" }}
          >
            <span className="text-xs font-black text-yellow-300 drop-shadow-lg tracking-wider">
              💥
            </span>
          </div>
        </>
      )}
    </div>
  );
}
