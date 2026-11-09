import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2, Printer, Loader2, FileText, Plus, Pencil, Check, X, Settings2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/authStore";

interface Material {
  id: number;
  codigo: string;
  nombre_comun: string;
  unidad: string;
  precio: number;
}

interface TicketLinea {
  id_temp: string;
  codigo: string;
  descripcion: string;
  cantidad: string;
  unidad: string;
  peso_neto: string;
  peso_bruto: string;
  ticket_no: string;
}

export function PaginaScrap() {
  const { usuario } = useAuthStore();
  const [vista, setVista] = useState<"formulario" | "catalogo">("formulario");

  // ============ ESTADOS DEL FORMULARIO ============
  const [imprimiendo, setImprimiendo] = useState(false);
  const [materiales, setMateriales] = useState<Material[]>([]);
  
  const [cajas, setCajas] = useState(["1", "2", "3", "4"]);
  const [placas, setPlacas] = useState(["2WP009A", "WC9635C", "WS5041C"]);
  const [conductores, setConductores] = useState(["GABRIEL ENRIQUEZ", "ADRIAN OSORIO"]);

  // Datos generales de la remisión (sin tickets)
  const [datos, setDatos] = useState({
    fecha: new Date().toLocaleDateString("es-MX"),
    formato: "FO-LOG-005",
    remision_no: "",
    embarcador_nombre: "Flex Américas",
    embarcador_direccion: "De los Ríos 5680 Zona Puerto Industrial, Altamira, Tamaulipas 89603",
    embarcador_clave: "FAM 071113 UD3",
    consignatario_nombre: "Residuos Industriales Mexicanos SA de CV",
    consignatario_direccion: "Vista Boulevard 220 Col. Linda Vista Guadalupe, N.L. C.P. 67130",
    linea_transporte: "Reciclados del puerto",
    caja_no: "1",
    sello_no: "",
    placas_caja: "2WP009A",
    conductor: "GABRIEL ENRIQUEZ",
    visto_bueno_seguridad: "Security Deparment",
    visto_bueno_carga: "MARCOS RANGEL",
    observaciones: "",
    sello_destinatario: "Sello del Destinatario"
  });

  // 🔥 NUEVO: Lista de tickets (líneas de mercancía)
  const [lineas, setLineas] = useState<TicketLinea[]>([
    { id_temp: "1", codigo: "", descripcion: "", cantidad: "", unidad: "EA", peso_neto: "", peso_bruto: "", ticket_no: "" }
  ]);

  // ============ ESTADOS DEL CATÁLOGO ============
  const [nuevoMaterial, setNuevoMaterial] = useState({ codigo: "", nombre_comun: "", unidad: "KG", precio: "" });
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Material | null>(null);

  // ============ LÓGICA ============
  async function cargarMateriales() {
    const { data } = await supabase.from("scrap_materiales").select("*").order("nombre_comun");
    if (data) setMateriales(data);
  }

  useEffect(() => { cargarMateriales(); }, []);

  // Calcular Folio
  useEffect(() => {
    async function calcularFolio() {
      const hoy = new Date();
      const dia = String(hoy.getDate()).padStart(2, "0");
      const mes = String(hoy.getMonth() + 1).padStart(2, "0");
      const anio = String(hoy.getFullYear()).slice(-2);
      const fechaStr = `${dia}${mes}${anio}`;

      const inicioDia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).toISOString();
      const { count } = await supabase.from("scrap_remisiones").select("*", { count: "exact", head: true }).gte("creado_en", inicioDia);
      
      const consecutivo = String((count || 0) + 1).padStart(2, "0");
      setDatos(prev => ({ ...prev, remision_no: `${consecutivo}${fechaStr}` }));
    }
    if (vista === "formulario") calcularFolio();
  }, [vista]);

  // Calcular Totales
  const pesoNetoTotal = lineas.reduce((sum, l) => sum + (Number(l.peso_neto) || 0), 0);
  const pesoBrutoTotal = lineas.reduce((sum, l) => sum + (Number(l.peso_bruto) || 0), 0);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    const { name, value } = e.target;
    setDatos(prev => ({ ...prev, [name]: value }));
  }

  function handleLineaChange(index: number, field: keyof TicketLinea, value: string) {
    const nuevas = [...lineas];
    nuevas[index] = { ...nuevas[index], [field]: value };
    
    // Autocompletar si cambia el código
    if (field === "codigo") {
      const mat = materiales.find(m => m.codigo === value);
      if (mat) {
        nuevas[index].descripcion = mat.nombre_comun;
        nuevas[index].unidad = mat.unidad;
      }
    }
    setLineas(nuevas);
  }

  function agregarLinea() {
    setLineas([...lineas, { id_temp: Date.now().toString(), codigo: "", descripcion: "", cantidad: "", unidad: "EA", peso_neto: "", peso_bruto: "", ticket_no: "" }]);
  }

  function eliminarLinea(index: number) {
    if (lineas.length === 1) return;
    setLineas(lineas.filter((_, i) => i !== index));
  }

  function agregarOpcion(campo: "caja_no" | "placas_caja" | "conductor", valor: string) {
    if (!valor.trim()) return;
    if (campo === "caja_no") setCajas([...cajas, valor]);
    if (campo === "placas_caja") setPlacas([...placas, valor]);
    if (campo === "conductor") setConductores([...conductores, valor]);
    setDatos(prev => ({ ...prev, [campo]: valor }));
    toast.success("Opción agregada");
  }

  async function guardarYImprimir() {
    if (lineas.some(l => !l.codigo || !l.ticket_no)) {
      toast.error("Todos los tickets deben tener Código y No. de Ticket");
      return;
    }
    
    setImprimiendo(true);
    try {
      // 1. Guardar Remisión
      const { data: remision, error: dbError } = await supabase.from("scrap_remisiones").insert({
        remision_no: datos.remision_no, fecha: new Date().toISOString(),
        codigo: lineas[0].codigo, // Usamos el primero como referencia
        descripcion: lineas[0].descripcion,
        cantidad: lineas.reduce((sum, l) => sum + (Number(l.cantidad) || 0), 0),
        unidad: lineas[0].unidad,
        peso_neto: pesoNetoTotal, peso_bruto: pesoBrutoTotal,
        peso_neto_total: pesoNetoTotal, peso_bruto_total: pesoBrutoTotal,
        caja_no: datos.caja_no, placas_caja: datos.placas_caja, conductor: datos.conductor, 
        observaciones: datos.observaciones, creado_por: usuario?.email
      }).select().single();

      if (dbError) throw dbError;

      // 2. Guardar los Tickets
      const ticketsInsert = lineas.map(l => ({
        remision_id: remision.id,
        ticket_no: l.ticket_no, codigo: l.codigo, descripcion: l.descripcion,
        cantidad: Number(l.cantidad) || 0, unidad: l.unidad,
        peso_neto: Number(l.peso_neto) || 0, peso_bruto: Number(l.peso_bruto) || 0
      }));

      const { error: ticketError } = await supabase.from("scrap_tickets").insert(ticketsInsert);
      if (ticketError) throw ticketError;

      // 3. Imprimir (Preparar HTML)
      const response = await fetch("/remision_template.html");
      let html = await response.text();

      // Reemplazos básicos
      html = html.replace(/05\/11\/2026/g, datos.fecha);
      html = html.replace(/03051126/g, datos.remision_no);
      html = html.replace(/2WP009A/gi, datos.placas_caja);
      html = html.replace(/GABRIEL ENRIQUEZ/gi, datos.conductor);
      
      // Para los totales
      html = html.replace(/1,680\.00/g, pesoNetoTotal.toFixed(2));
      html = html.replace(/8,040\.00/g, pesoBrutoTotal.toFixed(2));

      // 🔥 Inyectar la lista de tickets dinámicamente usando JS en el iframe
      // Buscamos el contenedor donde van los tickets y lo reemplazamos
      const scriptInyeccion = `
        <script>
          window.onload = function() {
            // Aquí creamos el HTML de los tickets
            var ticketsHtml = '';
            var tickets = ${JSON.stringify(lineas)};
            tickets.forEach(function(t) {
              ticketsHtml += '<div style="border-bottom: 1px solid #ccc; padding: 5px 0; display: flex; justify-content: space-between;">' +
                             '<span><b>Ticket:</b> ' + t.ticket_no + '</span>' +
                             '<span><b>Code:</b> ' + t.codigo + '</span>' +
                             '<span><b>Cant:</b> ' + t.cantidad + ' ' + t.unidad + '</span>' +
                             '<span><b>P. Neto:</b> ' + t.peso_neto + ' Kg</span>' +
                             '<span><b>P. Bruto:</b> ' + t.peso_bruto + ' Kg</span>' +
                             '</div>';
            });
            
            // Buscar el elemento "Mercancía Contenida en el embarque:" y agregar los tickets debajo
            var el = document.querySelector('.box-body');
            if(el) el.innerHTML = ticketsHtml;
          };
        </script>
      `;
      html = html.replace('</body>', scriptInyeccion + '</body>');

      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed"; iframe.style.width = "0"; iframe.style.height = "0"; iframe.style.border = "none";
      document.body.appendChild(iframe);
      const doc = iframe.contentWindow?.document;
      if (!doc) throw new Error("No se pudo crear el iframe");
      doc.open(); doc.write(html); doc.close();

      setTimeout(() => {
        iframe.contentWindow?.focus(); iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 3000);
        setImprimiendo(false);
      }, 800); // Damos más tiempo para que corra el script inyectado

    } catch (e: any) {
      toast.error("Error: " + e.message);
      setImprimiendo(false);
    }
  }

  // ============ CRUD CATÁLOGO (Se mantiene igual) ============
  async function agregarMaterial() {
    if (!nuevoMaterial.codigo || !nuevoMaterial.nombre_comun) { toast.error("Código y Nombre son obligatorios"); return; }
    const { error } = await supabase.from("scrap_materiales").insert({
      codigo: nuevoMaterial.codigo.toUpperCase().trim(), nombre_comun: nuevoMaterial.nombre_comun.trim(),
      unidad: nuevoMaterial.unidad, precio: Number(nuevoMaterial.precio) || 0
    });
    if (error) { toast.error("Error: " + error.message); } else {
      toast.success("Material agregado"); setNuevoMaterial({ codigo: "", nombre_comun: "", unidad: "KG", precio: "" }); cargarMateriales();
    }
  }
  async function guardarEdicion() {
    if (!editForm) return;
    const { error } = await supabase.from("scrap_materiales").update({
      codigo: editForm.codigo.toUpperCase().trim(), nombre_comun: editForm.nombre_comun.trim(),
      unidad: editForm.unidad, precio: Number(editForm.precio) || 0
    }).eq("id", editForm.id);
    if (error) { toast.error("Error: " + error.message); } else { toast.success("Actualizado"); setEditandoId(null); setEditForm(null); cargarMateriales(); }
  }
  async function eliminarMaterial(id: number) {
    if (!confirm("¿Eliminar material?")) return;
    const { error } = await supabase.from("scrap_materiales").delete().eq("id", id);
    if (error) { toast.error("Error: " + error.message); } else { toast.success("Eliminado"); cargarMateriales(); }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1200px] mx-auto pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Trash2 className="w-8 h-8 text-slate-400" /> Módulo Scrap
          </h1>
        </div>
        <div className="flex bg-slate-200 p-1 rounded-lg">
          <button onClick={() => setVista("formulario")} className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors ${vista === "formulario" ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"}`}>
            <FileText className="w-4 h-4 inline mr-2"/> Nueva Remisión
          </button>
          <button onClick={() => setVista("catalogo")} className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors ${vista === "catalogo" ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"}`}>
            <Settings2 className="w-4 h-4 inline mr-2"/> Catálogo
          </button>
        </div>
      </div>

      {/* VISTA FORMULARIO */}
      {vista === "formulario" && (
        <>
          <div className="flex justify-between items-center bg-blue-50 border border-blue-200 p-4 rounded-xl">
            <div>
              <p className="text-sm text-blue-900 font-semibold">Folio a generar:</p>
              <p className="text-2xl font-bold text-brand">{datos.remision_no || "..."}</p>
            </div>
            <button onClick={guardarYImprimir} disabled={imprimiendo} className="flex items-center gap-2 px-6 py-3 rounded-xl bg-brand text-white font-bold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50">
              {imprimiendo ? <Loader2 className="w-5 h-5 animate-spin" /> : <Printer className="w-5 h-5" />}
              Guardar e Imprimir
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-sm">
            
            {/* TICKETS */}
            <div>
              <div className="flex justify-between items-center mb-3">
                <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider">🎫 Tickets de la Remisión</h2>
                <button onClick={agregarLinea} className="text-xs font-bold text-brand bg-brand/10 px-3 py-1.5 rounded-lg hover:bg-brand/20 flex items-center gap-1">
                  <Plus className="w-3 h-3"/> Agregar Ticket
                </button>
              </div>
              
              <div className="space-y-3">
                {lineas.map((linea, index) => (
                  <div key={linea.id_temp} className="grid grid-cols-1 md:grid-cols-12 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200 items-end">
                    
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Ticket *</label>
                      <input type="text" value={linea.ticket_no} onChange={(e) => handleLineaChange(index, "ticket_no", e.target.value)} placeholder="Ej. 12345" className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded" />
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Código *</label>
                      <select value={linea.codigo} onChange={(e) => handleLineaChange(index, "codigo", e.target.value)} className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded">
                        <option value="">Selecciona...</option>
                        {materiales.map((m, i) => <option key={i} value={m.codigo}>{m.codigo}</option>)}
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Cantidad</label>
                      <input type="number" value={linea.cantidad} onChange={(e) => handleLineaChange(index, "cantidad", e.target.value)} placeholder="0" className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded" />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Peso Neto (Kg)</label>
                      <input type="number" value={linea.peso_neto} onChange={(e) => handleLineaChange(index, "peso_neto", e.target.value)} placeholder="0" className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded" />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Peso Bruto (Kg)</label>
                      <input type="number" value={linea.peso_bruto} onChange={(e) => handleLineaChange(index, "peso_bruto", e.target.value)} placeholder="0" className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded" />
                    </div>

                    <div className="md:col-span-1 flex justify-center pb-1">
                      <button onClick={() => eliminarLinea(index)} disabled={lineas.length === 1} className="p-1.5 text-red-500 hover:bg-red-50 rounded disabled:opacity-30"><Trash2 className="w-4 h-4"/></button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Totales */}
              <div className="flex justify-end gap-6 mt-4 pr-2">
                <div className="text-right">
                  <p className="text-xs text-slate-500 font-semibold">Peso Neto Total</p>
                  <p className="text-lg font-bold text-brand">{pesoNetoTotal.toFixed(2)} Kg</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500 font-semibold">Peso Bruto Total</p>
                  <p className="text-lg font-bold text-brand">{pesoBrutoTotal.toFixed(2)} Kg</p>
                </div>
              </div>
            </div>

            {/* TRANSPORTE */}
            <div>
              <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3">🚚 Transporte</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Caja No.</label>
                  <select name="caja_no" value={datos.caja_no} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                    {cajas.map((c, i) => <option key={i} value={c}>{c}</option>)}
                  </select>
                  <button onClick={() => { const val = prompt("Nueva Caja:"); if(val) agregarOpcion("caja_no", val); }} className="text-[10px] text-brand mt-1 flex items-center gap-1 hover:underline"><Plus className="w-3 h-3"/> Nueva caja</button>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Placas Caja</label>
                  <select name="placas_caja" value={datos.placas_caja} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                    {placas.map((p, i) => <option key={i} value={p}>{p}</option>)}
                  </select>
                  <button onClick={() => { const val = prompt("Nuevas Placas:"); if(val) agregarOpcion("placas_caja", val); }} className="text-[10px] text-brand mt-1 flex items-center gap-1 hover:underline"><Plus className="w-3 h-3"/> Nuevas placas</button>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Conductor</label>
                  <select name="conductor" value={datos.conductor} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                    {conductores.map((c, i) => <option key={i} value={c}>{c}</option>)}
                  </select>
                  <button onClick={() => { const val = prompt("Nuevo Conductor:"); if(val) agregarOpcion("conductor", val); }} className="text-[10px] text-brand mt-1 flex items-center gap-1 hover:underline"><Plus className="w-3 h-3"/> Nuevo conductor</button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Observaciones</label>
              <textarea name="observaciones" rows={2} value={datos.observaciones} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg resize-none" />
            </div>
          </div>
        </>
      )}

      {/* VISTA CATÁLOGO */}
      {vista === "catalogo" && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3">➕ Agregar Nuevo Material</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Código</label>
                <input type="text" value={nuevoMaterial.codigo} onChange={(e) => setNuevoMaterial({...nuevoMaterial, codigo: e.target.value.toUpperCase()})} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre Común</label>
                <input type="text" value={nuevoMaterial.nombre_comun} onChange={(e) => setNuevoMaterial({...nuevoMaterial, nombre_comun: e.target.value})} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Unidad</label>
                <select value={nuevoMaterial.unidad} onChange={(e) => setNuevoMaterial({...nuevoMaterial, unidad: e.target.value})} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="KG">KG</option><option value="PIEZA">PIEZA</option><option value="EA">EA</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Precio</label>
                <input type="number" value={nuevoMaterial.precio} onChange={(e) => setNuevoMaterial({...nuevoMaterial, precio: e.target.value})} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div className="md:col-span-4 flex justify-end">
                <button onClick={agregarMaterial} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700"><Plus className="w-4 h-4"/> Guardar</button>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Código</th><th className="px-4 py-3">Nombre Común</th><th className="px-4 py-3">Unidad</th><th className="px-4 py-3 text-right">Precio</th><th className="px-4 py-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materiales.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    {editandoId === m.id && editForm ? (
                      <>
                        <td className="px-4 py-2"><input type="text" value={editForm.codigo} onChange={(e) => setEditForm({...editForm, codigo: e.target.value.toUpperCase()})} className="w-full p-1 border rounded text-sm" /></td>
                        <td className="px-4 py-2"><input type="text" value={editForm.nombre_comun} onChange={(e) => setEditForm({...editForm, nombre_comun: e.target.value})} className="w-full p-1 border rounded text-sm" /></td>
                        <td className="px-4 py-2"><select value={editForm.unidad} onChange={(e) => setEditForm({...editForm, unidad: e.target.value})} className="w-full p-1 border rounded text-sm"><option value="KG">KG</option><option value="PIEZA">PIEZA</option><option value="EA">EA</option></select></td>
                        <td className="px-4 py-2"><input type="number" value={editForm.precio} onChange={(e) => setEditForm({...editForm, precio: Number(e.target.value)})} className="w-full p-1 border rounded text-right text-sm" /></td>
                        <td className="px-4 py-2 flex justify-center gap-2">
                          <button onClick={guardarEdicion} className="p-1.5 bg-green-100 text-green-700 rounded hover:bg-green-200"><Check className="w-4 h-4"/></button>
                          <button onClick={() => { setEditandoId(null); setEditForm(null); }} className="p-1.5 bg-slate-100 text-slate-600 rounded hover:bg-slate-200"><X className="w-4 h-4"/></button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-3 font-mono font-semibold text-brand">{m.codigo}</td>
                        <td className="px-4 py-3">{m.nombre_comun}</td>
                        <td className="px-4 py-3 text-slate-500">{m.unidad}</td>
                        <td className="px-4 py-3 text-right font-semibold">${m.precio.toFixed(2)}</td>
                        <td className="px-4 py-3 flex justify-center gap-2">
                          <button onClick={() => { setEditandoId(m.id); setEditForm(m); }} className="p-1.5 bg-blue-100 text-blue-700 rounded hover:bg-blue-200"><Pencil className="w-4 h-4"/></button>
                          <button onClick={() => eliminarMaterial(m.id)} className="p-1.5 bg-red-100 text-red-700 rounded hover:bg-red-200"><Trash2 className="w-4 h-4"/></button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
