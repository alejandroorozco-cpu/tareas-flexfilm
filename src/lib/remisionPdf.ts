import { jsPDF } from "jspdf";
// @ts-ignore
import html2canvas from "html2canvas";

export async function generarPdfRemisionHtml(
  htmlRenderizado: string
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.top = "0";
    iframe.style.left = "0";
    
    // Ancho forzado para escritorio, altura dinámica
    iframe.style.width = "1024px"; 
    iframe.style.height = "1500px"; // altura extra para que no haya scroll interno
    iframe.style.zIndex = "-9999";
    iframe.style.opacity = "0.01";
    iframe.style.pointerEvents = "none";
    iframe.style.backgroundColor = "white";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return reject(new Error("No se pudo crear el iframe"));
    }

    doc.open();
    // Ajustes CSS: forzamos un ancho del 100% y quitamos escalados artificiales
    const styleReset = `
      <style>
        html, body { background: white !important; margin: 0 !important; padding: 0 !important; width: 100% !important; }
        /* Hacemos que la tabla y contenedores abarquen todo el ancho disponible */
        .box-body { width: 100% !important; max-width: 100% !important; }
      </style>
    `;
    doc.write(htmlRenderizado.replace('</head>', styleReset + '</head>'));
    doc.close();

    setTimeout(async () => {
      try {
        // Capturamos el body completo, sin límites de altura de ventana
        const canvas = await html2canvas(doc.body, {
          scale: 2,
          useCORS: true,
          allowTaint: false,
          backgroundColor: "#ffffff",
          windowWidth: 1024, 
          windowHeight: doc.body.scrollHeight, // Altura real del contenido
          scrollX: 0,
          scrollY: 0,
          logging: false,
        });

        const imgData = canvas.toDataURL("image/jpeg", 1.0);
        
        const pdf = new jsPDF({
          orientation: "portrait",
          unit: "mm",
          format: "letter",
        });

        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        
        const imgWidth = canvas.width;
        const imgHeight = canvas.height;
        
        // Calculamos la proporción para que abarque el ancho completo de la hoja
        const ratio = pdfWidth / imgWidth;
        const finalWidth = pdfWidth;
        const finalHeight = imgHeight * ratio;

        // Centramos horizontalmente y lo pegamos arriba
        const x = 0;
        const y = 0;

        pdf.addImage(imgData, "JPEG", x, y, finalWidth, finalHeight);

        const blob = pdf.output("blob");
        document.body.removeChild(iframe);
        resolve(blob);
      } catch (err) {
        document.body.removeChild(iframe);
        reject(err);
      }
    }, 2000);
  });
}