import type { EstatusFO005, RegistroFO005Json, ValorCumple } from "../types";

export interface MetaImpresionFO005 {
  estatus?: EstatusFO005;
  canceladoMotivo?: string | null;
  canceladoPor?: string | null;
}

function esc(val: string | undefined | null): string {
  if (!val) return "";
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderFirma(val: string | undefined | null): string {
  if (!val) return "";
  if (val.startsWith("data:image")) {
    return `<img src="${val}" alt="Firma" style="max-height:7.5mm;max-width:44mm;width:auto;object-fit:contain;display:block;margin:0 auto;" />`;
  }
  return esc(val);
}

function marca(actual: ValorCumple, esperado: "SI" | "NO" | "N.A."): string {
  return actual === esperado ? "X" : "";
}

function esTipoVehiculo(actual: string, esperado: string): string {
  return (actual || "").trim().toUpperCase() === esperado.toUpperCase() ? "X" : "";
}

export function generarHtmlFO005(
  d: RegistroFO005Json,
  originUrl: string,
  meta?: MetaImpresionFO005
): string {
  const logoUrl = `${originUrl}/download.png`;
  const c = d.cumple;
  const guardiaEntradaTexto = d.numRelojEntrada
    ? `${d.usuario} (${d.numRelojEntrada})`
    : d.usuario;
  const guardiaSalidaTexto = d.numRelojSalida
    ? `${d.nombreVigilanciaSalida} (Reloj: ${d.numRelojSalida})`
    : d.nombreVigilanciaSalida;

  const bannerCancelado =
    meta?.estatus === "CANCELADO"
      ? `<div style="border:1.5pt solid #b91c1c;background:#fee2e2;color:#7f1d1d;padding:1.5mm 3mm;margin-bottom:2mm;font-size:7pt;font-weight:bold;text-align:center;">
          DOCUMENTO CANCELADO — Motivo: ${esc(meta.canceladoMotivo || "N/A")} (Por: ${esc(meta.canceladoPor || "Admin")})
        </div>`
      : "";

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>FO-ALM-005 - ${esc(d.folio)}</title>
<style>
  @page { size: letter portrait; margin: 4mm 5mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    background: #fff;
    color: #000;
    font-family: Arial, Helvetica, sans-serif;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .sheet {
    width: 100%;
    max-width: 205mm;
    margin: 0 auto;
    background: #fff;
  }
  table.form-grid {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    border: 1.2pt solid #000;
  }
  table.form-grid td {
    border: 0.5pt solid #000;
    padding: 0.45mm 0.8mm;
    vertical-align: middle;
    font-size: 5.9pt;
    line-height: 1.08;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bg-navy { background: #1e2a78 !important; color: #fff !important; font-weight: bold; }
  .bg-gray { background: #d9d9d9 !important; color: #000 !important; font-weight: bold; }
  .bg-light { background: #f2f2f2 !important; }
  .bold { font-weight: bold; }
  .center { text-align: center; }
  .val { font-size: 6.2pt; font-weight: bold; color: #0b1640; }
  .val-sm { font-size: 5.8pt; font-weight: bold; color: #0b1640; }
  .mark { font-size: 6.5pt; font-weight: bold; text-align: center; color: #000; }
  .banda-lateral {
    background: #1e2a78 !important;
    color: #fff !important;
    font-weight: bold;
    font-size: 6.6pt;
    letter-spacing: 1px;
    text-align: center;
    padding: 0 !important;
  }
  .banda-texto {
    writing-mode: vertical-rl;
    transform: rotate(180deg);
    display: inline-block;
    white-space: nowrap;
  }
  .b-bot-heavy { border-bottom: 1.1pt solid #000 !important; }
  .h-hdr { height: 4.8mm; }
  .h-row { height: 4.1mm; }
  .h-row-sm { height: 3.7mm; }
  .h-sig { height: 8.2mm; }
  .logo-box { text-align: center; padding: 0.6mm !important; }
  .logo-box img { max-width: 100%; max-height: 12mm; object-fit: contain; }
  .title-main { font-size: 8pt; font-weight: bold; text-align: center; line-height: 1.15; }
  .meta-lbl { font-size: 5.6pt; font-weight: bold; }
  .meta-val { font-size: 5.8pt; }
  .folio-val { font-size: 7pt; font-weight: bold; color: #b91c1c; text-align: center; }
  .footer-note {
    font-size: 5.2pt;
    line-height: 1.05;
    padding: 0.6mm 1mm !important;
    background: #fafafa !important;
  }
  @media print {
    html, body { width: 205mm; }
    .sheet { page-break-inside: avoid; break-inside: avoid; }
  }
</style>
</head>
<body>
<div class="sheet">
  ${bannerCancelado}
  <table class="form-grid">
    <colgroup>
      <col style="width:3.8%"><col style="width:4.2%"><col style="width:4.2%"><col style="width:4.2%">
      <col style="width:4.2%"><col style="width:4.2%"><col style="width:4.2%"><col style="width:4.2%">
      <col style="width:4.2%"><col style="width:4.2%"><col style="width:4.2%"><col style="width:4.2%">
      <col style="width:4.2%"><col style="width:4.2%"><col style="width:4.2%"><col style="width:4.2%">
      <col style="width:4.2%"><col style="width:4.2%"><col style="width:4.2%"><col style="width:4.2%">
      <col style="width:4.2%"><col style="width:4.2%"><col style="width:4.0%"><col style="width:4.0%">
    </colgroup>
    <tr class="h-hdr">
      <td colspan="5" rowspan="3" class="logo-box b-bot-heavy"><img src="${logoUrl}" alt="FLEX AMERICAS" /></td>
      <td colspan="12" rowspan="3" class="title-main b-bot-heavy">ENTRADA DE PROVEEDORES<br>DE MATERIALES</td>
      <td colspan="3" class="meta-lbl bg-light">Codigo:</td>
      <td colspan="4" class="meta-val center bold">FO-ALM-005</td>
    </tr>
    <tr class="h-hdr">
      <td colspan="3" class="meta-lbl bg-light">Fecha de Emision:</td>
      <td colspan="4" class="meta-val center">24-03-2026</td>
    </tr>
    <tr class="h-hdr">
      <td colspan="3" class="meta-lbl bg-light b-bot-heavy">Folio:</td>
      <td colspan="4" class="folio-val b-bot-heavy">${esc(d.folio)}</td>
    </tr>
    <tr class="h-row">
      <td rowspan="18" class="banda-lateral b-bot-heavy"><span class="banda-texto">VIGILANCIA</span></td>
      <td colspan="6" class="bg-gray">Fecha y hora de entrada:</td>
      <td colspan="6" class="val center">${esc(d.fechaHoraEntrada)}</td>
      <td colspan="4" class="bg-gray">Gate Entry:</td>
      <td colspan="7" class="val center">${esc(d.gateEntry)}</td>
    </tr>
    <tr class="h-row">
      <td colspan="3" class="bg-gray">RGP:</td>
      <td colspan="4" class="val center">${esc(d.rgp)}</td>
      <td colspan="4" class="bg-gray">Ordenes Compra:</td>
      <td colspan="5" class="val center">${esc(d.ordenCompra)}</td>
      <td colspan="3" class="bg-gray">Factura:</td>
      <td colspan="4" class="val center">${esc(d.factura)}</td>
    </tr>
    <tr class="h-row">
      <td colspan="4" class="bg-gray">Tipo de entrada:</td>
      <td colspan="6" class="val center">${esc(d.tipoEntrada)}</td>
      <td colspan="4" class="bg-gray">Num. de Guia:</td>
      <td colspan="9" class="val center">${esc(d.numGuia)}</td>
    </tr>
    <tr class="h-row">
      <td colspan="5" class="bg-gray">Descripcion Vehiculo:</td>
      <td colspan="8" class="val-sm">${esc(d.vehiculoDesc)}</td>
      <td colspan="2" class="bg-gray center">Pzas:</td>
      <td colspan="3" class="val center">${esc(d.piezas)}</td>
      <td colspan="2" class="bg-gray center">Paq:</td>
      <td colspan="3" class="val center">${esc(d.paquetes)}</td>
    </tr>
    <tr class="h-row">
      <td colspan="3" class="bg-gray">Num. Lote:</td>
      <td colspan="5" class="val center">${esc(d.numLote)}</td>
      <td colspan="3" class="bg-gray">Num. Tarja:</td>
      <td colspan="4" class="val center">${esc(d.numTarja)}</td>
      <td colspan="4" class="bg-gray">Num. Complaint:</td>
      <td colspan="4" class="val center">${esc(d.numComplaint)}</td>
    </tr>
    <tr class="h-row">
      <td colspan="4" class="bg-gray">Proveedor:</td>
      <td colspan="10" class="val">${esc(d.proveedor)}</td>
      <td colspan="4" class="bg-gray">Area Destino:</td>
      <td colspan="5" class="val center">${esc(d.areaDestino)}</td>
    </tr>
    <tr class="h-row">
      <td colspan="4" rowspan="2" class="bg-gray">Tipo de Vehiculo:</td>
      <td colspan="2" class="bg-light center bold">Auto</td>
      <td colspan="2" class="bg-light center bold">Camioneta</td>
      <td colspan="2" class="bg-light center bold">Rabon</td>
      <td colspan="2" class="bg-light center bold">Torton</td>
      <td colspan="2" class="bg-light center bold">Trailer</td>
      <td colspan="2" class="bg-light center bold">Plataforma</td>
      <td colspan="3" class="bg-light center bold">Otro:</td>
      <td colspan="4" rowspan="2" class="val-sm center">${esc(d.tipoVehiculoOtro)}</td>
    </tr>
    <tr class="h-row-sm">
      <td colspan="2" class="mark">${esTipoVehiculo(d.tipoVehiculo, "Auto")}</td>
      <td colspan="2" class="mark">${esTipoVehiculo(d.tipoVehiculo, "Camioneta")}</td>
      <td colspan="2" class="mark">${esTipoVehiculo(d.tipoVehiculo, "Rabon") || esTipoVehiculo(d.tipoVehiculo, "Rabón")}</td>
      <td colspan="2" class="mark">${esTipoVehiculo(d.tipoVehiculo, "Torton")}</td>
      <td colspan="2" class="mark">${esTipoVehiculo(d.tipoVehiculo, "Trailer") || esTipoVehiculo(d.tipoVehiculo, "Tráiler")}</td>
      <td colspan="2" class="mark">${esTipoVehiculo(d.tipoVehiculo, "Plataforma")}</td>
      <td colspan="3" class="mark">${esTipoVehiculo(d.tipoVehiculo, "Otro")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="4" class="bg-gray">Nombre del Chofer:</td>
      <td colspan="7" class="val-sm">${esc(d.chofer)}</td>
      <td colspan="4" class="bg-gray">Linea Transporte:</td>
      <td colspan="4" class="val-sm">${esc(d.lineaTransporte)}</td>
      <td colspan="2" class="bg-gray center">Placas:</td>
      <td colspan="2" class="val center">${esc(d.placa)}</td>
    </tr>
    <tr class="h-row">
      <td colspan="4" class="bg-gray">Tipo de Material:</td>
      <td colspan="6" class="val center">${esc(d.tipoMaterial)}</td>
      <td colspan="3" class="bg-gray center">Urgencia:</td>
      <td colspan="3" class="val center">${esc(d.urgencia)}</td>
      <td colspan="3" class="bg-gray center">Usuario:</td>
      <td colspan="4" class="val-sm center">${esc(guardiaEntradaTexto)}</td>
    </tr>
    <tr class="h-row bg-navy center">
      <td colspan="8">MEDIDAS DE SEGURIDAD DEL TRANSPORTE</td>
      <td colspan="1" class="center">SI</td>
      <td colspan="1" class="center">NO</td>
      <td colspan="1" class="center">N.A.</td>
      <td colspan="9">MEDIDAS DE SEGURIDAD DEL OPERADOR</td>
      <td colspan="1" class="center">SI</td>
      <td colspan="1" class="center">NO</td>
      <td colspan="1" class="center">N.A.</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">1. Unidad limpia y libre de plagas / contaminantes</td>
      <td class="mark">${marca(c.transp_limpia, "SI")}</td>
      <td class="mark">${marca(c.transp_limpia, "NO")}</td>
      <td class="mark">${marca(c.transp_limpia, "N.A.")}</td>
      <td colspan="9">1. Porta chaleco reflejante y zapato de seguridad</td>
      <td class="mark">${marca(c.oper_chaleco, "SI")}</td>
      <td class="mark">${marca(c.oper_chaleco, "NO")}</td>
      <td class="mark">${marca(c.oper_chaleco, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">2. Cuenta con extintor vigente y en buen estado</td>
      <td class="mark">${marca(c.transp_extintor, "SI")}</td>
      <td class="mark">${marca(c.transp_extintor, "NO")}</td>
      <td class="mark">${marca(c.transp_extintor, "N.A.")}</td>
      <td colspan="9">2. Presenta identificacion oficial vigente</td>
      <td class="mark">${marca(c.oper_credencial, "SI")}</td>
      <td class="mark">${marca(c.oper_credencial, "NO")}</td>
      <td class="mark">${marca(c.oper_credencial, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">3. Alarma de reversa y luces funcionando</td>
      <td class="mark">${marca(c.transp_reversa, "SI")}</td>
      <td class="mark">${marca(c.transp_reversa, "NO")}</td>
      <td class="mark">${marca(c.transp_reversa, "N.A.")}</td>
      <td colspan="9">3. Licencia de conducir vigente acorde a unidad</td>
      <td class="mark">${marca(c.oper_licencia, "SI")}</td>
      <td class="mark">${marca(c.oper_licencia, "NO")}</td>
      <td class="mark">${marca(c.oper_licencia, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">4. Sin fugas de aceite, combustible o anticongelante</td>
      <td class="mark">${marca(c.transp_fugas, "SI")}</td>
      <td class="mark">${marca(c.transp_fugas, "NO")}</td>
      <td class="mark">${marca(c.transp_fugas, "N.A.")}</td>
      <td colspan="9">4. Poliza de seguro vigente del vehiculo</td>
      <td class="mark">${marca(c.oper_poliza, "SI")}</td>
      <td class="mark">${marca(c.oper_poliza, "NO")}</td>
      <td class="mark">${marca(c.oper_poliza, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">5. Sistema de escape con matachispas / sin humo negro</td>
      <td class="mark">${marca(c.transp_escape, "SI")}</td>
      <td class="mark">${marca(c.transp_escape, "NO")}</td>
      <td class="mark">${marca(c.transp_escape, "N.A.")}</td>
      <td colspan="9">5. Conoce y acepta politicas internas de seguridad</td>
      <td class="mark">${marca(c.oper_politica, "SI")}</td>
      <td class="mark">${marca(c.oper_politica, "NO")}</td>
      <td class="mark">${marca(c.oper_politica, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="5" class="bg-gray">Num. Sellos:</td>
      <td colspan="18" class="val">${esc(d.numSellos)}</td>
    </tr>
    <tr class="h-row-sm">
      <td colspan="23" class="footer-note b-bot-heavy">
        <strong>NOTA VIGILANCIA:</strong> Limite maximo de velocidad 10 km/h en planta y uso obligatorio de calzado de seguridad y chaleco reflejante.
      </td>
    </tr>
    <tr class="h-row bg-navy center">
      <td rowspan="15" class="banda-lateral b-bot-heavy"><span class="banda-texto">ALMACEN</span></td>
      <td colspan="8">RECEPCION DE MATERIALES Y/O SERVICIOS</td>
      <td colspan="1">SI</td>
      <td colspan="1">NO</td>
      <td colspan="1">N.A.</td>
      <td colspan="9">CONDICIONES DEL MATERIAL</td>
      <td colspan="1">SI</td>
      <td colspan="1">NO</td>
      <td colspan="1">N.A.</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">1. Material debidamente identificado (etiqueta/codigo)</td>
      <td class="mark">${marca(c.recep_identificacion, "SI")}</td>
      <td class="mark">${marca(c.recep_identificacion, "NO")}</td>
      <td class="mark">${marca(c.recep_identificacion, "N.A.")}</td>
      <td colspan="9">1. Transporte enlonado o caja cerrada hermetica</td>
      <td class="mark">${marca(c.cond_enlonado, "SI")}</td>
      <td class="mark">${marca(c.cond_enlonado, "NO")}</td>
      <td class="mark">${marca(c.cond_enlonado, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">2. Certificado de calidad / analisis (COA) incluido</td>
      <td class="mark">${marca(c.recep_certificado, "SI")}</td>
      <td class="mark">${marca(c.recep_certificado, "NO")}</td>
      <td class="mark">${marca(c.recep_certificado, "N.A.")}</td>
      <td colspan="9">2. Material limpio, seco y libre de polvo o grasa</td>
      <td class="mark">${marca(c.cond_limpieza, "SI")}</td>
      <td class="mark">${marca(c.cond_limpieza, "NO")}</td>
      <td class="mark">${marca(c.cond_limpieza, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">3. Hoja de seguridad (HDS / SDS) vigente</td>
      <td class="mark">${marca(c.recep_hoja, "SI")}</td>
      <td class="mark">${marca(c.recep_hoja, "NO")}</td>
      <td class="mark">${marca(c.recep_hoja, "N.A.")}</td>
      <td colspan="9">3. Embalaje integro (sin golpes, roturas o derrames)</td>
      <td class="mark">${marca(c.cond_embalaje, "SI")}</td>
      <td class="mark">${marca(c.cond_embalaje, "NO")}</td>
      <td class="mark">${marca(c.cond_embalaje, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">4. Coincide con Orden de Compra y Factura/Remision</td>
      <td class="mark">${marca(c.recep_orden, "SI")}</td>
      <td class="mark">${marca(c.recep_orden, "NO")}</td>
      <td class="mark">${marca(c.recep_orden, "N.A.")}</td>
      <td colspan="9">4. Tarimas de madera con sello fitosanitario HT (NIMF-15)</td>
      <td class="mark">${marca(c.cond_selloHT, "SI")}</td>
      <td class="mark">${marca(c.cond_selloHT, "NO")}</td>
      <td class="mark">${marca(c.cond_selloHT, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">5. Rombo de seguridad / pictogramas SGA visibles</td>
      <td class="mark">${marca(c.recep_rombo, "SI")}</td>
      <td class="mark">${marca(c.recep_rombo, "NO")}</td>
      <td class="mark">${marca(c.recep_rombo, "N.A.")}</td>
      <td colspan="9">5. Estiba y tarima en buen estado estructural</td>
      <td class="mark">${marca(c.cond_tarima, "SI")}</td>
      <td class="mark">${marca(c.cond_tarima, "NO")}</td>
      <td class="mark">${marca(c.cond_tarima, "N.A.")}</td>
    </tr>
    <tr class="h-row bg-gray center">
      <td colspan="23">AREA PARA EVALUACION DE LA UNIDAD / CONTENEDOR (INOCUIDAD Y SEGURIDAD)</td>
    </tr>
    <tr class="h-row bg-navy center">
      <td colspan="8">CRITERIO DE INSPECCION</td>
      <td colspan="1">SI</td>
      <td colspan="1">NO</td>
      <td colspan="1">N.A.</td>
      <td colspan="9">CRITERIO DE INSPECCION</td>
      <td colspan="1">SI</td>
      <td colspan="1">NO</td>
      <td colspan="1">N.A.</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">1. Caja libre de hoyos, grietas o filtraciones de luz</td>
      <td class="mark">${marca(c.hoyos, "SI")}</td>
      <td class="mark">${marca(c.hoyos, "NO")}</td>
      <td class="mark">${marca(c.hoyos, "N.A.")}</td>
      <td colspan="9">4. Libre de material ajeno, astillas, vidrios o plagas</td>
      <td class="mark">${marca(c.materialAjeno, "SI")}</td>
      <td class="mark">${marca(c.materialAjeno, "NO")}</td>
      <td class="mark">${marca(c.materialAjeno, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">2. Piso y paredes secos (libre de agua o humedad)</td>
      <td class="mark">${marca(c.agua, "SI")}</td>
      <td class="mark">${marca(c.agua, "NO")}</td>
      <td class="mark">${marca(c.agua, "N.A.")}</td>
      <td colspan="9">5. Sellos de seguridad intactos y coincidentes con guia</td>
      <td class="mark">${marca(c.sellos, "SI")}</td>
      <td class="mark">${marca(c.sellos, "NO")}</td>
      <td class="mark">${marca(c.sellos, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="8">3. Libre de olores extranos, quimicos o contaminantes</td>
      <td class="mark">${marca(c.olor, "SI")}</td>
      <td class="mark">${marca(c.olor, "NO")}</td>
      <td class="mark">${marca(c.olor, "N.A.")}</td>
      <td colspan="9">6. Se tomo muestra para analisis de Laboratorio / Calidad</td>
      <td class="mark">${marca(c.muestraLab, "SI")}</td>
      <td class="mark">${marca(c.muestraLab, "NO")}</td>
      <td class="mark">${marca(c.muestraLab, "N.A.")}</td>
    </tr>
    <tr class="h-row">
      <td colspan="5" class="bg-gray">Verifica Almacen:</td>
      <td colspan="6" class="val-sm">${esc(d.verificaSalidaNombre)}</td>
      <td colspan="4" class="bg-gray">Fecha/Hora Verif.:</td>
      <td colspan="8" class="val-sm center">${esc(d.fechaVerificacionAlmacen)}</td>
    </tr>
    <tr class="h-sig">
      <td colspan="5" class="bg-gray">Firma Verificacion:</td>
      <td colspan="6" class="val center">${renderFirma(d.firmaVerificacionAlmacen)}</td>
      <td colspan="4" class="bg-gray">Fecha/Hora Salida Alm.:</td>
      <td colspan="8" class="val-sm center">${esc(d.fechaSalida)}</td>
    </tr>
    <tr class="h-sig">
      <td colspan="5" class="bg-gray b-bot-heavy">Autoriza Salida Alm.:</td>
      <td colspan="6" class="val-sm b-bot-heavy">${esc(d.autorizaSalidaNombre)}</td>
      <td colspan="4" class="bg-gray b-bot-heavy">Firma Salida Alm.:</td>
      <td colspan="8" class="val center b-bot-heavy">${renderFirma(d.firmaSalida)}</td>
    </tr>
    <tr class="h-row-sm">
      <td colspan="23" class="footer-note b-bot-heavy">
        <strong>CRITERIO DE ACEPTACION:</strong> Incumplimiento critico en inocuidad o seguridad debe notificarse al Coordinador de Almacen y Calidad antes de descargar.
      </td>
    </tr>
    <tr class="h-row">
      <td rowspan="3" class="banda-lateral"><span class="banda-texto">SALIDA</span></td>
      <td colspan="7" class="bg-gray">Fecha y hora revision unidad vacia:</td>
      <td colspan="16" class="val">${esc(d.fechaHoraRevisionVacio)}</td>
    </tr>
    <tr class="h-row">
      <td colspan="7" class="bg-gray">Nombre Vigilancia (Salida):</td>
      <td colspan="16" class="val">${esc(guardiaSalidaTexto)}</td>
    </tr>
    <tr class="h-sig">
      <td colspan="7" class="bg-gray">Firma Vigilancia / Sello Salida:</td>
      <td colspan="16" class="val center">${renderFirma(d.firmaVigilancia)}</td>
    </tr>
  </table>
</div>
</body>
</html>`;
}

export function imprimirFormatoFO005(
  registro: RegistroFO005Json,
  meta?: MetaImpresionFO005
): void {
  const originUrl = window.location.origin;
  const html = generarHtmlFO005(registro, originUrl, meta);

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const lanzarImpresion = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }
  };

  const imgs = Array.from(doc.querySelectorAll("img"));
  const pendientes = imgs.filter((im) => !im.complete);
  if (pendientes.length > 0) {
    let listos = 0;
    const onDone = () => {
      listos++;
      if (listos >= pendientes.length) setTimeout(lanzarImpresion, 120);
    };
    pendientes.forEach((im) => {
      im.onload = onDone;
      im.onerror = onDone;
    });
  } else {
    setTimeout(lanzarImpresion, 180);
  }
}
