import { toast } from "sonner";
import { useState, useEffect } from "react";
import { Download, X, Calculator } from "lucide-react";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { supabase } from "@/lib/supabase";

type Props = { onClose: () => void; datosEmpleado: any; nombreAutorizado: string; opcionesCobertura?: string[]; };

type TramoSolicitud = {
  fechaInicio: string;
  fechaFin: string;
  dias: number;
};

function formatearFechaISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function calcularTramosCentral(inicioStr: string, finStr: string): TramoSolicitud[] {
  const inicio = new Date(inicioStr + "T12:00:00");
  const fin = new Date(finStr + "T12:00:00");
  if (fin < inicio) return [];

  const tramos: TramoSolicitud[] = [];
  let tramoInicio: Date | null = null;
  let tramoFin: Date | null = null;
  let diasTramo = 0;

  const cursor = new Date(inicio);
  while (cursor <= fin) {
    const diaSemana = cursor.getDay(); // 0 = Dom, 6 = Sáb
    if (diaSemana >= 1 && diaSemana <= 5) {
      if (!tramoInicio) tramoInicio = new Date(cursor);
      tramoFin = new Date(cursor);
      diasTramo++;
    } else if (tramoInicio && tramoFin) {
      tramos.push({
        fechaInicio: formatearFechaISO(tramoInicio),
        fechaFin: formatearFechaISO(tramoFin),
        dias: diasTramo,
      });
      tramoInicio = null;
      tramoFin = null;
      diasTramo = 0;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  if (tramoInicio && tramoFin && diasTramo > 0) {
    tramos.push({
      fechaInicio: formatearFechaISO(tramoInicio),
      fechaFin: formatearFechaISO(tramoFin),
      dias: diasTramo,
    });
  }

  return tramos;
}

export async function imprimirFormatoSolicitud(params: {
  numeroEmpleado?: string;
  nombreEmpleado: string;
  departamento?: string;
  fechaIngreso?: string;
  tipo: string;
  dias: number | string;
  fechaInicio: string;
  fechaFin: string;
  cubreA?: string;
}) {
  try {
    const res = await fetch('/formatoOriginal.html');
    let htmlContent = await res.text();
    htmlContent = htmlContent.replace('<body>', '<body><style>.bar { display: none !important; }</style>');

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

    await new Promise<void>((resolve) => {
      setTimeout(() => {
        const hoy = new Date();
        const [iniAnio, iniMes, iniDia] = (params.fechaInicio || '').split("-");
        const [finAnio, finMes, finDia] = (params.fechaFin || '').split("-");
        const [ingAnio, ingMes, ingDia] = (params.fechaIngreso || '').split("-");

        const setVal = (name: string, val: string) => {
          const input = doc.querySelector(`input[name="${name}"]`) as HTMLInputElement;
          if (input) input.value = val;
        };

        setVal("emp_no", params.numeroEmpleado || "");
        setVal("emp_name", params.nombreEmpleado || "");
        setVal("depto", params.departamento || "");

        if (ingAnio && ingMes && ingDia) {
          setVal("ing_dia", ingDia);
          setVal("ing_mes", ingMes);
          setVal("ing_anio", ingAnio);
        }

        setVal("fecha_dia", String(hoy.getDate()).padStart(2, "0"));
        setVal("fecha_mes", String(hoy.getMonth() + 1).padStart(2, "0"));
        setVal("fecha_anio", String(hoy.getFullYear()));

        setVal("dias", String(params.dias));
        if (iniDia) { setVal("f_dia", iniDia); setVal("f_mes", iniMes); setVal("f_anio", iniAnio); }
        if (finDia) { setVal("t_dia", finDia); setVal("t_mes", finMes); setVal("t_anio", finAnio); }

        const radios = doc.querySelectorAll('input[name="tipo"]');
        radios.forEach((r: any) => {
          if (r.value === params.tipo) r.checked = true;
        });

        const writeArea = doc.querySelector('.write .ed');
        if (writeArea) writeArea.textContent = params.cubreA ? `Quién cubre: ${params.cubreA}` : "";

        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();

        setTimeout(() => {
          if (document.body.contains(iframe)) document.body.removeChild(iframe);
        }, 3000);

        resolve();
      }, 500);
    });
  } catch (error) {
    console.error("Error al cargar el formato:", error);
    toast.error("Error al generar el PDF.");
  }
}

export function ModalSolicitud({ onClose, datosEmpleado, nombreAutorizado, opcionesCobertura = [] }: Props) {
  const [tipo, setTipo] = useState("VACACIONES");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [dias, setDias] = useState<number | "">("");
  const [cubreA, setCubreA] = useState("");
  const [filtroCobertura, setFiltroCobertura] = useState("");
  const [personaArrastrada, setPersonaArrastrada] = useState<string | null>(null);
  const [sobreZonaCobertura, setSobreZonaCobertura] = useState(false);

const [usuariosFallback, setUsuariosFallback] = useState<string[]>([]);

  useEffect(() => {
    if (opcionesCobertura && opcionesCobertura.length > 0) return;
    let activo = true;
    (async () => {
      try {
        const nombres = new Set<string>();
        const snapUsers = await getDocs(collection(db, "users"));
        snapUsers.docs.forEach((d) => {
          const data: any = d.data();
          const nom = String(data?.nombre || data?.displayName || "").trim();
          if (nom) nombres.add(nom);
        });
        const { data: regsVac } = await supabase
          .from("vacaciones_registros")
          .select("empleado_nombre");
        (regsVac || []).forEach((r: any) => {
          const nom = String(r?.empleado_nombre || "").trim();
          if (nom) nombres.add(nom);
        });
        if (activo) setUsuariosFallback(Array.from(nombres));
      } catch {
        // Ignorar si no hay permisos o red en fallback
      }
    })();
    return () => {
      activo = false;
    };
  }, [opcionesCobertura]);
  const baseCobertura = (opcionesCobertura && opcionesCobertura.length > 0) ? opcionesCobertura : usuariosFallback;
  const personasCandidatas: string[] = Array.from(
    new Set(
      (baseCobertura ?? [])
        .map((n: string): string => (n || "").trim())
        .filter((n: string): boolean => {
          if (!n) return false;
          const actualNorm = String(datosEmpleado?.empleado_nombre || "").trim().toLowerCase();
          return n.toLowerCase() !== actualNorm;
        })
    )
  ).sort((a: string, b: string): number => a.localeCompare(b, "es"));

  const seleccionadosCobertura: string[] = cubreA
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean);

  const agregarPersonaCobertura = (persona: string) => {
    const limpia = persona.trim();
    if (!limpia) return;
    const yaEsta = seleccionadosCobertura.some(
      (p: string) => p.toLowerCase() === limpia.toLowerCase()
    );
    if (yaEsta) return;
    setCubreA([...seleccionadosCobertura, limpia].join(", "));
  };

  const quitarPersonaCobertura = (persona: string) => {
    const siguiente = seleccionadosCobertura.filter(
      (p: string) => p.toLowerCase() !== persona.trim().toLowerCase()
    );
    setCubreA(siguiente.join(", "));
  };

  const personasDisponiblesLista = personasCandidatas.filter((persona: string) => {
    const noElegida = !seleccionadosCobertura.some(
      (p: string) => p.toLowerCase() === persona.toLowerCase()
    );
    const coincideBusqueda = persona
      .toLowerCase()
      .includes(filtroCobertura.trim().toLowerCase());
    return noElegida && coincideBusqueda;
  });
  const [turnoEmpleado, setTurnoEmpleado] = useState<string>(datosEmpleado.turno || "");
  const [tramos, setTramos] = useState<TramoSolicitud[]>([]);
  const [guardando, setGuardando] = useState(false);

  const esCentral = turnoEmpleado.toLowerCase().includes("central");

  useEffect(() => {
    const cargarTurnoOficial = async () => {
      if (datosEmpleado.turno) {
        setTurnoEmpleado(datosEmpleado.turno);
        return;
      }
      if (!datosEmpleado.user_id) return;
      try {
        const snap = await getDoc(doc(db, "users", datosEmpleado.user_id));
        if (snap.exists()) {
          const data = snap.data();
          if (data?.turno) setTurnoEmpleado(String(data.turno));
        }
      } catch (e) {
        console.error("Error al obtener turno del usuario:", e);
      }
    };
    cargarTurnoOficial();
  }, [datosEmpleado]);

  useEffect(() => {
    if (fechaInicio && fechaFin) {
      const inicio = new Date(fechaInicio + "T12:00:00");
      const fin = new Date(fechaFin + "T12:00:00");
      if (fin < inicio) {
        setDias("");
        setTramos([]);
        return;
      }

      if (esCentral) {
        const listaTramos = calcularTramosCentral(fechaInicio, fechaFin);
        setTramos(listaTramos);
        const totalHabiles = listaTramos.reduce((acc, t) => acc + t.dias, 0);
        setDias(totalHabiles);
      } else {
        const diffTime = Math.abs(fin.getTime() - inicio.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
        setDias(diffDays);
        setTramos([{ fechaInicio, fechaFin, dias: diffDays }]);
      }
    } else {
      setDias("");
      setTramos([]);
    }
  }, [fechaInicio, fechaFin, esCentral]);

  const generarPDF = async () => {
    if (!fechaInicio || !fechaFin || !dias || tramos.length === 0) {
      toast.warning("Por favor, llena correctamente las fechas del periodo.");
      return;
    }

    setGuardando(true);

    const filasInsertar = tramos.map((t) => ({
      empleado_id: datosEmpleado.user_id,
      empleado_nombre: datosEmpleado.empleado_nombre,
      numero_empleado: datosEmpleado.numero_empleado,
      departamento: datosEmpleado.departamento,
      tipo: tipo,
      dias: t.dias,
      fecha_inicio: t.fechaInicio,
      fecha_fin: t.fechaFin,
      comentarios: cubreA,
      estatus: "ACTIVA",
    }));

    const { error } = await supabase.from("vacaciones_solicitudes").insert(filasInsertar);

    if (error) {
      setGuardando(false);
      toast.error("Error al guardar el historial: " + error.message);
      return;
    }

    if (tipo === "VACACIONES") {
      const nuevosDias = Number(datosEmpleado.dias_actuales) - Number(dias);
      await supabase
        .from("vacaciones_registros")
        .update({ dias_actuales: nuevosDias })
        .eq("id", datosEmpleado.id);
    }

    for (let i = 0; i < tramos.length; i++) {
      const t = tramos[i];
      await imprimirFormatoSolicitud({
        numeroEmpleado: datosEmpleado.numero_empleado,
        nombreEmpleado: nombreAutorizado || datosEmpleado.empleado_nombre,
        departamento: datosEmpleado.departamento,
        fechaIngreso: datosEmpleado.fecha_ingreso,
        tipo: tipo,
        dias: t.dias,
        fechaInicio: t.fechaInicio,
        fechaFin: t.fechaFin,
        cubreA: cubreA,
      });
    }

    setGuardando(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md relative my-8">
        <div className="p-4 border-b flex justify-between items-center bg-slate-100 rounded-t-lg">
          <div>
            <h3 className="font-bold text-lg text-slate-800">Generar Solicitud</h3>
            {esCentral && (
              <span className="inline-block text-xs bg-indigo-100 text-indigo-700 font-semibold px-2 py-0.5 rounded mt-0.5">
                Turno Central (Lunes a Viernes)
              </span>
            )}
          </div>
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

          <div className="bg-blue-50 border border-blue-200 px-3 py-2 rounded text-sm font-bold text-blue-700 flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4" /> Días calculados: {dias !== "" ? dias : 0}
            </div>
            {esCentral && tramos.length > 1 && (
              <div className="text-xs font-normal text-indigo-800 bg-indigo-50 border border-indigo-200 rounded p-2 mt-1">
                <strong>Se generarán {tramos.length} formatos (excluye Sáb/Dom):</strong>
                <ul className="list-disc pl-4 mt-1 space-y-0.5">
                  {tramos.map((t, idx) => (
                    <li key={idx}>
                      Formato {idx + 1}: {t.fechaInicio} al {t.fechaFin} ({t.dias} día{t.dias > 1 ? "s" : ""})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setSobreZonaCobertura(true);
            }}
            onDragLeave={() => setSobreZonaCobertura(false)}
            onDrop={(e) => {
              e.preventDefault();
              setSobreZonaCobertura(false);
              const nombreDrop =
                personaArrastrada || e.dataTransfer.getData("text/plain") || "";
              if (nombreDrop) agregarPersonaCobertura(nombreDrop);
              setPersonaArrastrada(null);
            }}
            className={`rounded-lg border p-2.5 transition-colors ${
              sobreZonaCobertura
                ? "border-blue-500 bg-blue-50/70"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-sm font-medium">
                ¿Quién te cubrirá? (Arrastra o selecciona · Múltiple)
              </label>
              {seleccionadosCobertura.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCubreA("")}
                  className="text-xs text-red-600 hover:underline"
                >
                  Limpiar ({seleccionadosCobertura.length})
                </button>
              )}
            </div>

            <div className="min-h-[44px] rounded-md border border-dashed border-blue-300 bg-blue-50/40 p-2 mb-2">
              <div className="text-[11px] font-semibold text-blue-800 mb-1">
                Personas asignadas para cubrir (suelta aquí o haz clic en la lista):
              </div>
              {seleccionadosCobertura.length === 0 ? (
                <div className="text-xs text-slate-400">
                  Arrastra usuarios aquí o haz clic para agregar uno o varios
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {seleccionadosCobertura.map((persona: string) => (
                    <span
                      key={persona}
                      draggable
                      onDragStart={(e) => {
                        setPersonaArrastrada(persona);
                        e.dataTransfer.setData("text/plain", persona);
                      }}
                      onDragEnd={() => setPersonaArrastrada(null)}
                      className="inline-flex items-center gap-1.5 bg-blue-600 text-white text-xs font-semibold px-2.5 py-1 rounded-full cursor-grab active:cursor-grabbing"
                    >
                      <span>⋮⋮ {persona}</span>
                      <button
                        type="button"
                        onClick={() => quitarPersonaCobertura(persona)}
                        className="hover:text-red-200 font-bold"
                        title="Quitar"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {personasCandidatas.length > 0 && (
              <div className="mb-2 border rounded-lg p-2 bg-slate-50">
                <input
                  type="text"
                  value={filtroCobertura}
                  onChange={(e) => setFiltroCobertura(e.target.value)}
                  placeholder="Buscar usuario para arrastrar o agregar..."
                  className="w-full p-1.5 mb-1.5 border rounded bg-white text-xs"
                />
                <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                  {personasDisponiblesLista.length === 0 ? (
                    <div className="text-xs text-slate-400 py-1 px-1">
                      No hay más usuarios disponibles con ese filtro
                    </div>
                  ) : (
                    personasDisponiblesLista.map((persona: string) => (
                      <div
                        key={persona}
                        draggable
                        onDragStart={(e) => {
                          setPersonaArrastrada(persona);
                          e.dataTransfer.setData("text/plain", persona);
                        }}
                        onDragEnd={() => setPersonaArrastrada(null)}
                        onClick={() => agregarPersonaCobertura(persona)}
                        className="flex items-center justify-between px-2 py-1.5 rounded border border-transparent hover:border-blue-200 hover:bg-blue-50/70 cursor-grab active:cursor-grabbing text-xs text-slate-700"
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <span className="text-slate-400">⋮⋮</span>
                          <span>{persona}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-blue-600">
                          + Agregar
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <input
              type="text"
              value={cubreA}
              onChange={(e) => setCubreA(e.target.value)}
              placeholder="Nombres separados por coma (o escribe manualmente)..."
              className="w-full p-2 border rounded text-sm"
            />
          </div>

          <button
            onClick={generarPDF}
            disabled={guardando}
            className="mt-4 flex justify-center items-center gap-2 bg-blue-600 text-white px-4 py-3 rounded-md hover:bg-blue-700 font-bold transition-colors disabled:opacity-60"
          >
            <Download className="w-5 h-5" />
            {guardando
              ? "Generando..."
              : tramos.length > 1
              ? `Generar ${tramos.length} PDFs y Guardar`
              : "Generar PDF y Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
