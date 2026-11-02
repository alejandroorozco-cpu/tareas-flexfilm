import { useState, useEffect, useRef } from "react";
import { Download, X, Calculator } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Props = {
  onClose: () => void;
  datosEmpleado: any;
  nombreAutorizado: string; // NUEVO: Nombre de Auth
};

export function ModalSolicitud({ onClose, datosEmpleado, nombreAutorizado }: Props) {
  const [tipo, setTipo] = useState("VACACIONES");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [dias, setDias] = useState<number | "">("");
  const [cubreA, setCubreA] = useState(""); 
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (fechaInicio && fechaFin) {
      const inicio = new Date(fechaInicio + "T12:00:00");
      const fin = new Date(fechaFin + "T12:00:00");
      const diffTime = Math.abs(fin.getTime() - inicio.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      setDias(diffDays);
    } else {
      setDias("");
    }
  }, [fechaInicio, fechaFin]);

  const generarPDF = async () => {
    if (!fechaInicio || !fechaFin || !dias) {
      alert("Por favor, llena las fechas del periodo.");
      return;
    }

    const doc = iframeRef.current?.contentWindow?.document;
    if (!doc) return;

    const setVal = (name: string, val: string) => {
      const input = doc.querySelector(`input[name="${name}"]`) as HTMLInputElement;
      if (input) input.value = val;
    };

    setVal("emp_no", datosEmpleado.numero_empleado || "");
    setVal("emp_name", nombreAutorizado || datosEmpleado.empleado_nombre || "");
    setVal("depto", datosEmpleado.departamento || "");
    
    if (datosEmpleado.fecha_ingreso) {
      const [anio, mes, dia] = datosEmpleado.fecha_ingreso.split("-");
      setVal("ing_dia", dia);
      setVal("ing_mes", mes);
      setVal("ing_anio", anio);
    }

    const hoy = new Date();
    setVal("fecha_dia", String(hoy.getDate()).padStart(2, "0"));
    setVal("fecha_mes", String(hoy.getMonth() + 1).padStart(2, "0"));
    setVal("fecha_anio", String(hoy.getFullYear()));

    const [iniAnio, iniMes, iniDia] = fechaInicio.split("-");
    const [finAnio, finMes, finDia] = fechaFin.split("-");

    setVal("dias", String(dias));
    setVal("f_dia", iniDia);
    setVal("f_mes", iniMes);
    setVal("f_anio", iniAnio);
    setVal("t_dia", finDia);
    setVal("t_mes", finMes);
    setVal("t_anio", finAnio);

    const radios = doc.querySelectorAll('input[name="tipo"]');
    radios.forEach((r: any) => {
      if (r.value === tipo) r.checked = true;
    });

    const writeArea = doc.querySelector('.write .ed');
    if (writeArea) writeArea.textContent = cubreA ? `QuiÃ©n cubre: ${cubreA}` : "";

    // Guardar en la base de datos
    const { error } = await supabase.from("vacaciones_solicitudes").insert({
      empleado_id: datosEmpleado.user_id, // IMPORTANTE: El ID real
      empleado_nombre: datosEmpleado.empleado_nombre,
      numero_empleado: datosEmpleado.numero_empleado,
      departamento: datosEmpleado.departamento,
      tipo: tipo,
      dias: dias,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      comentarios: cubreA,
    });

    if (error) {
      alert("Error al guardar el historial: " + error.message);
      return;
    }

    // Descontar dÃ­as
    if (tipo === "VACACIONES") {
      const nuevosDias = datosEmpleado.dias_actuales - Number(dias);
      await supabase.from("vacaciones_registros")
        .update({ dias_actuales: nuevosDias })
        .eq("id", datosEmpleado.id);
    }

    const style = doc.createElement("style");
    style.innerHTML = `@media print { .bar { display: none !important; } body { margin: 0 !important; } }`;
    doc.head.appendChild(style);

    iframeRef.current?.contentWindow?.focus();
    // Generar PDF (Imprimir) usando un iframe oculto (sin abrir pestaÃ±as)
    try {
      const res = await fetch('/formatoOriginal.html');
      let htmlContent = await res.text();
      
      // Ocultar la barra de herramientas del HTML
      htmlContent = htmlContent.replace('<body>', '<body><style>.bar { display: none !important; }</style>');

      // Crear un iframe invisible
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.bottom = '0';
      iframe.style.right = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) throw new Error("No se pudo crear el iframe");

      doc.open();
      doc.write(htmlContent);
      doc.close();
      
      // Esperar a que cargue y llenar los datos
      setTimeout(() => {
        const hoy = new Date();
        const meses = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
        const [iniAnio, iniMes, iniDia] = fechaInicio.split("-");
        const [finAnio, finMes, finDia] = fechaFin.split("-");
        const [ingAnio, ingMes, ingDia] = (datosEmpleado.fecha_ingreso || '').split("-");

        const setVal = (name: string, val: string) => {
          const input = doc.querySelector(`input[name="${name}"]`) as HTMLInputElement;
          if (input) input.value = val;
        };

        setVal("emp_no", datosEmpleado.numero_empleado || "");
        setVal("emp_name", nombreAutorizado || datosEmpleado.empleado_nombre || "");
        setVal("depto", datosEmpleado.departamento || "");
        
        if (ingAnio && ingMes && ingDia) {
          setVal("ing_dia", ingDia);
          setVal("ing_mes", ingMes);
          setVal("ing_anio", ingAnio);
        }

        setVal("fecha_dia", String(hoy.getDate()).padStart(2, "0"));
        setVal("fecha_mes", String(hoy.getMonth() + 1).padStart(2, "0"));
        setVal("fecha_anio", String(hoy.getFullYear()));

        setVal("dias", String(dias));
        setVal("f_dia", iniDia);
        setVal("f_mes", iniMes);
        setVal("f_anio", iniAnio);
        setVal("t_dia", finDia);
        setVal("t_mes", finMes);
        setVal("t_anio", finAnio);

        const radios = doc.querySelectorAll('input[name="tipo"]');
        radios.forEach((r: any) => {
          if (r.value === tipo) r.checked = true;
        });

        const writeArea = doc.querySelector('.write .ed');
        if (writeArea) writeArea.textContent = cubreA ? `QuiÃ©n cubre: ${cubreA}` : "";

        // Mandar a imprimir el iframe
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        
        // Limpiar el iframe despuÃ©s de imprimir
        setTimeout(() => {
          document.body.removeChild(iframe);
        }, 3000);

      }, 500);

    } catch (error) {
      console.error("Error al cargar el formato:", error);
      alert("Error al generar el PDF.");
    }
    onClose();
    
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md relative my-8">
        
        <div className="p-4 border-b flex justify-between items-center bg-slate-100 rounded-t-lg">
          <h3 className="font-bold text-lg text-slate-800">Generar Solicitud</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-red-600"><X className="w-6 h-6" /></button>
        </div>

        <div className="p-6 flex flex-col gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Tipo de Solicitud</label>
            <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="w-full p-2 border rounded text-sm">
              <option value="VACACIONES">Vacaciones</option>
              <option value="TIEMPO POR TIEMPO">Tiempo por Tiempo</option>
              <option value="PERMISO">Permiso</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Del</label>
              <input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} className="w-full p-2 border rounded text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Al</label>
              <input type="date" value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} className="w-full p-2 border rounded text-sm" />
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 px-3 py-2 rounded text-sm font-bold text-blue-700 flex items-center gap-2">
            <Calculator className="w-4 h-4" /> DÃ­as calculados: {dias !== "" ? dias : 0}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Â¿QuiÃ©n te cubrirÃ¡? (Opcional)</label>
            <input type="text" value={cubreA} onChange={(e) => setCubreA(e.target.value)} placeholder="Ej. Juan PÃ©rez" className="w-full p-2 border rounded text-sm" />
          </div>

          <button onClick={generarPDF} className="mt-4 flex justify-center items-center gap-2 bg-blue-600 text-white px-4 py-3 rounded-md hover:bg-blue-700 font-bold transition-colors">
            <Download className="w-5 h-5" /> Generar PDF y Guardar
          </button>
        </div>

      </div>
      
      <iframe
        ref={iframeRef}
        src="/src/features/vacaciones/formatoOriginal.html"
        style={{ display: "none", width: "8.5in", height: "11in" }}
        title="Generador Oculto"
        sandbox="allow-same-origin allow-scripts allow-modals"
      />
    </div>
  );
}

