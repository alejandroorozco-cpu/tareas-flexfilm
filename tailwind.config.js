/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      transitionTimingFunction: {
        smooth: "cubic-bezier(0.22,1,0.36,1)",
      },
      colors: {
        brand: {
          DEFAULT: "#2563eb",
          dark: "#1e40af",
          light: "#3b82f6",
        },
      },
      keyframes: {
        spinSlow: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        // Montacargas recorriendo la fila
        montaRecorrer: {
          "0%": { left: "0%" },
          "100%": { left: "calc(100% - 22px)" },
        },
        // Lineas de velocidad
        montaLineas: {
          "0%": { left: "-30px", opacity: "1" },
          "100%": { left: "calc(100% - 22px)", opacity: "0" },
        },
        // Llantas girando
        montaLlanta: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(720deg)" },
        },
        // Icono explotando (se va hacia la derecha y rota)
        montaExplosionIcono: {
          "0%": { transform: "translate(-50%, -50%) rotate(0deg) scale(1)" },
          "100%": {
            transform: "translate(-50%, -50%) rotate(45deg) scale(0.6)",
            opacity: "0",
          },
        },
        // Flash de explosion
        montaExplosionFlash: {
          "0%": { opacity: "0", transform: "translate(50%, -50%) scale(0)" },
          "20%": { opacity: "1", transform: "translate(50%, -50%) scale(1)" },
          "100%": { opacity: "0", transform: "translate(50%, -50%) scale(2.5)" },
        },
        // Anillo de explosion
        montaExplosionRing: {
          "0%": {
            opacity: "1",
            transform: "translate(50%, -50%) scale(0.3)",
            borderWidth: "4px",
          },
          "100%": {
            opacity: "0",
            transform: "translate(50%, -50%) scale(3)",
            borderWidth: "1px",
          },
        },
        // Particulas alejandose
        montaParticula1: {
          "0%": { transform: "translate(0, 0) scale(1)", opacity: "1" },
          "100%": {
            transform: "translate(20px, -25px) scale(0)",
            opacity: "0",
          },
        },
        montaParticula2: {
          "0%": { transform: "translate(0, 0) scale(1)", opacity: "1" },
          "100%": {
            transform: "translate(25px, 15px) scale(0)",
            opacity: "0",
          },
        },
        montaParticula3: {
          "0%": { transform: "translate(0, 0) scale(1)", opacity: "1" },
          "100%": {
            transform: "translate(15px, 30px) scale(0)",
            opacity: "0",
          },
        },
        // Emoji boom
        montaBoomText: {
          "0%": {
            opacity: "0",
            transform: "translate(-50%, -50%) scale(0.3)",
          },
          "30%": {
            opacity: "1",
            transform: "translate(-50%, -50%) scale(1.4)",
          },
          "100%": {
            opacity: "0",
            transform: "translate(-50%, -50%) scale(2)",
          },
        },
        fadeIn: {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        pulseSoft: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.7" },
        },
      },
      animation: {
        "spin-slow": "spinSlow 2s linear infinite",
        "fade-in": "fadeIn 0.2s ease-out",
        "pulse-soft": "pulseSoft 2s ease-in-out infinite",
        "monta-recorrer": "montaRecorrer 3s linear forwards",
        "monta-lineas": "montaLineas 3s linear forwards",
        "monta-llanta": "montaLlanta 1s linear infinite",
        "monta-explosion-icono":
          "montaExplosionIcono 0.5s ease-out forwards",
        "monta-explosion-flash":
          "montaExplosionFlash 0.6s ease-out forwards",
        "monta-explosion-ring": "montaExplosionRing 0.7s ease-out forwards",
        "monta-particula-1": "montaParticula1 0.7s ease-out forwards",
        "monta-particula-2": "montaParticula2 0.7s ease-out forwards",
        "monta-particula-3": "montaParticula3 0.7s ease-out forwards",
        "monta-boom-text": "montaBoomText 0.8s ease-out forwards",
      },
      boxShadow: {
        card: "0 1px 3px 0 rgb(0 0 0 / 0.06), 0 1px 2px -1px rgb(0 0 0 / 0.06)",
        "card-hover": "0 4px 12px -2px rgb(0 0 0 / 0.08)",
      },
    },
  },
  plugins: [],
};
