import { useLayoutEffect, useRef, useState } from "react";

export function useEncaja(texto: string, anchoPt: number, altoPt: number, cuerpoBase: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [fontSize, setFontSize] = useState(cuerpoBase);
  const [letterSpacing, setLetterSpacing] = useState(0);
  const [overflow, setOverflow] = useState(false);

  useLayoutEffect(() => {
    if (!ref.current) return;
    
    const el = ref.current;
    let currentSize = cuerpoBase;
    let currentSpacing = 0;

    el.style.fontSize = `${currentSize}pt`;
    el.style.letterSpacing = `0pt`;

    // Bucle de autoajuste
    while (el.scrollHeight > altoPt || el.scrollWidth > anchoPt) {
      if (currentSpacing > -3) {
        currentSpacing -= 0.5;
        el.style.letterSpacing = `${currentSpacing}pt`;
      } else if (currentSize > cuerpoBase * 0.24) {
        currentSize -= 0.5;
        el.style.fontSize = `${currentSize}pt`;
      } else {
        setOverflow(true);
        break;
      }
    }
    setFontSize(currentSize);
    setLetterSpacing(currentSpacing);
  }, [texto, anchoPt, altoPt, cuerpoBase]);

  return { ref, fontSize, letterSpacing, overflow };
}