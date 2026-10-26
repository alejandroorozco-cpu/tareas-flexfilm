import JsBarcode from "jsbarcode";
import QRCode from "qrcode";

export async function generarBarrasSVG(codigo: string) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  JsBarcode(svg, codigo, {
    format: "CODE128",
    width: 2,
    height: 40,
    displayValue: false,
    margin: 0,
    xmlDocument: document,
  });
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.setAttribute("preserveAspectRatio", "none");
  return svg.outerHTML;
}

export async function generarQRSVG(codigo: string) {
  return await QRCode.toString(codigo, {
    type: "svg",
    width: 100,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" }
  });
}